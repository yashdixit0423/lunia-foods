-- 0006 admin: audit log, admin order operations, dashboard/report functions,
-- storage buckets, and delete protection. Every function re-checks the caller's
-- role in the database; hiding UI is never the protection.

-- ── Audit log ───────────────────────────────────────────────────────
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  note text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
alter table public.audit_logs enable row level security;
create policy "admins read audit log" on public.audit_logs for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.audit_logs from anon, authenticated;

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_before jsonb, p_after jsonb, p_note text default null)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, before, after, note)
  values ((select auth.uid()), (select email from auth.users where id = (select auth.uid())), p_action, p_entity, p_entity_id, p_before, p_after, p_note);
$$;
revoke all on function public.write_audit(text, text, text, jsonb, jsonb, text) from public, anon, authenticated;

-- Row trigger: records every change made by a signed-in user (admin UI). Service-role
-- writes (checkout, webhooks) have no auth.uid() and are covered by order_events instead.
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_before jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_after jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_id text := coalesce(v_after ->> 'id', v_before ->> 'id', v_after ->> 'key', v_before ->> 'key');
begin
  if (select auth.uid()) is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and (v_before - 'updated_at') = (v_after - 'updated_at') then
    return new; -- no-op update
  end if;
  perform public.write_audit(lower(tg_op), tg_table_name, v_id, v_before, v_after);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['products', 'product_variants', 'product_images', 'inventory', 'categories', 'product_brands',
    'coupons', 'site_settings', 'policy_pages', 'recipes', 'reviews', 'shipping_zones', 'enquiries', 'user_roles']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',
      t || '_audit', t);
  end loop;
end $$;

-- ── Delete protection: products/variants that appear in orders are archived, not deleted ──
create or replace function public.prevent_ordered_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'products' and exists (select 1 from public.order_items where product_id = old.id) then
    raise exception 'product_has_orders' using errcode = 'P0001', hint = 'Archive this product instead of deleting it.';
  end if;
  if tg_table_name = 'product_variants' and exists (select 1 from public.order_items where variant_id = old.id) then
    raise exception 'variant_has_orders' using errcode = 'P0001', hint = 'Deactivate this pack size instead of deleting it.';
  end if;
  return old;
end;
$$;
create trigger products_prevent_ordered_delete before delete on public.products for each row
  when (pg_trigger_depth() = 0) execute function public.prevent_ordered_delete();
create trigger variants_prevent_ordered_delete before delete on public.product_variants for each row
  when (pg_trigger_depth() = 0) execute function public.prevent_ordered_delete();

-- ── Admin order operations ──────────────────────────────────────────
create or replace function public.require_staff() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
end;
$$;
create or replace function public.require_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
end;
$$;

-- Fulfilment: unfulfilled → processing → packed → shipped → delivered; shipped/delivered → returned.
create or replace function public.admin_update_fulfilment(p_order uuid, p_to public.fulfilment_status, p_tracking text default null, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_allowed boolean;
begin
  perform public.require_staff();
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_order.status <> 'confirmed' then
    return jsonb_build_object('ok', false, 'error', 'not_confirmed', 'message', 'Only confirmed orders can be fulfilled.');
  end if;
  v_allowed := (v_order.fulfilment_status, p_to) in (
    ('unfulfilled', 'processing'), ('processing', 'packed'), ('packed', 'shipped'), ('shipped', 'delivered'),
    ('shipped', 'returned'), ('delivered', 'returned'));
  if not v_allowed then
    return jsonb_build_object('ok', false, 'error', 'invalid_transition',
      'message', format('Cannot move from %s to %s.', v_order.fulfilment_status, p_to));
  end if;
  update public.orders set fulfilment_status = p_to, tracking_ref = coalesce(nullif(trim(p_tracking), ''), tracking_ref)
  where id = p_order;
  perform public.log_order_event(p_order, p_to::text, v_order.fulfilment_status::text, p_to::text, 'admin:' || (select auth.uid())::text, nullif(trim(p_note), ''),
    case when nullif(trim(p_tracking), '') is not null then jsonb_build_object('tracking_ref', trim(p_tracking)) else '{}'::jsonb end);
  perform public.write_audit('fulfilment', 'orders', p_order::text,
    jsonb_build_object('fulfilment_status', v_order.fulfilment_status, 'tracking_ref', v_order.tracking_ref),
    jsonb_build_object('fulfilment_status', p_to, 'tracking_ref', coalesce(nullif(trim(p_tracking), ''), v_order.tracking_ref)), p_note);
  return jsonb_build_object('ok', true);
end;
$$;

-- Cancel: releases a reservation, or restocks deducted items. Not allowed once shipped.
create or replace function public.admin_cancel_order(p_order uuid, p_reason text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  perform public.require_staff();
  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    return jsonb_build_object('ok', false, 'error', 'reason_required', 'message', 'Give a reason for cancelling.');
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_order.status in ('cancelled', 'expired') then return jsonb_build_object('ok', false, 'error', 'already_closed'); end if;
  if v_order.fulfilment_status in ('shipped', 'delivered', 'returned') then
    return jsonb_build_object('ok', false, 'error', 'already_shipped', 'message', 'Shipped orders cannot be cancelled; record a return instead.');
  end if;
  if v_order.stock_state = 'reserved' then
    perform public.release_order_stock(p_order, 'Cancelled by staff.');
  elsif v_order.stock_state = 'deducted' then
    update public.inventory i set on_hand = i.on_hand + oi.qty
    from public.order_items oi where oi.order_id = p_order and oi.variant_id = i.variant_id;
    update public.orders set stock_state = 'released' where id = p_order;
  end if;
  update public.coupon_redemptions set status = 'released' where order_id = p_order;
  update public.orders set status = 'cancelled', expires_at = null where id = p_order;
  perform public.log_order_event(p_order, 'cancelled', v_order.status::text, 'cancelled', 'admin:' || (select auth.uid())::text, trim(p_reason));
  perform public.write_audit('cancel', 'orders', p_order::text, jsonb_build_object('status', v_order.status), jsonb_build_object('status', 'cancelled'), trim(p_reason));
  return jsonb_build_object('ok', true, 'refund_needed', v_order.payment_status = 'paid');
end;
$$;

-- Refunds are made in the Razorpay dashboard; this records what was refunded.
create or replace function public.admin_record_refund(p_order uuid, p_amount_paise bigint, p_note text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_refunded bigint;
  v_new public.payment_status;
begin
  perform public.require_admin();
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_order.payment_status not in ('paid', 'partially_refunded') then
    return jsonb_build_object('ok', false, 'error', 'not_paid', 'message', 'Only paid orders can be refunded.');
  end if;
  select coalesce(sum((data ->> 'amount_paise')::bigint), 0) into v_refunded from public.order_events where order_id = p_order and type = 'refund_recorded';
  if p_amount_paise <= 0 or v_refunded + p_amount_paise > v_order.total_paise then
    return jsonb_build_object('ok', false, 'error', 'invalid_amount', 'message', 'Refund must be positive and not exceed the amount paid.');
  end if;
  v_new := case when v_refunded + p_amount_paise = v_order.total_paise then 'refunded' else 'partially_refunded' end;
  update public.orders set payment_status = v_new where id = p_order;
  perform public.log_order_event(p_order, 'refund_recorded', v_order.payment_status::text, v_new::text, 'admin:' || (select auth.uid())::text,
    nullif(trim(p_note), ''), jsonb_build_object('amount_paise', p_amount_paise));
  perform public.write_audit('refund', 'orders', p_order::text, jsonb_build_object('payment_status', v_order.payment_status),
    jsonb_build_object('payment_status', v_new, 'amount_paise', p_amount_paise), p_note);
  return jsonb_build_object('ok', true, 'payment_status', v_new);
end;
$$;

-- Manual "paid": cash on delivery / offline only, admin role only, reason mandatory, audited.
create or replace function public.admin_mark_paid_offline(p_order uuid, p_reason text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  perform public.require_admin();
  if char_length(trim(coalesce(p_reason, ''))) < 5 then
    return jsonb_build_object('ok', false, 'error', 'reason_required', 'message', 'Explain how the payment was received.');
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_order.payment_method <> 'cod' then
    return jsonb_build_object('ok', false, 'error', 'online_order',
      'message', 'Online orders are marked paid only by Razorpay''s verified webhook.');
  end if;
  if v_order.payment_status = 'paid' then return jsonb_build_object('ok', false, 'error', 'already_paid'); end if;
  if v_order.status <> 'confirmed' then return jsonb_build_object('ok', false, 'error', 'not_confirmed'); end if;
  update public.orders set payment_status = 'paid', paid_at = now() where id = p_order;
  update public.payments set status = 'captured', verified_at = now() where order_id = p_order and provider = 'cod';
  perform public.log_order_event(p_order, 'paid', v_order.payment_status::text, 'paid', 'admin:' || (select auth.uid())::text, trim(p_reason),
    jsonb_build_object('method', 'offline'));
  perform public.write_audit('mark_paid_offline', 'orders', p_order::text, jsonb_build_object('payment_status', v_order.payment_status),
    jsonb_build_object('payment_status', 'paid'), trim(p_reason));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_update_order_notes(p_order uuid, p_note text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.require_staff();
  perform public.log_order_event(p_order, 'note', null, null, 'admin:' || (select auth.uid())::text, left(trim(p_note), 1000));
  perform public.write_audit('note', 'orders', p_order::text, null, null, left(trim(p_note), 1000));
  return jsonb_build_object('ok', true);
end;
$$;

-- ── Dashboard & reports ─────────────────────────────────────────────
-- Definitions (shown in the UI):
--   Gross sales  = Σ line subtotals (before discounts) of PAID orders
--   Discounts    = Σ discounts of paid orders
--   Refunds      = Σ refunds recorded
--   Net revenue  = gross − discounts − refunds  (shipping and tax shown separately)
--   Paid sales   = Σ totals (incl. shipping) of paid orders
create or replace function public.admin_dashboard(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform public.require_staff();
  select jsonb_build_object(
    'orders', (select count(*) from public.orders where created_at >= p_from and created_at < p_to),
    'paid_orders', (select count(*) from public.orders where created_at >= p_from and created_at < p_to and payment_status in ('paid', 'partially_refunded', 'refunded')),
    'gross_sales_paise', (select coalesce(sum(subtotal_paise), 0) from public.orders where created_at >= p_from and created_at < p_to and payment_status in ('paid', 'partially_refunded', 'refunded')),
    'paid_sales_paise', (select coalesce(sum(total_paise), 0) from public.orders where created_at >= p_from and created_at < p_to and payment_status in ('paid', 'partially_refunded', 'refunded')),
    'pending_payments', (select count(*) from public.orders where status = 'pending_payment'),
    'pending_payments_paise', (select coalesce(sum(total_paise), 0) from public.orders where status = 'pending_payment'),
    'cod_unpaid', (select count(*) from public.orders where payment_method = 'cod' and status = 'confirmed' and payment_status = 'unpaid'),
    'to_fulfil', (select count(*) from public.orders where status = 'confirmed' and fulfilment_status in ('unfulfilled', 'processing', 'packed')),
    'products', (select count(*) from public.products where status = 'published'),
    'draft_products', (select count(*) from public.products where status = 'draft'),
    'low_stock', (select count(*) from public.product_variants v join public.inventory i on i.variant_id = v.id
                  where v.is_active and i.on_hand - i.reserved <= i.low_stock_threshold),
    'open_enquiries', (select count(*) from public.enquiries where status = 'new'),
    'pending_reviews', (select count(*) from public.reviews where status = 'pending'),
    'recent_orders', (select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) from (
        select id, reference, email, status, payment_status, fulfilment_status, payment_method, total_paise, created_at
        from public.orders order by created_at desc limit 8) r),
    'low_stock_items', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
        select p.name as product_name, v.label, v.sku, i.on_hand - i.reserved as available, i.low_stock_threshold
        from public.product_variants v join public.inventory i on i.variant_id = v.id join public.products p on p.id = v.product_id
        where v.is_active and i.on_hand - i.reserved <= i.low_stock_threshold
        order by i.on_hand - i.reserved limit 8) r)
  ) into v;
  return v;
end;
$$;

create or replace function public.admin_report(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  perform public.require_staff();
  with paid as (
    select * from public.orders
    where created_at >= p_from and created_at < p_to and payment_status in ('paid', 'partially_refunded', 'refunded')
  ), refunds as (
    select coalesce(sum((e.data ->> 'amount_paise')::bigint), 0) as amt
    from public.order_events e join paid o on o.id = e.order_id where e.type = 'refund_recorded'
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'orders', (select count(*) from public.orders where created_at >= p_from and created_at < p_to),
      'paid_orders', (select count(*) from paid),
      'gross_sales_paise', (select coalesce(sum(subtotal_paise), 0) from paid),
      'discounts_paise', (select coalesce(sum(discount_paise), 0) from paid),
      'refunds_paise', (select amt from refunds),
      'net_revenue_paise', (select coalesce(sum(subtotal_paise - discount_paise), 0) from paid) - (select amt from refunds),
      'shipping_paise', (select coalesce(sum(shipping_paise), 0) from paid),
      'tax_paise', (select coalesce(sum(tax_paise), 0) from paid),
      'average_order_paise', (select coalesce(round(avg(total_paise)), 0) from paid)
    ),
    'by_day', (select coalesce(jsonb_agg(d order by d.day), '[]'::jsonb) from (
        select (date_trunc('day', g.day at time zone 'Asia/Kolkata'))::date as day,
          (select count(*) from paid o where (o.created_at at time zone 'Asia/Kolkata')::date = g.day::date) as orders,
          (select coalesce(sum(o.subtotal_paise - o.discount_paise), 0) from paid o where (o.created_at at time zone 'Asia/Kolkata')::date = g.day::date) as net_paise
        from generate_series((p_from at time zone 'Asia/Kolkata')::date, ((p_to - interval '1 second') at time zone 'Asia/Kolkata')::date, interval '1 day') g(day)) d),
    'by_status', (select coalesce(jsonb_agg(s), '[]'::jsonb) from (
        select status, payment_status, count(*) as orders from public.orders
        where created_at >= p_from and created_at < p_to group by 1, 2 order by 3 desc) s),
    'by_sku', (select coalesce(jsonb_agg(s order by s.net_paise desc), '[]'::jsonb) from (
        select oi.sku, oi.product_name, oi.variant_label, sum(oi.qty) as units,
          sum(oi.line_subtotal_paise) as gross_paise, sum(oi.line_total_paise) as net_paise
        from public.order_items oi join paid o on o.id = oi.order_id group by 1, 2, 3) s),
    'coupons', (select coalesce(jsonb_agg(c order by c.uses desc), '[]'::jsonb) from (
        select o.coupon_code as code, count(*) as uses, sum(o.discount_paise) as discount_paise
        from paid o where o.coupon_code is not null group by 1) c)
  ) into v;
  return v;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_update_fulfilment(uuid, public.fulfilment_status, text, text)', 'admin_cancel_order(uuid, text)',
    'admin_record_refund(uuid, bigint, text)', 'admin_mark_paid_offline(uuid, text)', 'admin_update_order_notes(uuid, text)',
    'admin_dashboard(timestamptz, timestamptz)', 'admin_report(timestamptz, timestamptz)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.require_staff(), public.require_admin() from public, anon;
grant execute on function public.require_staff(), public.require_admin() to authenticated;

-- Staff may read user roles of themselves (to know their own role in the UI).
create policy "users read own roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
grant select on public.user_roles to authenticated;

-- ── Storage buckets (Supabase only; skipped where the storage schema is absent) ──
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
      ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
    on conflict (id) do nothing;
    execute $p$create policy "admins upload catalogue media" on storage.objects for insert to authenticated
      with check (bucket_id in ('product-images', 'media') and public.is_admin())$p$;
    execute $p$create policy "admins update catalogue media" on storage.objects for update to authenticated
      using (bucket_id in ('product-images', 'media') and public.is_admin())$p$;
    execute $p$create policy "admins delete catalogue media" on storage.objects for delete to authenticated
      using (bucket_id in ('product-images', 'media') and public.is_admin())$p$;
  end if;
end $$;

-- ── Product editor: product + variants + stock saved atomically ─────
-- Runs as the caller (RLS admin policies apply) and checks the role explicitly.
create or replace function public.admin_save_product(p jsonb)
returns uuid language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v jsonb;
  v_variant_id uuid;
  v_reserved int;
begin
  perform public.require_admin();
  if v_id is null then
    insert into public.products (slug, name, name_hi, brand_id, category_id, short_description, description, ingredients,
      storage_info, seo_title, seo_description, status, is_featured, data_verified)
    values (p ->> 'slug', p ->> 'name', nullif(p ->> 'name_hi', ''), nullif(p ->> 'brand_id', '')::uuid, nullif(p ->> 'category_id', '')::uuid,
      nullif(p ->> 'short_description', ''), nullif(p ->> 'description', ''), nullif(p ->> 'ingredients', ''), nullif(p ->> 'storage_info', ''),
      nullif(p ->> 'seo_title', ''), nullif(p ->> 'seo_description', ''), 'draft', coalesce((p ->> 'is_featured')::boolean, false),
      coalesce((p ->> 'data_verified')::boolean, false))
    returning id into v_id;
  else
    update public.products set slug = p ->> 'slug', name = p ->> 'name', name_hi = nullif(p ->> 'name_hi', ''),
      brand_id = nullif(p ->> 'brand_id', '')::uuid, category_id = nullif(p ->> 'category_id', '')::uuid,
      short_description = nullif(p ->> 'short_description', ''), description = nullif(p ->> 'description', ''),
      ingredients = nullif(p ->> 'ingredients', ''), storage_info = nullif(p ->> 'storage_info', ''),
      seo_title = nullif(p ->> 'seo_title', ''), seo_description = nullif(p ->> 'seo_description', ''),
      is_featured = coalesce((p ->> 'is_featured')::boolean, false), data_verified = coalesce((p ->> 'data_verified')::boolean, false)
    where id = v_id;
    if not found then raise exception 'not_found'; end if;
  end if;

  -- Removed pack sizes (the delete guard refuses ones that appear in orders).
  delete from public.product_variants where product_id = v_id
    and id = any (coalesce(array(select jsonb_array_elements_text(p -> 'removed_variant_ids'))::uuid[], '{}'));

  for v in select * from jsonb_array_elements(coalesce(p -> 'variants', '[]'::jsonb)) loop
    v_variant_id := nullif(v ->> 'id', '')::uuid;
    if v_variant_id is null then
      insert into public.product_variants (product_id, sku, label, pack_size, unit, price_paise, mrp_paise, hsn_code, gst_rate_bp,
        weight_grams, min_qty, max_qty, is_active, sort_order)
      values (v_id, upper(v ->> 'sku'), v ->> 'label', nullif(v ->> 'pack_size', '')::numeric, nullif(v ->> 'unit', ''),
        (v ->> 'price_paise')::bigint, nullif(v ->> 'mrp_paise', '')::bigint, nullif(v ->> 'hsn_code', ''), coalesce((v ->> 'gst_rate_bp')::int, 0),
        nullif(v ->> 'weight_grams', '')::int, coalesce((v ->> 'min_qty')::int, 1), coalesce((v ->> 'max_qty')::int, 10),
        coalesce((v ->> 'is_active')::boolean, true), coalesce((v ->> 'sort_order')::int, 0))
      returning id into v_variant_id;
    else
      update public.product_variants set sku = upper(v ->> 'sku'), label = v ->> 'label', pack_size = nullif(v ->> 'pack_size', '')::numeric,
        unit = nullif(v ->> 'unit', ''), price_paise = (v ->> 'price_paise')::bigint, mrp_paise = nullif(v ->> 'mrp_paise', '')::bigint,
        hsn_code = nullif(v ->> 'hsn_code', ''), gst_rate_bp = coalesce((v ->> 'gst_rate_bp')::int, 0),
        weight_grams = nullif(v ->> 'weight_grams', '')::int, min_qty = coalesce((v ->> 'min_qty')::int, 1),
        max_qty = coalesce((v ->> 'max_qty')::int, 10), is_active = coalesce((v ->> 'is_active')::boolean, true),
        sort_order = coalesce((v ->> 'sort_order')::int, 0)
      where id = v_variant_id and product_id = v_id;
    end if;
    -- Stock: on-hand is set absolutely; it may not drop below what pending orders have reserved.
    select reserved into v_reserved from public.inventory where variant_id = v_variant_id;
    if coalesce((v ->> 'on_hand')::int, 0) < coalesce(v_reserved, 0) then
      raise exception 'stock_below_reserved' using errcode = 'P0001',
        hint = format('%s: %s units are reserved by pending orders.', v ->> 'sku', v_reserved);
    end if;
    insert into public.inventory (variant_id, on_hand, low_stock_threshold)
    values (v_variant_id, coalesce((v ->> 'on_hand')::int, 0), coalesce((v ->> 'low_stock_threshold')::int, 5))
    on conflict (variant_id) do update set on_hand = excluded.on_hand, low_stock_threshold = excluded.low_stock_threshold;
  end loop;

  -- Status last, so publishing checks the saved data_verified flag (DB constraint).
  if p ? 'status' then
    update public.products set status = (p ->> 'status')::public.product_status where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.admin_save_product(jsonb) from public, anon;
grant execute on function public.admin_save_product(jsonb) to authenticated;

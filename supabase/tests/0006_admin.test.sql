\set ON_ERROR_STOP on
begin;

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- Users: admin, staff, customer
insert into auth.users (id, email) values
  ('60000000-0000-0000-0000-0000000000a1', 'boss@test.local'),
  ('60000000-0000-0000-0000-0000000000b1', 'staff@test.local'),
  ('60000000-0000-0000-0000-0000000000c1', 'shopper@test.local');
insert into public.user_roles (user_id, role) values
  ('60000000-0000-0000-0000-0000000000a1', 'admin'),
  ('60000000-0000-0000-0000-0000000000b1', 'staff');

-- Catalogue + zone + COD on
update public.site_settings set value = value || '{"cod_enabled": true}' where key = 'checkout';
insert into public.categories (id, slug, name, is_active) values ('61000000-0000-0000-0000-000000000001', 'adm-cat', 'Adm', true);
insert into public.products (id, slug, name, category_id, status, data_verified) values
  ('62000000-0000-0000-0000-000000000001', 'adm-atta', 'Adm Atta', '61000000-0000-0000-0000-000000000001', 'published', true),
  ('62000000-0000-0000-0000-000000000002', 'adm-unsold', 'Adm Unsold', '61000000-0000-0000-0000-000000000001', 'draft', false);
insert into public.product_variants (id, product_id, sku, label, price_paise, gst_rate_bp) values
  ('63000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001', 'ADM-1', '1 kg', 10000, 500);
insert into public.inventory (variant_id, on_hand) values ('63000000-0000-0000-0000-000000000001', 20);
insert into public.shipping_zones (name, state_codes, pincode_prefixes, flat_fee_paise, cod_allowed) values ('Adm zone', '{CG}', '{49}', 0, true);

create function pg_temp.input(k text, method text) returns jsonb language sql as $$
  select jsonb_build_object('idempotency_key', k, 'email', 'buyer@adm.test', 'phone', '9876543210', 'payment_method', method,
    'items', '[{"variantId":"63000000-0000-0000-0000-000000000001","qty":2}]'::jsonb,
    'shipping_address', jsonb_build_object('full_name', 'B', 'line1', '1 Road', 'city', 'Raipur', 'state_code', 'CG', 'pincode', '492001'))
$$;
create temp table t (name text primary key, id uuid) on commit drop;
grant select on t to anon, authenticated;
grant all on t to service_role;
set local role service_role;
insert into t values ('cod', (public.create_order(pg_temp.input('adm-cod-order-000001', 'cod'), repeat('a', 64)) ->> 'order_id')::uuid);
insert into t values ('online', (public.create_order(pg_temp.input('adm-online-order-0001', 'razorpay'), repeat('b', 64)) ->> 'order_id')::uuid);
reset role;
create function pg_temp.oid(n text) returns uuid language sql as $$ select id from t where name = n $$;

create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, true), set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- ── anon & customer: every admin function and mutation is refused ──
set local role anon;
do $$ begin
  perform public.admin_dashboard(now() - interval '1 day', now());
  raise exception 'anon ran admin_dashboard';
exception when insufficient_privilege then raise notice 'ok - anon cannot run admin functions';
end $$;
reset role;

set local role authenticated;
select pg_temp.as_user('60000000-0000-0000-0000-0000000000c1');
do $$
declare fn text;
begin
  foreach fn in array array[
    $q$select public.admin_dashboard(now() - interval '1 day', now())$q$,
    $q$select public.admin_report(now() - interval '1 day', now())$q$,
    $q$select public.admin_cancel_order((select id from t where name = 'cod'), 'customer trying')$q$,
    $q$select public.admin_mark_paid_offline((select id from t where name = 'cod'), 'customer trying')$q$,
    $q$select public.admin_update_fulfilment((select id from t where name = 'cod'), 'processing')$q$]
  loop
    begin
      execute fn;
      raise exception 'customer ran: %', fn;
    exception when insufficient_privilege then null;
    end;
  end loop;
  raise notice 'ok - customer is refused by every admin function';
end $$;
do $$ begin
  update public.product_variants set price_paise = 1;
  if found then raise exception 'customer changed prices'; end if;
  insert into public.coupons (code, type, value) values ('HACK', 'percent', 100);
  raise exception 'customer created a coupon';
exception when insufficient_privilege then raise notice 'ok - customer cannot change prices or create coupons';
end $$;
select pg_temp.assert((select count(*) = 0 from public.audit_logs), 'customer cannot read the audit log');
reset role;

-- ── staff: operations yes, money no ─────────────────────────────────
set local role authenticated;
select pg_temp.as_user('60000000-0000-0000-0000-0000000000b1');
select pg_temp.assert((public.admin_dashboard(now() - interval '1 day', now() + interval '1 minute') ->> 'orders')::int >= 2, 'staff sees the dashboard');
select pg_temp.assert((public.admin_update_fulfilment(pg_temp.oid('cod'), 'processing') ->> 'ok')::boolean, 'staff moves an order to processing');
select pg_temp.assert(public.admin_update_fulfilment(pg_temp.oid('cod'), 'delivered') ->> 'error' = 'invalid_transition', 'skipping fulfilment steps is refused');
select pg_temp.assert(public.admin_update_fulfilment(pg_temp.oid('online'), 'processing') ->> 'error' = 'not_confirmed', 'unpaid online orders cannot be fulfilled');
do $$ begin
  perform public.admin_mark_paid_offline((select id from t where name = 'cod'), 'cash collected by courier');
  raise exception 'staff marked paid';
exception when insufficient_privilege then raise notice 'ok - staff cannot mark orders paid (admin only)';
end $$;
do $$ begin
  update public.products set name = 'staff edit' where slug = 'adm-atta';
  if found then raise exception 'staff edited catalogue'; end if;
  raise notice 'ok - staff cannot edit the catalogue';
end $$;
reset role;

-- ── admin ───────────────────────────────────────────────────────────
set local role authenticated;
select pg_temp.as_user('60000000-0000-0000-0000-0000000000a1');
select pg_temp.assert(public.admin_mark_paid_offline(pg_temp.oid('cod'), 'x') ->> 'error' = 'reason_required', 'manual paid needs a real reason');
select pg_temp.assert(public.admin_mark_paid_offline(pg_temp.oid('online'), 'customer says they paid') ->> 'error' = 'online_order', 'online orders can never be marked paid manually');
select pg_temp.assert((public.admin_mark_paid_offline(pg_temp.oid('cod'), 'Cash collected on delivery') ->> 'ok')::boolean, 'admin marks a COD order paid with a reason');
select pg_temp.assert((select payment_status = 'paid' from public.orders where id = pg_temp.oid('cod')), 'COD order is now paid');

select pg_temp.assert(public.admin_record_refund(pg_temp.oid('cod'), 999999, 'too much') ->> 'error' = 'invalid_amount', 'refund cannot exceed the amount paid');
select pg_temp.assert((public.admin_record_refund(pg_temp.oid('cod'), 5000, 'One pack damaged') ->> 'payment_status') = 'partially_refunded', 'partial refund recorded');

update public.product_variants set price_paise = 11000 where sku = 'ADM-1';
select pg_temp.assert(
  (select count(*) = 1 from public.audit_logs where entity = 'product_variants' and actor_id = '60000000-0000-0000-0000-0000000000a1'
     and (before ->> 'price_paise')::int = 10000 and (after ->> 'price_paise')::int = 11000),
  'price change is audited with actor, before and after');
select pg_temp.assert(
  (select count(*) >= 3 from public.audit_logs where entity = 'orders' and action in ('fulfilment', 'mark_paid_offline', 'refund')),
  'order operations are audited');
select pg_temp.assert((select actor_email from public.audit_logs order by id desc limit 1) = 'boss@test.local', 'audit log records the actor email');

do $$ begin
  delete from public.products where slug = 'adm-atta';
  raise exception 'deleted a product with orders';
exception when raise_exception then
  if sqlerrm <> 'product_has_orders' then raise; end if;
  raise notice 'ok - products with orders cannot be deleted (archive instead)';
end $$;
delete from public.products where slug = 'adm-unsold';
select pg_temp.assert((select count(*) = 0 from public.products where slug = 'adm-unsold'), 'unsold products can be deleted');

-- Cancel: reserved stock released; deducted stock restocked
select pg_temp.assert((select reserved = 2 and on_hand = 18 from public.inventory where variant_id = '63000000-0000-0000-0000-000000000001'),
  'before cancel: COD deducted 2, online reserved 2');
select pg_temp.assert((public.admin_cancel_order(pg_temp.oid('online'), 'Customer asked to cancel') ->> 'ok')::boolean, 'admin cancels the unpaid online order');
select pg_temp.assert((select reserved = 0 from public.inventory where variant_id = '63000000-0000-0000-0000-000000000001'), 'cancel released the reservation');
select pg_temp.assert(public.admin_cancel_order(pg_temp.oid('online'), 'again') ->> 'error' = 'already_closed', 'cannot cancel twice');

select pg_temp.assert((public.admin_update_fulfilment(pg_temp.oid('cod'), 'packed') ->> 'ok')::boolean
  and (public.admin_update_fulfilment(pg_temp.oid('cod'), 'shipped', 'TRK123') ->> 'ok')::boolean, 'packed → shipped with tracking');
select pg_temp.assert((select tracking_ref = 'TRK123' from public.orders where id = pg_temp.oid('cod')), 'tracking reference saved');
select pg_temp.assert(public.admin_cancel_order(pg_temp.oid('cod'), 'too late') ->> 'error' = 'already_shipped', 'shipped orders cannot be cancelled');

-- Reports
select pg_temp.assert(
  (select (r -> 'summary' ->> 'gross_sales_paise')::int = 20000 and (r -> 'summary' ->> 'refunds_paise')::int = 5000
      and (r -> 'summary' ->> 'net_revenue_paise')::int = 15000 and (r -> 'summary' ->> 'paid_orders')::int = 1
   from (select public.admin_report(now() - interval '1 day', now() + interval '1 minute') r) x),
  'report: gross 200.00 (order snapshot, unaffected by later price edits), refunds 50.00, net 150.00, paid orders only');
select pg_temp.assert(
  (select (r -> 'by_sku' -> 0 ->> 'units')::int = 2 from (select public.admin_report(now() - interval '1 day', now() + interval '1 minute') r) x),
  'report: SKU sales from paid orders');
select pg_temp.assert((select count(*) >= 1 from public.audit_logs), 'admin can read the audit log');

-- Product editor (atomic save)
select public.admin_save_product(jsonb_build_object('name', 'Editor Atta', 'slug', 'editor-atta', 'category_id', '61000000-0000-0000-0000-000000000001',
  'data_verified', false, 'status', 'draft',
  'variants', jsonb_build_array(jsonb_build_object('sku', 'ed-1kg', 'label', '1 kg', 'price_paise', 9900, 'mrp_paise', 10500, 'on_hand', 7)))) as ed_id \gset
select pg_temp.assert((select count(*) = 1 from public.product_variants v join public.inventory i on i.variant_id = v.id
  where v.sku = 'ED-1KG' and i.on_hand = 7 and v.price_paise = 9900), 'save creates product + variant (SKU upper-cased) + stock');
do $$ begin
  perform public.admin_save_product(jsonb_build_object('id', (select id from public.products where slug = 'editor-atta'), 'name', 'Editor Atta',
    'slug', 'editor-atta', 'data_verified', false, 'status', 'published', 'variants', '[]'::jsonb));
  raise exception 'published unverified';
exception when check_violation then raise notice 'ok - publishing unverified data is refused, nothing half-saved';
end $$;
select pg_temp.assert((select status = 'draft' from public.products where slug = 'editor-atta'), 'failed publish rolled back atomically');
do $$ begin
  perform public.admin_save_product(jsonb_build_object('id', 'x', 'name', 'n', 'slug', 's'));
exception when others then null;
end $$;
do $$ begin
  perform public.admin_save_product(jsonb_build_object('id', '62000000-0000-0000-0000-000000000001', 'name', 'Adm Atta', 'slug', 'adm-atta',
    'data_verified', true, 'category_id', '61000000-0000-0000-0000-000000000001',
    'variants', jsonb_build_array(jsonb_build_object('id', '63000000-0000-0000-0000-000000000001', 'sku', 'ADM-1', 'label', '1 kg',
      'price_paise', 11000, 'on_hand', -1))));
  raise exception 'negative stock accepted';
exception
  when check_violation then raise notice 'ok - stock cannot go negative';
  when raise_exception then
    if sqlerrm <> 'stock_below_reserved' then raise; end if;
    raise notice 'ok - stock cannot go negative (or below reserved units)';
end $$;
reset role;

rollback;

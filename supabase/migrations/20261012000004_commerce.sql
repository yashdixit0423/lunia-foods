-- 0004 commerce: profiles, addresses, shipping zones, coupons, orders, payments,
-- webhook ledger, the single pricing engine (quote_cart) and order lifecycle functions.
--
-- NOTE on citext: functions run with search_path = '' (hardening), which hides the citext
-- operators; a bare `=` then silently falls back to case-SENSITIVE text comparison. Every
-- citext comparison therefore names the operator explicitly: `a operator(extensions.=) b`.
--
-- Money is integer paise everywhere. Prices are tax-inclusive (Indian MRP convention;
-- to be confirmed with the business's CA — PLAN §8.4); GST is back-calculated.
-- Clients never write orders directly: every state change goes through a
-- security-definer function, and only the verified webhook can mark an order paid.

-- ── Settings used by checkout ───────────────────────────────────────
insert into public.site_settings (key, is_public, description, value) values
  ('tax', true, 'GST behaviour. business_state empty = CGST/SGST vs IGST split not shown (only total GST).',
    jsonb_build_object('business_state', '', 'prices_include_tax', true, 'shipping_gst_rate_bp', 0)),
  ('checkout', true, 'Checkout options. COD stays off until the business confirms it (BUSINESS_INFO #6).',
    jsonb_build_object('cod_enabled', false, 'order_expiry_minutes', 30))
on conflict (key) do nothing;

-- ── Profiles & addresses ────────────────────────────────────────────
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  phone text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select to authenticated using (user_id = (select auth.uid()) or public.is_staff());
create policy "own profile update" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, delete on public.profiles from anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  line1 text not null,
  line2 text,
  city text not null,
  state_code text not null check (state_code ~ '^[A-Z]{2}$'),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger addresses_set_updated_at before update on public.addresses for each row execute function public.set_updated_at();
alter table public.addresses enable row level security;
create policy "own addresses" on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── Shipping zones ──────────────────────────────────────────────────
create table public.shipping_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state_codes text[] not null default '{}',
  pincode_prefixes text[] not null default '{}',
  flat_fee_paise bigint not null default 0 check (flat_fee_paise >= 0),
  free_above_paise bigint check (free_above_paise is null or free_above_paise >= 0),
  cod_allowed boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger shipping_zones_set_updated_at before update on public.shipping_zones for each row execute function public.set_updated_at();
alter table public.shipping_zones enable row level security;
create policy "staff read zones" on public.shipping_zones for select to authenticated using (public.is_staff());
create policy "admins manage zones" on public.shipping_zones for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Coupons ─────────────────────────────────────────────────────────
create type public.coupon_type as enum ('percent', 'fixed');
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code extensions.citext not null unique check (code ~* '^[A-Z0-9_-]{3,30}$'),
  type public.coupon_type not null,
  -- percent: 1..100; fixed: paise
  value bigint not null check (value > 0),
  min_order_paise bigint not null default 0 check (min_order_paise >= 0),
  max_discount_paise bigint check (max_discount_paise is null or max_discount_paise > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int check (usage_limit is null or usage_limit > 0),
  per_customer_limit int check (per_customer_limit is null or per_customer_limit > 0),
  eligible_product_ids uuid[] not null default '{}',
  eligible_category_ids uuid[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'percent' or value <= 100),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create trigger coupons_set_updated_at before update on public.coupons for each row execute function public.set_updated_at();
alter table public.coupons enable row level security;
create policy "staff read coupons" on public.coupons for select to authenticated using (public.is_staff());
create policy "admins manage coupons" on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── Orders ──────────────────────────────────────────────────────────
create type public.order_status as enum ('pending_payment', 'confirmed', 'cancelled', 'expired');
create type public.payment_status as enum ('unpaid', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded');
create type public.fulfilment_status as enum ('unfulfilled', 'processing', 'packed', 'shipped', 'delivered', 'returned');
create type public.payment_method as enum ('razorpay', 'cod');
create type public.stock_state as enum ('reserved', 'deducted', 'released');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^LF-[0-9]{4}-[A-Z0-9]{6}$'),
  user_id uuid references auth.users (id) on delete set null,
  email extensions.citext not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  access_token_hash text not null check (access_token_hash ~ '^[0-9a-f]{64}$'),
  status public.order_status not null default 'pending_payment',
  payment_status public.payment_status not null default 'unpaid',
  fulfilment_status public.fulfilment_status not null default 'unfulfilled',
  payment_method public.payment_method not null,
  stock_state public.stock_state not null,
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  discount_paise bigint not null default 0 check (discount_paise >= 0),
  shipping_paise bigint not null default 0 check (shipping_paise >= 0),
  tax_paise bigint not null default 0 check (tax_paise >= 0),
  total_paise bigint not null check (total_paise > 0),
  tax_breakdown jsonb not null default '{}'::jsonb,
  shipping_address jsonb not null,
  billing_address jsonb,
  coupon_code text,
  idempotency_key text not null unique check (char_length(idempotency_key) between 16 and 80),
  notes text check (notes is null or char_length(notes) <= 500),
  tracking_ref text,
  expires_at timestamptz,
  placed_ip text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_total_math check (total_paise = subtotal_paise - discount_paise + shipping_paise)
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_email_idx on public.orders (email, created_at desc);
create index orders_status_idx on public.orders (status, payment_status, created_at);
create trigger orders_set_updated_at before update on public.orders for each row execute function public.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  variant_label text not null,
  sku text not null,
  hsn_code text,
  unit_price_paise bigint not null check (unit_price_paise > 0),
  qty int not null check (qty > 0),
  gst_rate_bp int not null default 0,
  line_subtotal_paise bigint not null,
  line_discount_paise bigint not null default 0,
  line_total_paise bigint not null,
  line_tax_paise bigint not null default 0,
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  type text not null,
  from_status text,
  to_status text,
  actor text not null default 'system',
  note text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  provider text not null check (provider in ('razorpay', 'cod')),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  status text not null check (status in ('creating', 'created', 'authorized_unconfirmed', 'captured', 'failed', 'refunded')),
  amount_paise bigint not null check (amount_paise > 0),
  raw_event jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index payments_one_razorpay_per_order on public.payments (order_id) where provider = 'razorpay';
create trigger payments_set_updated_at before update on public.payments for each row execute function public.set_updated_at();

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay',
  provider_event_id text not null,
  type text not null,
  payload jsonb not null,
  outcome text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete cascade,
  order_id uuid not null unique references public.orders (id) on delete cascade,
  email extensions.citext not null,
  user_id uuid,
  discount_paise bigint not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'released')),
  created_at timestamptz not null default now()
);
create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id, status);

create table public.order_lookup_attempts (
  id bigint generated always as identity primary key,
  ip text,
  reference text,
  created_at timestamptz not null default now()
);
create index order_lookup_attempts_idx on public.order_lookup_attempts (created_at);

-- RLS: customers read their own orders; nobody but definer functions writes.
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.order_lookup_attempts enable row level security;

create policy "own orders" on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());
create policy "items of visible orders" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_staff())));
create policy "events of visible orders" on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_staff())));
create policy "staff read payments" on public.payments for select to authenticated using (public.is_staff());
create policy "staff read webhooks" on public.webhook_events for select to authenticated using (public.is_staff());
create policy "staff read redemptions" on public.coupon_redemptions for select to authenticated using (public.is_staff());

revoke insert, update, delete on public.orders, public.order_items, public.order_events, public.payments,
  public.webhook_events, public.coupon_redemptions, public.order_lookup_attempts from anon, authenticated;

-- ── Helpers ─────────────────────────────────────────────────────────
-- Round-half-up integer division for non-negative numerators.
create or replace function public.div_round(n bigint, d bigint)
returns bigint language sql immutable set search_path = '' as $$
  select (2 * n + d) / (2 * d);
$$;

-- GST contained in a tax-inclusive amount: amount * rate / (10000 + rate), rounded.
create or replace function public.inclusive_tax(amount bigint, rate_bp int)
returns bigint language sql immutable set search_path = '' as $$
  select case when rate_bp <= 0 or amount <= 0 then 0 else public.div_round(amount * rate_bp, 10000 + rate_bp) end;
$$;

-- ── Pricing engine ──────────────────────────────────────────────────
-- Used for the cart preview (anon RPC) AND inside create_order. Client totals are never trusted.
create or replace function public.quote_cart(
  p_items jsonb,
  p_coupon text default null,
  p_pincode text default null,
  p_state text default null,
  p_email text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lines jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_valid_count int := 0;
  v_issue_count int := 0;
  r record;
  v_issue text;
  v_coupon public.coupons;
  v_coupon_json jsonb := null;
  v_discount bigint := 0;
  v_eligible_sub bigint := 0;
  v_ship jsonb;
  v_ship_fee bigint := 0;
  v_ship_ok boolean := false;
  v_zone public.shipping_zones;
  v_pin text := nullif(regexp_replace(coalesce(p_pincode, ''), '\s', '', 'g'), '');
  v_state text := nullif(upper(trim(coalesce(p_state, ''))), '');
  v_tax_settings jsonb;
  v_business_state text;
  v_ship_rate int;
  v_tax bigint := 0;
  v_ship_tax bigint := 0;
  v_breakdown jsonb;
  v_used bigint;
  v_alloc_left bigint;
  v_line jsonb;
  v_out jsonb := '[]'::jsonb;
  v_i int;
  v_n int;
begin
  select value into v_tax_settings from public.site_settings where key = 'tax';
  v_business_state := nullif(upper(coalesce(v_tax_settings ->> 'business_state', '')), '');
  v_ship_rate := coalesce((v_tax_settings ->> 'shipping_gst_rate_bp')::int, 0);

  -- 1. Lines: merge duplicates, ignore malformed entries, price from the DB only.
  for r in
    with req as (
      select (e ->> 'variantId')::uuid as variant_id, least(sum((e ->> 'qty')::int), 999) as qty
      from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) e
      where coalesce(e ->> 'variantId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and coalesce(e ->> 'qty', '') ~ '^[0-9]{1,4}$'
        and (e ->> 'qty')::int > 0
      group by 1
      limit 50
    )
    select req.variant_id, req.qty,
      v.id is not null and v.is_active and p.status = 'published' as sellable,
      v.sku, v.label, v.price_paise, v.mrp_paise, v.gst_rate_bp, v.hsn_code, v.min_qty, v.max_qty,
      p.id as product_id, p.name as product_name, p.slug as product_slug, p.category_id,
      greatest(coalesce(i.on_hand, 0) - coalesce(i.reserved, 0), 0) as available
    from req
    left join public.product_variants v on v.id = req.variant_id
    left join public.products p on p.id = v.product_id
    left join public.inventory i on i.variant_id = v.id
    order by p.name nulls last, v.sort_order nulls last
  loop
    v_issue := case
      when not coalesce(r.sellable, false) then 'unavailable'
      when r.available = 0 then 'out_of_stock'
      when r.qty > r.available then 'insufficient_stock'
      when r.qty < r.min_qty then 'below_min_qty'
      when r.qty > r.max_qty then 'above_max_qty'
    end;
    if v_issue is null then
      v_valid_count := v_valid_count + 1;
      v_subtotal := v_subtotal + r.price_paise * r.qty;
    else
      v_issue_count := v_issue_count + 1;
    end if;
    v_lines := v_lines || jsonb_build_object(
      'variant_id', r.variant_id,
      'product_id', r.product_id,
      'product_name', r.product_name,
      'product_slug', r.product_slug,
      'category_id', r.category_id,
      'sku', r.sku,
      'variant_label', r.label,
      'qty', r.qty,
      'unit_price_paise', case when coalesce(r.sellable, false) then r.price_paise end,
      'mrp_paise', case when coalesce(r.sellable, false) then r.mrp_paise end,
      'gst_rate_bp', coalesce(r.gst_rate_bp, 0),
      'hsn_code', r.hsn_code,
      'min_qty', r.min_qty,
      'max_qty', r.max_qty,
      'max_orderable', case when coalesce(r.sellable, false) then least(r.max_qty, r.available) else 0 end,
      'line_subtotal_paise', case when v_issue is null then r.price_paise * r.qty else 0 end,
      'issue', v_issue
    );
  end loop;

  -- 2. Coupon (validated server-side; eligible lines only).
  if nullif(trim(coalesce(p_coupon, '')), '') is not null then
    select * into v_coupon from public.coupons where code operator(extensions.=) trim(p_coupon)::extensions.citext;
    if v_coupon.id is null or not v_coupon.is_active then
      v_coupon_json := jsonb_build_object('code', upper(trim(p_coupon)), 'status', 'invalid', 'message', 'This coupon code isn''t valid.');
    elsif v_coupon.starts_at is not null and now() < v_coupon.starts_at then
      v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'not_started', 'message', 'This coupon isn''t active yet.');
    elsif v_coupon.ends_at is not null and now() >= v_coupon.ends_at then
      v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'expired', 'message', 'This coupon has expired.');
    elsif v_coupon.usage_limit is not null and (
      select count(*) from public.coupon_redemptions cr where cr.coupon_id = v_coupon.id and cr.status <> 'released'
    ) >= v_coupon.usage_limit then
      v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'exhausted', 'message', 'This coupon has reached its usage limit.');
    elsif v_coupon.per_customer_limit is not null and p_email is not null and (
      select count(*) from public.coupon_redemptions cr
      where cr.coupon_id = v_coupon.id and cr.status <> 'released' and cr.email operator(extensions.=) p_email::extensions.citext
    ) >= v_coupon.per_customer_limit then
      v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'customer_limit', 'message', 'You''ve already used this coupon.');
    elsif v_subtotal < v_coupon.min_order_paise then
      v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'below_minimum', 'min_order_paise', v_coupon.min_order_paise,
        'message', 'Your order doesn''t meet this coupon''s minimum value yet.');
    else
      select coalesce(sum((l ->> 'line_subtotal_paise')::bigint), 0) into v_eligible_sub
      from jsonb_array_elements(v_lines) l
      where l ->> 'issue' is null
        and (
          (cardinality(v_coupon.eligible_product_ids) = 0 and cardinality(v_coupon.eligible_category_ids) = 0)
          or (l ->> 'product_id')::uuid = any (v_coupon.eligible_product_ids)
          or (l ->> 'category_id') is not null and (l ->> 'category_id')::uuid = any (v_coupon.eligible_category_ids)
        );
      if v_eligible_sub = 0 then
        v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'not_applicable', 'message', 'This coupon doesn''t apply to the items in your bag.');
      else
        v_discount := case v_coupon.type
          when 'percent' then (v_eligible_sub * v_coupon.value) / 100
          else least(v_coupon.value, v_eligible_sub)
        end;
        if v_coupon.max_discount_paise is not null then v_discount := least(v_discount, v_coupon.max_discount_paise); end if;
        v_coupon_json := jsonb_build_object('code', v_coupon.code, 'status', 'applied', 'coupon_id', v_coupon.id,
          'discount_paise', v_discount, 'message', 'Coupon applied.');
      end if;
    end if;
  end if;

  -- 3. Allocate the discount across eligible lines (proportional, remainder to the largest lines),
  --    then back-calculate GST per line on the discounted, tax-inclusive amount.
  v_alloc_left := v_discount;
  v_n := jsonb_array_length(v_lines);
  for v_i in 0 .. v_n - 1 loop
    v_line := v_lines -> v_i;
    if (v_line ->> 'issue') is null and v_discount > 0 and v_eligible_sub > 0 and (
      (cardinality(v_coupon.eligible_product_ids) = 0 and cardinality(v_coupon.eligible_category_ids) = 0)
      or (v_line ->> 'product_id')::uuid = any (v_coupon.eligible_product_ids)
      or (v_line ->> 'category_id') is not null and (v_line ->> 'category_id')::uuid = any (v_coupon.eligible_category_ids)
    ) then
      v_used := (v_discount * (v_line ->> 'line_subtotal_paise')::bigint) / v_eligible_sub;
      v_alloc_left := v_alloc_left - v_used;
      v_line := v_line || jsonb_build_object('discount_eligible', true);
    else
      v_used := 0;
      v_line := v_line || jsonb_build_object('discount_eligible', false);
    end if;
    v_out := v_out || (v_line || jsonb_build_object('line_discount_paise', v_used));
  end loop;
  -- remainder (a few paise at most) to the eligible lines with the largest subtotal
  while v_alloc_left > 0 loop
    select (ord - 1)::int into v_i
    from jsonb_array_elements(v_out) with ordinality as t(l, ord)
    where (l ->> 'discount_eligible')::boolean
      and (l ->> 'line_discount_paise')::bigint < (l ->> 'line_subtotal_paise')::bigint
    order by (l ->> 'line_subtotal_paise')::bigint desc, l ->> 'sku'
    limit 1;
    exit when v_i is null;
    v_out := jsonb_set(v_out, array[v_i::text, 'line_discount_paise'],
      to_jsonb(((v_out -> v_i ->> 'line_discount_paise')::bigint + 1)));
    v_alloc_left := v_alloc_left - 1;
  end loop;

  v_lines := '[]'::jsonb;
  for v_i in 0 .. v_n - 1 loop
    v_line := v_out -> v_i;
    v_line := v_line || jsonb_build_object(
      'line_total_paise', (v_line ->> 'line_subtotal_paise')::bigint - (v_line ->> 'line_discount_paise')::bigint,
      'line_tax_paise', public.inclusive_tax(
        (v_line ->> 'line_subtotal_paise')::bigint - (v_line ->> 'line_discount_paise')::bigint,
        (v_line ->> 'gst_rate_bp')::int)
    );
    v_tax := v_tax + (v_line ->> 'line_tax_paise')::bigint;
    v_lines := v_lines || v_line;
  end loop;

  -- 4. Shipping by PIN prefix (most specific) then state.
  if v_pin is null then
    v_ship := jsonb_build_object('status', 'needs_pincode', 'message', 'Enter your PIN code to see delivery charges.');
  elsif v_pin !~ '^[1-9][0-9]{5}$' then
    v_ship := jsonb_build_object('status', 'invalid_pincode', 'message', 'Enter a valid 6-digit PIN code.');
  elsif not exists (select 1 from public.shipping_zones where is_active) then
    v_ship := jsonb_build_object('status', 'not_configured', 'message', 'Delivery options are being set up. Online ordering opens soon.');
  else
    select z.* into v_zone
    from public.shipping_zones z
    where z.is_active
      and (exists (select 1 from unnest(z.pincode_prefixes) pre where v_pin like pre || '%')
           or (v_state is not null and v_state = any (z.state_codes)))
    order by (exists (select 1 from unnest(z.pincode_prefixes) pre where v_pin like pre || '%')) desc, z.sort_order
    limit 1;
    if v_zone.id is null then
      v_ship := jsonb_build_object('status', 'not_serviceable', 'message', 'Sorry, we don''t deliver to this PIN code yet.');
    else
      v_ship_ok := true;
      v_ship_fee := case
        when v_zone.free_above_paise is not null and (v_subtotal - v_discount) >= v_zone.free_above_paise then 0
        else v_zone.flat_fee_paise
      end;
      v_ship_tax := public.inclusive_tax(v_ship_fee, v_ship_rate);
      v_ship := jsonb_build_object('status', 'available', 'zone', v_zone.name, 'fee_paise', v_ship_fee,
        'free_above_paise', v_zone.free_above_paise, 'cod_allowed', v_zone.cod_allowed);
    end if;
  end if;

  v_tax := v_tax + v_ship_tax;
  v_breakdown := case
    when v_business_state is null or v_state is null then jsonb_build_object('type', 'unsplit', 'gst_paise', v_tax)
    when v_state = v_business_state then jsonb_build_object('type', 'intra', 'cgst_paise', v_tax / 2, 'sgst_paise', v_tax - v_tax / 2)
    else jsonb_build_object('type', 'inter', 'igst_paise', v_tax)
  end;

  return jsonb_build_object(
    'lines', v_lines,
    'currency', 'INR',
    'prices_include_tax', true,
    'subtotal_paise', v_subtotal,
    'discount_paise', v_discount,
    'shipping_paise', v_ship_fee,
    'tax_paise', v_tax,
    'tax_breakdown', v_breakdown,
    'total_paise', v_subtotal - v_discount + v_ship_fee,
    'coupon', v_coupon_json,
    'shipping', v_ship,
    'item_count', v_valid_count,
    'issue_count', v_issue_count,
    'can_checkout', v_valid_count > 0 and v_issue_count = 0 and v_ship_ok
      and (v_coupon_json is null or v_coupon_json ->> 'status' = 'applied')
  );
end;
$$;
revoke all on function public.quote_cart(jsonb, text, text, text, text) from public;
grant execute on function public.quote_cart(jsonb, text, text, text, text) to anon, authenticated, service_role;

-- ── Order lifecycle (service role only) ─────────────────────────────
create or replace function public.new_order_reference()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I
  bytes bytea;
  ref text;
begin
  loop
    bytes := extensions.gen_random_bytes(6);
    ref := 'LF-' || to_char(now(), 'YYMM') || '-';
    for i in 0..5 loop
      ref := ref || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.orders where reference = ref);
  end loop;
  return ref;
end;
$$;

create or replace function public.log_order_event(p_order uuid, p_type text, p_from text, p_to text, p_actor text, p_note text default null, p_data jsonb default '{}'::jsonb)
returns void language sql volatile set search_path = '' as $$
  insert into public.order_events (order_id, type, from_status, to_status, actor, note, data)
  values (p_order, p_type, p_from, p_to, p_actor, p_note, coalesce(p_data, '{}'::jsonb));
$$;

-- p_input: { idempotency_key, items[], email, phone, shipping_address{full_name,phone,line1,line2,city,state_code,pincode},
--            billing_address?, coupon?, payment_method: 'razorpay'|'cod', notes?, user_id?, ip? }
create or replace function public.create_order(p_input jsonb, p_token_hash text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_key text := p_input ->> 'idempotency_key';
  v_existing public.orders;
  v_email text := lower(trim(coalesce(p_input ->> 'email', '')));
  v_phone text := coalesce(p_input ->> 'phone', '');
  v_ship jsonb := p_input -> 'shipping_address';
  v_bill jsonb := p_input -> 'billing_address';
  v_method public.payment_method;
  v_quote jsonb;
  v_checkout jsonb;
  v_order_id uuid;
  v_ref text;
  v_line jsonb;
  v_expiry int;
  v_locked int;
begin
  if v_key is null or char_length(v_key) not between 16 and 80 then
    return jsonb_build_object('ok', false, 'error', 'invalid_request', 'message', 'Missing idempotency key.');
  end if;

  -- Idempotency: a repeated submission returns the original order, never a second one.
  -- Concurrent duplicates (double-click) serialise on this lock, so the second request
  -- waits for the first to commit and then takes the replay path instead of failing.
  perform pg_advisory_xact_lock(hashtextextended('create_order:' || v_key, 0));
  select * into v_existing from public.orders where idempotency_key = v_key;
  if v_existing.id is not null then
    return jsonb_build_object('ok', true, 'replay', true, 'order_id', v_existing.id, 'reference', v_existing.reference,
      'total_paise', v_existing.total_paise, 'payment_method', v_existing.payment_method, 'status', v_existing.status,
      'email', v_existing.email, 'phone', v_existing.phone);
  end if;

  -- Validation (the edge function validates too; the database is the last line).
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    return jsonb_build_object('ok', false, 'error', 'invalid_email', 'message', 'Enter a valid email address.');
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_phone', 'message', 'Enter a 10-digit Indian mobile number.');
  end if;
  if v_ship is null or coalesce(v_ship ->> 'pincode', '') !~ '^[1-9][0-9]{5}$'
     or coalesce(v_ship ->> 'state_code', '') !~ '^[A-Z]{2}$'
     or char_length(coalesce(v_ship ->> 'full_name', '')) not between 1 and 120
     or char_length(coalesce(v_ship ->> 'line1', '')) not between 3 and 200
     or char_length(coalesce(v_ship ->> 'city', '')) not between 2 and 80 then
    return jsonb_build_object('ok', false, 'error', 'invalid_address', 'message', 'Check the delivery address.');
  end if;
  begin
    v_method := (p_input ->> 'payment_method')::public.payment_method;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid_payment_method', 'message', 'Choose a payment method.');
  end;

  -- Rate limits.
  if (select count(*) from public.orders o where o.email operator(extensions.=) v_email::extensions.citext and o.created_at > now() - interval '10 minutes') >= 5
     or (select count(*) from public.orders o where o.created_at > now() - interval '1 minute') >= 60 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'message', 'Too many orders in a short time. Please wait a few minutes.');
  end if;

  -- Re-quote from the database. Client totals are ignored entirely.
  v_quote := public.quote_cart(p_input -> 'items', p_input ->> 'coupon', v_ship ->> 'pincode', v_ship ->> 'state_code', v_email);
  if not (v_quote ->> 'can_checkout')::boolean then
    return jsonb_build_object('ok', false, 'error', 'cannot_checkout', 'message', 'Some items or delivery details need attention.', 'quote', v_quote);
  end if;

  select value into v_checkout from public.site_settings where key = 'checkout';
  if v_method = 'cod' and not (coalesce((v_checkout ->> 'cod_enabled')::boolean, false) and coalesce((v_quote -> 'shipping' ->> 'cod_allowed')::boolean, false)) then
    return jsonb_build_object('ok', false, 'error', 'cod_unavailable', 'message', 'Cash on delivery isn''t available for this order.');
  end if;
  v_expiry := coalesce((v_checkout ->> 'order_expiry_minutes')::int, 30);

  -- Lock stock rows in a fixed order (no deadlocks), then re-check availability under the lock.
  perform 1 from public.inventory i
  where i.variant_id in (select (l ->> 'variant_id')::uuid from jsonb_array_elements(v_quote -> 'lines') l)
  order by i.variant_id
  for update;
  get diagnostics v_locked = row_count;
  if exists (
    select 1 from jsonb_array_elements(v_quote -> 'lines') l
    join public.inventory i on i.variant_id = (l ->> 'variant_id')::uuid
    where i.on_hand - i.reserved < (l ->> 'qty')::int
  ) or v_locked < jsonb_array_length(v_quote -> 'lines') then
    return jsonb_build_object('ok', false, 'error', 'out_of_stock', 'message', 'Some items just went out of stock.');
  end if;

  v_ref := public.new_order_reference();
  insert into public.orders (
    reference, user_id, email, phone, access_token_hash, status, payment_status, payment_method, stock_state,
    subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise, tax_breakdown,
    shipping_address, billing_address, coupon_code, idempotency_key, notes, expires_at, placed_ip
  ) values (
    v_ref, nullif(p_input ->> 'user_id', '')::uuid, v_email, v_phone, p_token_hash,
    case when v_method = 'cod' then 'confirmed'::public.order_status else 'pending_payment' end,
    'unpaid', v_method,
    case when v_method = 'cod' then 'deducted'::public.stock_state else 'reserved' end,
    (v_quote ->> 'subtotal_paise')::bigint, (v_quote ->> 'discount_paise')::bigint, (v_quote ->> 'shipping_paise')::bigint,
    (v_quote ->> 'tax_paise')::bigint, (v_quote ->> 'total_paise')::bigint, v_quote -> 'tax_breakdown',
    jsonb_build_object('full_name', v_ship ->> 'full_name', 'phone', coalesce(v_ship ->> 'phone', v_phone), 'line1', v_ship ->> 'line1',
      'line2', nullif(v_ship ->> 'line2', ''), 'city', v_ship ->> 'city', 'state_code', v_ship ->> 'state_code', 'pincode', v_ship ->> 'pincode'),
    case when v_bill is null or jsonb_typeof(v_bill) <> 'object' then null else v_bill end,
    case when v_quote -> 'coupon' ->> 'status' = 'applied' then v_quote -> 'coupon' ->> 'code' end,
    v_key, nullif(left(trim(coalesce(p_input ->> 'notes', '')), 500), ''),
    case when v_method = 'razorpay' then now() + make_interval(mins => v_expiry) end,
    left(p_input ->> 'ip', 64)
  ) returning id into v_order_id;

  for v_line in select * from jsonb_array_elements(v_quote -> 'lines') loop
    insert into public.order_items (order_id, variant_id, product_id, product_name, variant_label, sku, hsn_code,
      unit_price_paise, qty, gst_rate_bp, line_subtotal_paise, line_discount_paise, line_total_paise, line_tax_paise)
    values (v_order_id, (v_line ->> 'variant_id')::uuid, (v_line ->> 'product_id')::uuid, v_line ->> 'product_name',
      v_line ->> 'variant_label', v_line ->> 'sku', v_line ->> 'hsn_code', (v_line ->> 'unit_price_paise')::bigint,
      (v_line ->> 'qty')::int, (v_line ->> 'gst_rate_bp')::int, (v_line ->> 'line_subtotal_paise')::bigint,
      (v_line ->> 'line_discount_paise')::bigint, (v_line ->> 'line_total_paise')::bigint, (v_line ->> 'line_tax_paise')::bigint);
    if v_method = 'cod' then
      update public.inventory set on_hand = on_hand - (v_line ->> 'qty')::int where variant_id = (v_line ->> 'variant_id')::uuid;
    else
      update public.inventory set reserved = reserved + (v_line ->> 'qty')::int where variant_id = (v_line ->> 'variant_id')::uuid;
    end if;
  end loop;

  if v_quote -> 'coupon' ->> 'status' = 'applied' then
    insert into public.coupon_redemptions (coupon_id, order_id, email, user_id, discount_paise, status)
    values ((v_quote -> 'coupon' ->> 'coupon_id')::uuid, v_order_id, v_email, nullif(p_input ->> 'user_id', '')::uuid,
      (v_quote ->> 'discount_paise')::bigint, case when v_method = 'cod' then 'confirmed' else 'pending' end);
  end if;

  if v_method = 'cod' then
    insert into public.payments (order_id, provider, status, amount_paise) values (v_order_id, 'cod', 'created', (v_quote ->> 'total_paise')::bigint);
  end if;

  perform public.log_order_event(v_order_id, 'created', null,
    case when v_method = 'cod' then 'confirmed' else 'pending_payment' end, 'customer',
    case when v_method = 'cod' then 'Cash on delivery order placed.' else 'Order created; awaiting online payment.' end);

  return jsonb_build_object('ok', true, 'replay', false, 'order_id', v_order_id, 'reference', v_ref,
    'total_paise', (v_quote ->> 'total_paise')::bigint, 'payment_method', v_method,
    'status', case when v_method = 'cod' then 'confirmed' else 'pending_payment' end, 'email', v_email, 'phone', v_phone);
end;
$$;

-- Returns stock to the pool for a reserved order (idempotent).
create or replace function public.release_order_stock(p_order uuid, p_reason text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_state public.stock_state;
begin
  select stock_state into v_state from public.orders where id = p_order for update;
  if v_state is distinct from 'reserved' then return false; end if;
  update public.inventory i set reserved = greatest(i.reserved - oi.qty, 0)
  from public.order_items oi where oi.order_id = p_order and oi.variant_id = i.variant_id;
  update public.orders set stock_state = 'released' where id = p_order;
  update public.coupon_redemptions set status = 'released' where order_id = p_order and status = 'pending';
  perform public.log_order_event(p_order, 'stock_released', null, null, 'system', p_reason);
  return true;
end;
$$;

-- Razorpay order slot: exactly one Razorpay order per our order, even under concurrent submissions.
create or replace function public.claim_razorpay_slot(p_order uuid, p_amount bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pay public.payments;
begin
  insert into public.payments (order_id, provider, status, amount_paise)
  values (p_order, 'razorpay', 'creating', p_amount)
  on conflict (order_id) where provider = 'razorpay' do nothing
  returning * into v_pay;
  if v_pay.id is not null then
    return jsonb_build_object('claimed', true);
  end if;
  select * into v_pay from public.payments where order_id = p_order and provider = 'razorpay';
  return jsonb_build_object('claimed', false, 'razorpay_order_id', v_pay.razorpay_order_id, 'status', v_pay.status);
end;
$$;

create or replace function public.attach_razorpay_order(p_order uuid, p_razorpay_order_id text, p_amount bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.payments set razorpay_order_id = p_razorpay_order_id, status = 'created', amount_paise = p_amount
  where order_id = p_order and provider = 'razorpay' and status = 'creating';
  perform public.log_order_event(p_order, 'payment_initiated', null, null, 'system', 'Razorpay order created.',
    jsonb_build_object('razorpay_order_id', p_razorpay_order_id));
end;
$$;

-- Razorpay order creation failed: cancel our order and give the stock back.
create or replace function public.fail_order_creation(p_order uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.payments where order_id = p_order and provider = 'razorpay' and status = 'creating';
  update public.orders set status = 'cancelled' where id = p_order and status = 'pending_payment';
  perform public.release_order_stock(p_order, p_reason);
  perform public.log_order_event(p_order, 'cancelled', 'pending_payment', 'cancelled', 'system', p_reason);
end;
$$;

-- Checkout handler success (signature verified by the edge function). NEVER marks the order paid.
create or replace function public.record_payment_authorized(p_reference text, p_razorpay_order_id text, p_razorpay_payment_id text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_order public.orders;
begin
  select * into v_pay from public.payments where razorpay_order_id = p_razorpay_order_id for update;
  if v_pay.id is null then return jsonb_build_object('ok', false, 'error', 'unknown_order'); end if;
  select * into v_order from public.orders where id = v_pay.order_id for update;
  -- The Razorpay order must belong to the order the caller proved ownership of.
  if v_order.reference <> upper(trim(p_reference)) then
    return jsonb_build_object('ok', false, 'error', 'order_mismatch');
  end if;
  if v_pay.status = 'created' then
    update public.payments set status = 'authorized_unconfirmed', razorpay_payment_id = p_razorpay_payment_id where id = v_pay.id;
  end if;
  if v_order.payment_status in ('unpaid', 'failed') then
    update public.orders set payment_status = 'authorized' where id = v_order.id;
    perform public.log_order_event(v_order.id, 'payment_authorized', v_order.payment_status::text, 'authorized', 'customer',
      'Checkout reported success; waiting for Razorpay confirmation.', jsonb_build_object('razorpay_payment_id', p_razorpay_payment_id));
  end if;
  select * into v_order from public.orders where id = v_pay.order_id;
  return jsonb_build_object('ok', true, 'reference', v_order.reference, 'payment_status', v_order.payment_status);
end;
$$;

-- The only path to "paid". Idempotent; requires the exact order total.
create or replace function public.mark_order_paid(p_order uuid, p_razorpay_payment_id text, p_amount bigint, p_raw jsonb)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_short int;
begin
  select * into v_order from public.orders where id = p_order for update;
  if v_order.id is null then return 'unknown_order'; end if;
  if v_order.payment_status = 'paid' then return 'already_paid'; end if;
  if p_amount <> v_order.total_paise then
    perform public.log_order_event(p_order, 'amount_mismatch', null, null, 'razorpay',
      'Captured amount does not match the order total; not marked paid. Needs review.',
      jsonb_build_object('captured_paise', p_amount, 'order_total_paise', v_order.total_paise));
    return 'amount_mismatch';
  end if;

  if v_order.stock_state = 'reserved' then
    update public.inventory i set on_hand = i.on_hand - oi.qty, reserved = greatest(i.reserved - oi.qty, 0)
    from public.order_items oi where oi.order_id = p_order and oi.variant_id = i.variant_id;
  elsif v_order.stock_state = 'released' then
    -- Paid after the reservation lapsed (late capture). Deduct what is available; flag shortfalls.
    select count(*) into v_short
    from public.order_items oi join public.inventory i on i.variant_id = oi.variant_id
    where oi.order_id = p_order and i.on_hand - i.reserved < oi.qty;
    update public.inventory i set on_hand = greatest(i.on_hand - oi.qty, 0)
    from public.order_items oi where oi.order_id = p_order and oi.variant_id = i.variant_id;
    perform public.log_order_event(p_order, 'paid_after_release', v_order.status::text, 'confirmed', 'razorpay',
      case when v_short > 0 then 'Paid after stock was released and some items are short. Needs review.' else 'Paid after stock was released; stock deducted.' end,
      jsonb_build_object('short_lines', v_short));
  end if;

  update public.orders set payment_status = 'paid', status = 'confirmed', stock_state = 'deducted', paid_at = now(), expires_at = null
  where id = p_order;
  update public.payments set status = 'captured', razorpay_payment_id = coalesce(razorpay_payment_id, p_razorpay_payment_id),
    verified_at = now(), raw_event = p_raw
  where order_id = p_order and provider = 'razorpay';
  update public.coupon_redemptions set status = 'confirmed' where order_id = p_order and status <> 'confirmed';
  perform public.log_order_event(p_order, 'paid', v_order.payment_status::text, 'paid', 'razorpay', 'Payment confirmed by Razorpay.',
    jsonb_build_object('razorpay_payment_id', p_razorpay_payment_id));
  return 'paid';
end;
$$;

-- Verified webhook entry point (signature checked in the edge function). Duplicate events are no-ops.
create or replace function public.process_razorpay_webhook(p_event_id text, p_type text, p_payload jsonb)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_event_row uuid;
  v_payment jsonb := p_payload -> 'payload' -> 'payment' -> 'entity';
  v_rp_order text;
  v_order public.orders;
  v_outcome text;
begin
  insert into public.webhook_events (provider, provider_event_id, type, payload)
  values ('razorpay', p_event_id, p_type, p_payload)
  on conflict (provider, provider_event_id) do nothing
  returning id into v_event_row;
  if v_event_row is null then return 'duplicate'; end if;

  v_rp_order := coalesce(v_payment ->> 'order_id', p_payload -> 'payload' -> 'order' -> 'entity' ->> 'id');
  select o.* into v_order from public.orders o join public.payments p on p.order_id = o.id
  where p.razorpay_order_id = v_rp_order;

  if v_order.id is null then
    v_outcome := case when p_type in ('payment.captured', 'order.paid', 'payment.failed') then 'unknown_order' else 'ignored' end;
  elsif p_type in ('payment.captured', 'order.paid') then
    v_outcome := public.mark_order_paid(v_order.id, v_payment ->> 'id',
      coalesce((v_payment ->> 'amount')::bigint, (p_payload -> 'payload' -> 'order' -> 'entity' ->> 'amount_paid')::bigint), p_payload);
  elsif p_type = 'payment.failed' then
    if v_order.payment_status = 'paid' then
      v_outcome := 'ignored_already_paid';
    else
      update public.orders set payment_status = 'failed', status = 'cancelled' where id = v_order.id;
      update public.payments set status = 'failed' where order_id = v_order.id and provider = 'razorpay' and status <> 'captured';
      perform public.release_order_stock(v_order.id, 'Payment failed.');
      perform public.log_order_event(v_order.id, 'payment_failed', v_order.payment_status::text, 'failed', 'razorpay',
        coalesce(v_payment ->> 'error_description', 'Payment failed.'));
      v_outcome := 'failed';
    end if;
  else
    v_outcome := 'ignored';
  end if;

  update public.webhook_events set processed_at = now(), outcome = v_outcome where id = v_event_row;
  return v_outcome;
end;
$$;

-- Expire unpaid online orders and release their stock (scheduled every 5 minutes when pg_cron exists).
create or replace function public.expire_stale_orders()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select id from public.orders
    where status = 'pending_payment' and payment_status in ('unpaid', 'failed') and expires_at is not null and expires_at < now()
    for update skip locked
  loop
    update public.orders set status = 'expired' where id = r.id;
    perform public.release_order_stock(r.id, 'Payment window expired.');
    perform public.log_order_event(r.id, 'expired', 'pending_payment', 'expired', 'system', 'Unpaid order expired.');
    n := n + 1;
  end loop;
  return n;
end;
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('lunia-expire-orders', '*/5 * * * *', 'select public.expire_stale_orders()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end $$;

-- ── Customer-facing reads ───────────────────────────────────────────
create or replace function public.order_public_view(p_order public.orders, p_full boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reference', p_order.reference,
    'status', p_order.status,
    'payment_status', p_order.payment_status,
    'fulfilment_status', p_order.fulfilment_status,
    'payment_method', p_order.payment_method,
    'created_at', p_order.created_at,
    'tracking_ref', p_order.tracking_ref,
    'subtotal_paise', p_order.subtotal_paise,
    'discount_paise', p_order.discount_paise,
    'shipping_paise', p_order.shipping_paise,
    'tax_paise', p_order.tax_paise,
    'tax_breakdown', p_order.tax_breakdown,
    'total_paise', p_order.total_paise,
    'coupon_code', p_order.coupon_code,
    'email', case when p_full then p_order.email::text end,
    'shipping_address', case when p_full then p_order.shipping_address end,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_name', oi.product_name, 'variant_label', oi.variant_label,
                'sku', oi.sku, 'qty', oi.qty, 'unit_price_paise', oi.unit_price_paise, 'line_total_paise', oi.line_total_paise)
              order by oi.product_name), '[]'::jsonb) from public.order_items oi where oi.order_id = p_order.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('type', e.type, 'to_status', e.to_status, 'created_at', e.created_at)
              order by e.created_at), '[]'::jsonb)
              from public.order_events e where e.order_id = p_order.id
                and e.type in ('created', 'payment_authorized', 'paid', 'payment_failed', 'cancelled', 'expired',
                               'processing', 'packed', 'shipped', 'delivered'))
  );
$$;
revoke all on function public.order_public_view(public.orders, boolean) from public, anon, authenticated;

-- Confirmation page: reference + one-time token (only its SHA-256 is stored).
create or replace function public.get_order_by_token(p_reference text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if p_token is null or char_length(p_token) < 32 then return null; end if;
  select * into v_order from public.orders
  where reference = upper(trim(p_reference))
    and access_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_order.id is null then return null; end if;
  return public.order_public_view(v_order, true);
end;
$$;
grant execute on function public.get_order_by_token(text, text) to anon, authenticated, service_role;

-- Track order: reference + the email or phone used at checkout. Rate-limited; never reveals address.
create or replace function public.lookup_order(p_reference text, p_contact text, p_ip text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_contact text := lower(trim(coalesce(p_contact, '')));
  v_digits text := regexp_replace(coalesce(p_contact, ''), '\D', '', 'g');
begin
  if (select count(*) from public.order_lookup_attempts a
      where a.created_at > now() - interval '10 minutes' and (a.ip = p_ip or a.reference = upper(trim(p_reference)))) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into public.order_lookup_attempts (ip, reference) values (left(p_ip, 64), upper(trim(p_reference)));
  if char_length(v_digits) = 12 and left(v_digits, 2) = '91' then v_digits := right(v_digits, 10); end if;

  select * into v_order from public.orders
  where reference = upper(trim(p_reference))
    and (email operator(extensions.=) v_contact::extensions.citext or (char_length(v_digits) = 10 and phone = v_digits));
  if v_order.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true, 'order', public.order_public_view(v_order, false));
end;
$$;
grant execute on function public.lookup_order(text, text, text) to anon, authenticated, service_role;

-- Lock every lifecycle function to the service role (edge functions only).
revoke all on function public.create_order(jsonb, text) from public, anon, authenticated;
revoke all on function public.release_order_stock(uuid, text) from public, anon, authenticated;
revoke all on function public.claim_razorpay_slot(uuid, bigint) from public, anon, authenticated;
revoke all on function public.attach_razorpay_order(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.fail_order_creation(uuid, text) from public, anon, authenticated;
revoke all on function public.record_payment_authorized(text, text, text) from public, anon, authenticated;
revoke all on function public.mark_order_paid(uuid, text, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.process_razorpay_webhook(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.expire_stale_orders() from public, anon, authenticated;
revoke all on function public.new_order_reference() from public, anon, authenticated;
revoke all on function public.log_order_event(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb, text), public.claim_razorpay_slot(uuid, bigint),
  public.attach_razorpay_order(uuid, text, bigint), public.fail_order_creation(uuid, text),
  public.record_payment_authorized(text, text, text), public.process_razorpay_webhook(text, text, jsonb),
  public.expire_stale_orders() to service_role;

-- ── Fix-ups for 0002 functions (same citext issue) ──────────────────
-- Enquiry rate limit compared emails case-sensitively, so changing case bypassed it.
create or replace function public.submit_enquiry(
  p_name text,
  p_message text,
  p_email text default null,
  p_phone text default null,
  p_type public.enquiry_type default 'contact',
  p_product_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := nullif(trim(p_email), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_id uuid;
begin
  if v_phone is not null and char_length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;
  if (select count(*) from public.enquiries e
      where e.created_at > now() - interval '1 hour'
        and ((v_email is not null and e.email operator(extensions.=) v_email) or (v_phone is not null and e.phone = v_phone))) >= 5
     or (select count(*) from public.enquiries e where e.created_at > now() - interval '10 minutes') >= 60
  then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'Too many messages. Please try again later.';
  end if;
  insert into public.enquiries (type, name, email, phone, message, product_id)
  values (p_type, trim(p_name), v_email, v_phone, trim(p_message), p_product_id)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.subscribe_newsletter(p_email text, p_consent_text text, p_name text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(trim(p_email));
  v_existing public.subscription_status;
begin
  if coalesce(trim(p_consent_text), '') = '' then
    raise exception 'consent_required' using errcode = 'P0001';
  end if;
  if (select count(*) from public.newsletter_subscriptions s where s.created_at > now() - interval '10 minutes') >= 100 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  select status into v_existing from public.newsletter_subscriptions where email operator(extensions.=) v_email;
  if v_existing = 'subscribed' then
    return 'already_subscribed';
  elsif v_existing = 'unsubscribed' then
    update public.newsletter_subscriptions
      set status = 'subscribed', consent_text = p_consent_text, consented_at = now()
      where email operator(extensions.=) v_email;
    return 'resubscribed';
  end if;
  insert into public.newsletter_subscriptions (email, name, consent_text)
  values (v_email, nullif(trim(p_name), ''), p_consent_text);
  return 'subscribed';
end;
$$;

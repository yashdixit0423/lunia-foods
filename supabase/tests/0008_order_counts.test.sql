\set ON_ERROR_STOP on
begin;

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create function pg_temp.as_user(uid text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid, true), set_config('request.jwt.claim.role', 'authenticated', true);
$$;

-- Users: admin, staff, two customers.
insert into auth.users (id, email) values
  ('80000000-0000-0000-0000-0000000000a1', 'count-admin@test.local'),
  ('80000000-0000-0000-0000-0000000000b1', 'count-staff@test.local'),
  ('80000000-0000-0000-0000-0000000000c1', 'count-asha@test.local'),
  ('80000000-0000-0000-0000-0000000000c2', 'count-ravi@test.local');
insert into public.user_roles (user_id, role) values
  ('80000000-0000-0000-0000-0000000000a1', 'admin'),
  ('80000000-0000-0000-0000-0000000000b1', 'staff');

-- Catalogue + zone + COD on, so create_order works.
update public.site_settings set value = value || '{"cod_enabled": true}' where key = 'checkout';
insert into public.categories (id, slug, name, is_active) values ('81000000-0000-0000-0000-000000000001', 'cnt-cat', 'Cnt', true);
insert into public.products (id, slug, name, category_id, status, data_verified) values
  ('82000000-0000-0000-0000-000000000001', 'cnt-atta', 'Cnt Atta', '81000000-0000-0000-0000-000000000001', 'published', true);
insert into public.product_variants (id, product_id, sku, label, price_paise, gst_rate_bp) values
  ('83000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', 'CNT-1', '1 kg', 10000, 500);
insert into public.inventory (variant_id, on_hand) values ('83000000-0000-0000-0000-000000000001', 500);
insert into public.shipping_zones (name, state_codes, pincode_prefixes, flat_fee_paise, cod_allowed) values ('Cnt zone', '{CG}', '{49}', 0, true);

create temp table t (name text primary key, id uuid) on commit drop;
grant all on t to service_role;
grant select on t to authenticated;

-- One order per case: name → (owner, status, payment_status, fulfilment_status)
create temp table cases (name text, owner uuid, st text, pay text, ful text, is_open_expected boolean) on commit drop;
insert into cases values
  ('cod_new',       '80000000-0000-0000-0000-0000000000c1', 'confirmed',       'unpaid',   'unfulfilled', true),
  ('paid_packed',   '80000000-0000-0000-0000-0000000000c1', 'confirmed',       'paid',     'packed',      true),
  ('paid_shipped',  '80000000-0000-0000-0000-0000000000c1', 'confirmed',       'paid',     'shipped',     true),
  ('delivered',     '80000000-0000-0000-0000-0000000000c2', 'confirmed',       'paid',     'delivered',   false),
  ('returned',      null,                                   'confirmed',       'paid',     'returned',    false),
  ('refunded',      null,                                   'confirmed',       'refunded', 'processing',  false),
  ('part_refunded', null,                                   'confirmed',       'partially_refunded', 'processing', true),
  ('cancelled',     null,                                   'cancelled',       'unpaid',   'unfulfilled', false),
  ('awaiting',      null,                                   'pending_payment', 'unpaid',   'unfulfilled', false),
  ('expired',       null,                                   'expired',         'unpaid',   'unfulfilled', false),
  ('staff_own',     '80000000-0000-0000-0000-0000000000b1', 'confirmed',       'paid',     'delivered',   false);
grant select on cases to service_role;

set local role service_role;
do $$
declare c record; i int := 0;
begin
  for c in select * from cases loop
    i := i + 1;
    insert into t values (c.name, (public.create_order(jsonb_build_object(
      'idempotency_key', 'count-order-' || lpad(i::text, 8, '0'), 'email', 'buyer' || i || '@cnt.test', 'phone', '9876543210',
      'payment_method', 'cod', 'items', '[{"variantId":"83000000-0000-0000-0000-000000000001","qty":1}]'::jsonb,
      'shipping_address', jsonb_build_object('full_name', 'B', 'line1', '1 Road', 'city', 'Raipur', 'state_code', 'CG', 'pincode', '492001')),
      encode(extensions.digest('count-token-' || i, 'sha256'), 'hex')) ->> 'order_id')::uuid);
  end loop;
end $$;
reset role;
update public.orders o set user_id = c.owner, status = c.st::public.order_status, payment_status = c.pay::public.payment_status,
  fulfilment_status = c.ful::public.fulfilment_status
from cases c join t on t.name = c.name where o.id = t.id;
select pg_temp.assert((select count(*) = 11 from public.orders o join t on t.id = o.id), 'setup: 11 orders across every state');

-- ── The definition itself ───────────────────────────────────────────
select pg_temp.assert(
  (select bool_and(public.is_open(o) = c.is_open_expected) from public.orders o join t on t.id = o.id join cases c on c.name = t.name),
  'is_open: confirmed + not delivered/returned + not refunded (shipped and partly refunded stay open)');
select pg_temp.assert((select count(*) = 1 from pg_indexes where indexname = 'orders_open_idx'), 'partial index for open orders exists');

-- ── Customer badge ──────────────────────────────────────────────────
set local role authenticated;
select pg_temp.as_user('80000000-0000-0000-0000-0000000000c1');
select pg_temp.assert(public.my_order_count() = 3, 'my_order_count: customer with 3 orders gets 3');
select pg_temp.assert(public.my_order_count() = (select count(*) from public.orders where user_id = auth.uid()),
  'my_order_count matches the /account/orders filter');
select pg_temp.as_user('80000000-0000-0000-0000-0000000000c2');
select pg_temp.assert(public.my_order_count() = 1, 'my_order_count: other customer sees only their own (1)');
-- Staff can read every order through RLS, but their own badge counts only their own orders.
select pg_temp.as_user('80000000-0000-0000-0000-0000000000b1');
select pg_temp.assert(public.my_order_count() = 1, 'my_order_count: staff get their own orders, not everyone''s');
reset role;

set local role anon;
do $$ begin
  perform public.my_order_count();
  raise exception 'anon ran my_order_count';
exception when insufficient_privilege then raise notice 'ok - anon cannot run my_order_count';
end $$;
do $$ begin
  perform public.admin_order_counts();
  raise exception 'anon ran admin_order_counts';
exception when insufficient_privilege then raise notice 'ok - anon cannot run admin_order_counts';
end $$;
reset role;

-- ── Staff/admin badge ───────────────────────────────────────────────
set local role authenticated;
select pg_temp.as_user('80000000-0000-0000-0000-0000000000c1');
do $$ begin
  perform public.admin_order_counts();
  raise exception 'customer ran admin_order_counts';
exception when insufficient_privilege then raise notice 'ok - customers cannot run admin_order_counts';
end $$;

-- Totals include orders from other tests in the same database, so compare against the list's own queries.
select pg_temp.as_user('80000000-0000-0000-0000-0000000000b1');
select pg_temp.assert(
  (select (r ->> 'open')::int = (select count(*) from public.orders o where public.is_open(o))
      and (r ->> 'total')::int = (select count(*) from public.orders)
   from (select public.admin_order_counts() r) x),
  'staff: open = the Open tab''s filter (is_open), total = all orders');
select pg_temp.assert(
  (select count(*) = 4 from public.orders o join t on t.id = o.id where public.is_open(o)),
  'the 4 open fixtures are exactly the ones expected');
select pg_temp.as_user('80000000-0000-0000-0000-0000000000a1');
select (public.admin_order_counts() ->> 'open')::int as open_before \gset
reset role;

-- Delivering one open order lowers the count by exactly 1.
update public.orders set fulfilment_status = 'delivered' where id = (select id from t where name = 'paid_shipped');
set local role authenticated;
select pg_temp.as_user('80000000-0000-0000-0000-0000000000a1');
select pg_temp.assert((public.admin_order_counts() ->> 'open')::int = :open_before - 1, 'admin: delivering an order lowers open by 1');
reset role;

rollback;

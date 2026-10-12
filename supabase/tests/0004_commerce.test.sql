\set ON_ERROR_STOP on
begin;

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- ── Fixture ─────────────────────────────────────────────────────────
update public.site_settings set value = value || '{"business_state":"CG"}' where key = 'tax';
insert into public.categories (id, slug, name, is_active) values
  ('41000000-0000-0000-0000-000000000001', 'cx-flour', 'CX Flour', true),
  ('41000000-0000-0000-0000-000000000002', 'cx-other', 'CX Other', true);
insert into public.products (id, slug, name, category_id, status, data_verified) values
  ('42000000-0000-0000-0000-000000000001', 'cx-atta', 'CX Atta', '41000000-0000-0000-0000-000000000001', 'published', true),
  ('42000000-0000-0000-0000-000000000002', 'cx-draft', 'CX Draft', '41000000-0000-0000-0000-000000000001', 'draft', false);
insert into public.product_variants (id, product_id, sku, label, price_paise, mrp_paise, gst_rate_bp, max_qty) values
  ('43000000-0000-0000-0000-00000000000a', '42000000-0000-0000-0000-000000000001', 'CX-A', '1 kg', 12000, 13000, 500, 5),
  ('43000000-0000-0000-0000-00000000000b', '42000000-0000-0000-0000-000000000001', 'CX-B', '5 kg', 55000, null, 500, 5),
  ('43000000-0000-0000-0000-00000000000c', '42000000-0000-0000-0000-000000000001', 'CX-C', '2 kg', 30000, null, 1200, 5),
  ('43000000-0000-0000-0000-00000000000d', '42000000-0000-0000-0000-000000000002', 'CX-D', '1 kg', 9000, null, 500, 5);
insert into public.inventory (variant_id, on_hand, reserved) values
  ('43000000-0000-0000-0000-00000000000a', 10, 0),
  ('43000000-0000-0000-0000-00000000000b', 0, 0),
  ('43000000-0000-0000-0000-00000000000c', 3, 0),
  ('43000000-0000-0000-0000-00000000000d', 10, 0);
insert into public.shipping_zones (name, state_codes, pincode_prefixes, flat_fee_paise, free_above_paise, cod_allowed, sort_order) values
  ('Chhattisgarh', '{CG}', '{49}', 5000, 100000, true, 1),
  ('West & North', '{MH,DL}', '{}', 8000, null, false, 2);
insert into public.coupons (code, type, value, max_discount_paise, min_order_paise, ends_at, usage_limit, eligible_category_ids) values
  ('SAVE10', 'percent', 10, 2000, 0, null, null, '{}'),
  ('FLAT50', 'fixed', 5000, null, 20000, null, null, '{}'),
  ('OLD', 'percent', 5, null, 0, now() - interval '1 day', null, '{}'),
  ('ONCE', 'fixed', 1000, null, 0, null, 1, '{}'),
  ('ONEPAISA', 'fixed', 1, null, 0, null, null, '{}'),
  ('OTHERCAT', 'percent', 50, null, 0, null, null, '{41000000-0000-0000-0000-000000000002}');

create function pg_temp.items(variadic pairs text[]) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('variantId', '43000000-0000-0000-0000-00000000000' || pairs[i], 'qty', pairs[i + 1]::int)), '[]')
  from generate_series(1, array_length(pairs, 1), 2) i
$$;

-- ── quote_cart: lines, shipping, GST ────────────────────────────────
select pg_temp.assert(
  (select (q ->> 'subtotal_paise')::int = 24000 and q -> 'shipping' ->> 'status' = 'needs_pincode' and not (q ->> 'can_checkout')::boolean
   from (select public.quote_cart(pg_temp.items('a', '2')) q) x),
  'quote: subtotal from DB prices; no PIN → cannot checkout');

select pg_temp.assert(
  (select (q ->> 'shipping_paise')::int = 5000 and (q ->> 'total_paise')::int = 29000 and (q ->> 'tax_paise')::int = 1143
      and q -> 'tax_breakdown' ->> 'type' = 'intra' and (q -> 'tax_breakdown' ->> 'cgst_paise')::int = 571
      and (q -> 'tax_breakdown' ->> 'sgst_paise')::int = 572 and (q ->> 'can_checkout')::boolean
   from (select public.quote_cart(pg_temp.items('a', '2'), null, '492001', 'CG') q) x),
  'quote: CG zone fee, inclusive GST 1143 split CGST 571 + SGST 572');

select pg_temp.assert(
  (select q -> 'tax_breakdown' ->> 'type' = 'inter' and (q -> 'tax_breakdown' ->> 'igst_paise')::int = 1143 and (q ->> 'shipping_paise')::int = 8000
   from (select public.quote_cart(pg_temp.items('a', '2'), null, '400001', 'MH') q) x),
  'quote: inter-state → IGST, other zone fee');

select pg_temp.assert(
  (select public.quote_cart(pg_temp.items('a', '1'), null, '560001', 'KA') -> 'shipping' ->> 'status') = 'not_serviceable',
  'quote: unserved PIN/state → not_serviceable');
select pg_temp.assert(
  (select public.quote_cart(pg_temp.items('a', '1'), null, '012345', 'CG') -> 'shipping' ->> 'status') = 'invalid_pincode',
  'quote: invalid PIN rejected');

select pg_temp.assert(
  (select (q ->> 'shipping_paise')::int = 0 from (select public.quote_cart(pg_temp.items('c', '3', 'a', '1'), null, '492001', 'CG') q) x),
  'quote: free shipping above threshold (102000 ≥ 100000)');

-- Tampering / availability
select pg_temp.assert(
  (select (q ->> 'subtotal_paise')::int = 12000
   from (select public.quote_cart('[{"variantId":"43000000-0000-0000-0000-00000000000a","qty":1,"price":1,"unit_price_paise":1}]'::jsonb) q) x),
  'quote: client-supplied prices are ignored');
select pg_temp.assert(
  (select (q ->> 'subtotal_paise')::int = 36000 and jsonb_array_length(q -> 'lines') = 1
   from (select public.quote_cart(pg_temp.items('a', '1', 'a', '2')) q) x),
  'quote: duplicate lines merged by variant');
select pg_temp.assert(
  (select jsonb_array_length(q -> 'lines') = 0
   from (select public.quote_cart('[{"variantId":"nope","qty":1},{"variantId":"43000000-0000-0000-0000-00000000000a","qty":-3},"x"]'::jsonb) q) x),
  'quote: malformed entries dropped');
select pg_temp.assert(
  (select string_agg(l ->> 'issue', ',' order by l ->> 'sku') = 'out_of_stock,insufficient_stock,unavailable' and (q ->> 'subtotal_paise')::int = 0
   from (select public.quote_cart(pg_temp.items('b', '1', 'c', '4', 'd', '1')) q) x, jsonb_array_elements(q -> 'lines') l
   group by q),
  'quote: out of stock / insufficient / draft product flagged and excluded from totals');
select pg_temp.assert(
  (select (public.quote_cart(pg_temp.items('a', '6'), null, '492001', 'CG') -> 'lines' -> 0 ->> 'issue') = 'above_max_qty'),
  'quote: max quantity enforced');
select pg_temp.assert(
  (select not (public.quote_cart(pg_temp.items('b', '1', 'a', '1'), null, '492001', 'CG') ->> 'can_checkout')::boolean),
  'quote: any problem line blocks checkout');

-- Coupons
select pg_temp.assert(
  (select (q ->> 'discount_paise')::int = 2000 and (q ->> 'total_paise')::int = 27000 and (q ->> 'tax_paise')::int = 1048
      and q -> 'coupon' ->> 'status' = 'applied'
   from (select public.quote_cart(pg_temp.items('a', '2'), 'save10', '492001', 'CG') q) x),
  'coupon: 10% capped at ₹20, case-insensitive; GST on discounted amount');
select pg_temp.assert(
  (select public.quote_cart(pg_temp.items('a', '1'), 'FLAT50', '492001', 'CG') -> 'coupon' ->> 'status') = 'below_minimum',
  'coupon: minimum order enforced');
select pg_temp.assert(
  (select public.quote_cart(pg_temp.items('a', '1'), 'OLD', '492001', 'CG') -> 'coupon' ->> 'status') = 'expired',
  'coupon: expired rejected');
select pg_temp.assert(
  (select q -> 'coupon' ->> 'status' = 'invalid' and not (q ->> 'can_checkout')::boolean
   from (select public.quote_cart(pg_temp.items('a', '1'), 'NOPE', '492001', 'CG') q) x),
  'coupon: unknown code is invalid and blocks checkout until removed');
select pg_temp.assert(
  (select public.quote_cart(pg_temp.items('a', '1'), 'OTHERCAT', '492001', 'CG') -> 'coupon' ->> 'status') = 'not_applicable',
  'coupon: category-restricted coupon does not apply to other categories');
select pg_temp.assert(
  (select sum((l ->> 'line_discount_paise')::int) = (q ->> 'discount_paise')::int
      and sum((l ->> 'line_total_paise')::int) = (q ->> 'subtotal_paise')::int - (q ->> 'discount_paise')::int
   from (select public.quote_cart(pg_temp.items('a', '1', 'c', '1'), 'SAVE10', '492001', 'CG') q) x, jsonb_array_elements(q -> 'lines') l
   group by q),
  'coupon: line discounts sum exactly to the order discount');
select pg_temp.assert(
  (select sum((l ->> 'line_discount_paise')::int) = 1
   from (select public.quote_cart(pg_temp.items('a', '1', 'c', '1'), 'ONEPAISA', '492001', 'CG') q) x, jsonb_array_elements(q -> 'lines') l),
  'coupon: a 1-paisa discount is still fully allocated (remainder handling)');

-- ── Permissions ─────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claim.role', 'anon', true);
select pg_temp.assert((public.quote_cart(pg_temp.items('a', '1')) ->> 'subtotal_paise')::int = 12000, 'anon can quote');
do $$ begin
  perform public.create_order('{}'::jsonb, repeat('a', 64));
  raise exception 'anon called create_order';
exception when insufficient_privilege then raise notice 'ok - anon cannot call create_order';
end $$;
do $$ begin
  perform public.process_razorpay_webhook('x', 'payment.captured', '{}'::jsonb);
  raise exception 'anon called webhook processor';
exception when insufficient_privilege then raise notice 'ok - anon cannot call the webhook processor';
end $$;
reset role;

-- ── create_order (service role) ─────────────────────────────────────
create function pg_temp.order_input(k text, its jsonb, pin text default '492001', st text default 'CG', method text default 'razorpay', coupon text default null, email text default 'buyer@example.com')
returns jsonb language sql as $$
  select jsonb_build_object('idempotency_key', k, 'items', its, 'email', email, 'phone', '9876543210',
    'payment_method', method, 'coupon', coupon, 'total_paise', 1,
    'shipping_address', jsonb_build_object('full_name', 'Test Buyer', 'line1', '12 Main Road', 'city', 'Raipur', 'state_code', st, 'pincode', pin))
$$;

set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);

select pg_temp.assert((public.create_order('{"items":[]}'::jsonb, repeat('a', 64)) ->> 'error') = 'invalid_request', 'create_order: idempotency key required');

create temp table t_orders (name text primary key, res jsonb) on commit drop;
grant all on t_orders to service_role;
grant select on t_orders to anon, authenticated;
insert into t_orders values ('r1', public.create_order(pg_temp.order_input('key-razorpay-0000001', pg_temp.items('a', '2')), encode(extensions.digest('token-r1-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', 'sha256'), 'hex')));

select pg_temp.assert(
  (select (res ->> 'ok')::boolean and (res ->> 'total_paise')::int = 29000 and res ->> 'status' = 'pending_payment' from t_orders where name = 'r1'),
  'create_order: totals re-quoted server-side (client total_paise=1 ignored)');
select pg_temp.assert(
  (select reserved = 2 and on_hand = 10 from public.inventory where variant_id = '43000000-0000-0000-0000-00000000000a'),
  'create_order: online order reserves stock');
select pg_temp.assert(
  (select (r ->> 'replay')::boolean and r ->> 'reference' = (select res ->> 'reference' from t_orders where name = 'r1')
   from (select public.create_order(pg_temp.order_input('key-razorpay-0000001', pg_temp.items('a', '5')), repeat('b', 64)) r) x),
  'create_order: same idempotency key returns the same order (double submit)');
select pg_temp.assert(
  (select count(*) = 1 from public.orders where idempotency_key = 'key-razorpay-0000001')
  and (select reserved = 2 from public.inventory where variant_id = '43000000-0000-0000-0000-00000000000a'),
  'create_order: replay creates nothing and reserves nothing');
select pg_temp.assert(
  (select count(*) = 1 and min(line_total_paise) = 24000 and min(product_name) = 'CX Atta'
   from public.order_items oi join public.orders o on o.id = oi.order_id where o.idempotency_key = 'key-razorpay-0000001'),
  'create_order: item snapshot stored');

insert into t_orders values ('c3', public.create_order(pg_temp.order_input('key-take-all-c00001', pg_temp.items('c', '3')), repeat('c', 64)));
select pg_temp.assert(
  (select public.create_order(pg_temp.order_input('key-too-late-c00001', pg_temp.items('c', '1')), repeat('d', 64)) ->> 'error') = 'cannot_checkout',
  'create_order: out-of-stock at checkout is blocked');
select pg_temp.assert(
  (select public.create_order(pg_temp.order_input('key-cod-off-000001', pg_temp.items('a', '1'), method => 'cod'), repeat('e', 64)) ->> 'error') = 'cod_unavailable',
  'create_order: COD refused while disabled in settings');
select pg_temp.assert(
  (select public.create_order(pg_temp.order_input('key-bad-pin-000001', pg_temp.items('a', '1'), pin => '12345'), repeat('f', 64)) ->> 'error') = 'invalid_address',
  'create_order: invalid PIN rejected');

reset role;
update public.site_settings set value = value || '{"cod_enabled": true}' where key = 'checkout';
set local role service_role;
insert into t_orders values ('cod', public.create_order(pg_temp.order_input('key-cod-on-0000001', pg_temp.items('a', '1'), method => 'cod', coupon => 'ONCE'), repeat('1', 64)));
select pg_temp.assert(
  (select res ->> 'status' = 'confirmed' and (res ->> 'total_paise')::int = 16000 from t_orders where name = 'cod'),
  'create_order: COD order confirmed with coupon (12000 − 1000 + 5000)');
select pg_temp.assert(
  (select on_hand = 9 and reserved = 2 from public.inventory where variant_id = '43000000-0000-0000-0000-00000000000a'),
  'create_order: COD deducts stock immediately');
select pg_temp.assert(
  (select public.create_order(pg_temp.order_input('key-cod-mh-0000001', pg_temp.items('a', '1'), pin => '400001', st => 'MH', method => 'cod'), repeat('2', 64)) ->> 'error') = 'cod_unavailable',
  'create_order: COD refused where the zone does not allow it');
select pg_temp.assert(
  (select public.quote_cart(pg_temp.items('a', '1'), 'ONCE', '492001', 'CG') -> 'coupon' ->> 'status') = 'exhausted',
  'coupon: usage limit counts redemptions');

-- ── Payment lifecycle ───────────────────────────────────────────────
create function pg_temp.order_id(n text) returns uuid language sql as $$ select (res ->> 'order_id')::uuid from t_orders where name = n $$;

select pg_temp.assert((public.claim_razorpay_slot(pg_temp.order_id('r1'), 29000) ->> 'claimed')::boolean, 'payment: first claim wins the Razorpay slot');
select pg_temp.assert(not (public.claim_razorpay_slot(pg_temp.order_id('r1'), 29000) ->> 'claimed')::boolean, 'payment: second concurrent claim does not');
select public.attach_razorpay_order(pg_temp.order_id('r1'), 'order_TEST_R1', 29000);

select pg_temp.assert(
  (select r ->> 'error' = 'order_mismatch' from (select public.record_payment_authorized('LF-0000-WRONG1', 'order_TEST_R1', 'pay_TEST_R1') r) x),
  'payment: a Razorpay order cannot be confirmed against a different order reference');
select pg_temp.assert(
  (select (r ->> 'payment_status') = 'authorized' from (select public.record_payment_authorized((select res ->> 'reference' from t_orders where name = 'r1'), 'order_TEST_R1', 'pay_TEST_R1') r) x),
  'payment: checkout success only marks the payment authorized');
select pg_temp.assert(
  (select payment_status = 'authorized' and status = 'pending_payment' from public.orders where id = pg_temp.order_id('r1')),
  'payment: an authorized-but-unconfirmed order is NOT paid');

create function pg_temp.captured(rp_order text, amount int) returns jsonb language sql as $$
  select jsonb_build_object('event', 'payment.captured', 'payload', jsonb_build_object('payment', jsonb_build_object('entity',
    jsonb_build_object('id', 'pay_' || rp_order, 'order_id', rp_order, 'amount', amount, 'status', 'captured'))))
$$;

select pg_temp.assert(public.process_razorpay_webhook('evt_mismatch', 'payment.captured', pg_temp.captured('order_TEST_R1', 100)) = 'amount_mismatch',
  'webhook: wrong amount is not accepted');
select pg_temp.assert((select payment_status <> 'paid' from public.orders where id = pg_temp.order_id('r1')), 'webhook: order still unpaid after mismatch');

select pg_temp.assert(public.process_razorpay_webhook('evt_paid_1', 'payment.captured', pg_temp.captured('order_TEST_R1', 29000)) = 'paid', 'webhook: verified capture marks the order paid');
select pg_temp.assert(public.process_razorpay_webhook('evt_paid_1', 'payment.captured', pg_temp.captured('order_TEST_R1', 29000)) = 'duplicate', 'webhook: replay #1 is a no-op');
select pg_temp.assert(public.process_razorpay_webhook('evt_paid_1', 'payment.captured', pg_temp.captured('order_TEST_R1', 29000)) = 'duplicate', 'webhook: replay #2 is a no-op');
select pg_temp.assert(public.process_razorpay_webhook('evt_paid_1', 'payment.captured', pg_temp.captured('order_TEST_R1', 29000)) = 'duplicate', 'webhook: replay #3 is a no-op');
select pg_temp.assert(public.process_razorpay_webhook('evt_order_paid', 'order.paid', pg_temp.captured('order_TEST_R1', 29000)) = 'already_paid', 'webhook: a second, different event cannot pay twice');
select pg_temp.assert(
  (select count(*) = 1 from public.order_events where order_id = pg_temp.order_id('r1') and type = 'paid'),
  'webhook: exactly one state change to paid');
select pg_temp.assert(
  (select on_hand = 7 and reserved = 0 from public.inventory where variant_id = '43000000-0000-0000-0000-00000000000a'),
  'webhook: payment converts the reservation into a deduction exactly once');

-- payment.failed releases stock
select public.claim_razorpay_slot(pg_temp.order_id('c3'), 90000 + 0);
select public.attach_razorpay_order(pg_temp.order_id('c3'), 'order_TEST_C3', (select total_paise from public.orders where id = pg_temp.order_id('c3')));
select pg_temp.assert(public.process_razorpay_webhook('evt_fail_c3', 'payment.failed',
  jsonb_build_object('payload', jsonb_build_object('payment', jsonb_build_object('entity', jsonb_build_object('id', 'pay_F', 'order_id', 'order_TEST_C3', 'amount', 1))))) = 'failed',
  'webhook: payment.failed processed');
select pg_temp.assert(
  (select status = 'cancelled' and payment_status = 'failed' and stock_state = 'released' from public.orders where id = pg_temp.order_id('c3'))
  and (select reserved = 0 from public.inventory where variant_id = '43000000-0000-0000-0000-00000000000c'),
  'webhook: failed payment cancels the order and releases stock');

-- Expiry + late capture
insert into t_orders values ('exp', public.create_order(pg_temp.order_input('key-will-expire-0001', pg_temp.items('c', '1')), repeat('3', 64)));
select public.claim_razorpay_slot(pg_temp.order_id('exp'), 1);
select public.attach_razorpay_order(pg_temp.order_id('exp'), 'order_TEST_EXP', (select total_paise from public.orders where id = pg_temp.order_id('exp')));
reset role;
update public.orders set expires_at = now() - interval '1 minute' where id = pg_temp.order_id('exp');
set local role service_role;
select pg_temp.assert(public.expire_stale_orders() >= 1, 'expiry: stale unpaid orders expire');
select pg_temp.assert(
  (select status = 'expired' and stock_state = 'released' from public.orders where id = pg_temp.order_id('exp')),
  'expiry: expired order released its stock');
select pg_temp.assert(
  public.process_razorpay_webhook('evt_late', 'payment.captured',
    pg_temp.captured('order_TEST_EXP', (select total_paise::int from public.orders where id = pg_temp.order_id('exp')))) = 'paid',
  'late capture after expiry is still recorded as paid');
select pg_temp.assert(
  (select count(*) = 1 from public.order_events where order_id = pg_temp.order_id('exp') and type = 'paid_after_release'),
  'late capture is flagged for review');
reset role;

-- ── Customer access ─────────────────────────────────────────────────
set local role anon;
select pg_temp.assert(
  (select v ->> 'email' = 'buyer@example.com' and v ->> 'payment_status' = 'paid'
   from (select public.get_order_by_token((select res ->> 'reference' from t_orders where name = 'r1'), 'token-r1-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx') v) x),
  'confirmation: reference + token returns the order');
select pg_temp.assert(
  public.get_order_by_token((select res ->> 'reference' from t_orders where name = 'r1'), 'wrong-token-xxxxxxxxxxxxxxxxxxxxxxxxxxxx') is null,
  'confirmation: a reference alone (wrong token) reveals nothing');
select pg_temp.assert(
  (select (r ->> 'ok')::boolean and r -> 'order' -> 'shipping_address' = 'null'::jsonb and r -> 'order' ->> 'email' is null
   from (select public.lookup_order((select res ->> 'reference' from t_orders where name = 'r1'), 'BUYER@example.com', '10.0.0.1') r) x),
  'track: reference + email works and never exposes address/email');
select pg_temp.assert(
  (select (public.lookup_order((select res ->> 'reference' from t_orders where name = 'r1'), '+91 98765 43210', '10.0.0.1') ->> 'ok')::boolean),
  'track: reference + phone (with +91) works');
select pg_temp.assert(
  (select public.lookup_order((select res ->> 'reference' from t_orders where name = 'r1'), 'someone@else.com', '10.0.0.1') ->> 'error') = 'not_found',
  'track: wrong contact → not found');
do $$ begin
  for i in 1..10 loop perform public.lookup_order('LF-0000-AAAAAA', 'x@y.zz', '10.9.9.9'); end loop;
end $$;
select pg_temp.assert(public.lookup_order('LF-0000-AAAAAA', 'x@y.zz', '10.9.9.9') ->> 'error' = 'rate_limited', 'track: brute force is rate limited');
select pg_temp.assert((select count(*) from public.orders) = 0, 'anon cannot read orders');
reset role;

-- Customer sees own orders only; profile auto-created on sign-up
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'own@test.local'), ('00000000-0000-0000-0000-0000000000f2', 'other@test.local');
select pg_temp.assert((select count(*) = 2 from public.profiles where user_id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')),
  'profiles created automatically for new users');
update public.orders set user_id = '00000000-0000-0000-0000-0000000000f1' where id = pg_temp.order_id('r1');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', true);
select pg_temp.assert((select count(*) = 1 from public.orders), 'customer sees exactly their own order');
select pg_temp.assert((select count(*) >= 1 from public.order_items), 'customer sees their order items');
do $$ begin
  update public.orders set payment_status = 'paid';
  raise exception 'customer updated an order';
exception when insufficient_privilege then raise notice 'ok - customer cannot update orders';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);
select pg_temp.assert((select count(*) = 0 from public.orders), 'another customer sees none of them');
reset role;

-- Regression: citext comparisons under search_path='' must stay case-insensitive.
set local role anon;
do $$ begin
  for i in 1..5 loop perform public.submit_enquiry(p_name => 'Case', p_message => 'Case test ' || i, p_email => 'Case.Test@Example.com'); end loop;
  begin
    perform public.submit_enquiry(p_name => 'Case', p_message => 'Changed case', p_email => 'case.test@EXAMPLE.com');
    raise exception 'rate limit bypassed by changing email case';
  exception when raise_exception then
    if sqlerrm <> 'rate_limited' then raise; end if;
    raise notice 'ok - enquiry rate limit is case-insensitive';
  end;
end $$;
reset role;

-- Phase 6 security pass: the two remaining public write paths are rate-limited too.
update public.inventory set on_hand = on_hand + 100 where variant_id = '43000000-0000-0000-0000-00000000000a';
set local role service_role;
select set_config('request.jwt.claim.role', 'service_role', true);
do $$ begin
  for i in 1..5 loop
    if (public.create_order(pg_temp.order_input('key-flood-' || lpad(i::text, 10, '0'), pg_temp.items('a', '1'), email => 'Flood@Example.com'),
        encode(extensions.digest('token-flood-' || i || repeat('x', 40), 'sha256'), 'hex')) ->> 'ok')::boolean is not true then
      raise exception 'setup: order % was not created', i;
    end if;
  end loop;
end $$;
select pg_temp.assert(
  (public.create_order(pg_temp.order_input('key-flood-0000000006', pg_temp.items('a', '1'), email => 'flood@EXAMPLE.com'),
     encode(extensions.digest('token-flood-6' || repeat('x', 40), 'sha256'), 'hex')) ->> 'error') = 'rate_limited',
  'create_order: 6th order for one email within 10 minutes is refused (case-insensitive)');
reset role;

insert into public.newsletter_subscriptions (email, consent_text)
  select 'bulk' || i || '@example.com', 'I agree' from generate_series(1, 100) i;
set local role anon;
do $$ begin
  perform public.subscribe_newsletter('one-more@example.com', 'I agree');
  raise exception 'newsletter rate limit not enforced';
exception when raise_exception then
  if sqlerrm <> 'rate_limited' then raise; end if;
  raise notice 'ok - newsletter: 101st signup within 10 minutes is refused';
end $$;
reset role;

rollback;

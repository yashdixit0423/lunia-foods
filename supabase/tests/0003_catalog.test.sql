\set ON_ERROR_STOP on
begin;

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- Fixture (as owner): a category, a published+verified product with one in-stock and one
-- out-of-stock variant, and a draft product.
insert into public.categories (id, slug, name, is_active) values
  ('10000000-0000-0000-0000-000000000001', 'test-cat', 'Test Category', true),
  ('10000000-0000-0000-0000-000000000002', 'test-hidden', 'Hidden Category', false);
insert into public.products (id, slug, name, category_id, status, data_verified, short_description) values
  ('20000000-0000-0000-0000-000000000001', 'test-live-atta', 'Zeta Test Atta', '10000000-0000-0000-0000-000000000001', 'published', true, 'Stone ground'),
  ('20000000-0000-0000-0000-000000000002', 'test-draft-atta', 'Zeta Draft Atta', '10000000-0000-0000-0000-000000000001', 'draft', false, null),
  ('20000000-0000-0000-0000-000000000003', 'test-live-100pct', 'Zeta 100% Special_Atta', '10000000-0000-0000-0000-000000000001', 'published', true, null);
insert into public.product_variants (id, product_id, sku, label, price_paise, mrp_paise, max_qty) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'TEST-1KG', '1 kg', 12000, 13000, 4),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'TEST-5KG', '5 kg', 55000, null, 4),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'TEST-DRAFT', '1 kg', 9000, null, 10),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000003', 'TEST-SPECIAL', '2 kg', 30000, null, 10);
insert into public.inventory (variant_id, on_hand, reserved, low_stock_threshold) values
  ('30000000-0000-0000-0000-000000000001', 50, 2, 5),
  ('30000000-0000-0000-0000-000000000002', 3, 3, 5),
  ('30000000-0000-0000-0000-000000000003', 10, 0, 5),
  ('30000000-0000-0000-0000-000000000004', 4, 0, 5);
insert into public.reviews (product_id, author_name, rating, body, status) values
  ('20000000-0000-0000-0000-000000000001', 'Approved Person', 5, 'Genuinely approved review text', 'approved'),
  ('20000000-0000-0000-0000-000000000001', 'Pending Person', 1, 'Still waiting for moderation', 'pending');

-- Database-level rules
do $$ begin
  update public.products set status = 'published' where slug = 'test-draft-atta';
  raise exception 'published an unverified product';
exception when check_violation then raise notice 'ok - cannot publish an unverified product';
end $$;
do $$ begin
  update public.product_variants set price_paise = 99999 where sku = 'TEST-1KG';
  raise exception 'price above MRP accepted';
exception when check_violation then raise notice 'ok - price cannot exceed MRP';
end $$;
select pg_temp.assert((select published_at is not null from public.products where slug = 'test-live-atta'), 'published_at set on publish');

-- ── anon ────────────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);

select pg_temp.assert((select count(*) from public.products where slug like 'test-%') = 2, 'anon sees only published products');
select pg_temp.assert((select count(*) from public.product_variants where sku = 'TEST-DRAFT') = 0, 'anon cannot see draft variants');
select pg_temp.assert((select count(*) from public.categories where slug = 'test-hidden') = 0, 'anon cannot see inactive categories');
select pg_temp.assert((select count(*) from public.inventory) = 0, 'anon cannot read inventory');
select pg_temp.assert(
  (select in_stock and not low_stock and max_orderable = 4 from public.variant_availability where variant_id = '30000000-0000-0000-0000-000000000001'),
  'availability: in stock, capped at max_qty (48 free → 4)');
select pg_temp.assert(
  (select not in_stock and max_orderable = 0 from public.variant_availability where variant_id = '30000000-0000-0000-0000-000000000002'),
  'availability: fully reserved variant is out of stock');
select pg_temp.assert(
  (select low_stock from public.variant_availability where variant_id = '30000000-0000-0000-0000-000000000004'),
  'availability: low stock flagged');
select pg_temp.assert(
  (select count(*) from public.variant_availability where variant_id = '30000000-0000-0000-0000-000000000003') = 0,
  'availability hides draft variants from anon');

select pg_temp.assert((select count(*) from public.search_catalog(p_category => 'test-cat')) = 2, 'search: category filter, published only');
select pg_temp.assert((select count(*) from public.search_catalog(p_category => 'test-cat', p_include_unpublished => true)) = 2, 'search: anon cannot opt in to drafts');
select pg_temp.assert((select count(*) from public.search_catalog(p_q => 'zeta test')) = 1, 'search: text match');
select pg_temp.assert((select count(*) from public.search_catalog(p_q => 'stone ground')) = 1, 'search: matches short description');
select pg_temp.assert((select count(*) from public.search_catalog(p_q => '100%', p_category => 'test-cat')) = 1, 'search: % is literal, not a wildcard');
select pg_temp.assert((select count(*) from public.search_catalog(p_q => 'l_ve', p_category => 'test-cat')) = 0, 'search: _ is literal, not a wildcard');
select pg_temp.assert((select count(*) from public.search_catalog(p_category => 'test-cat', p_min_paise => 40000)) = 1, 'search: min price filter');
select pg_temp.assert((select count(*) from public.search_catalog(p_category => 'test-cat', p_max_paise => 20000)) = 1, 'search: max price filter');
select pg_temp.assert(
  (select slug from public.search_catalog(p_category => 'test-cat', p_sort => 'price_asc') limit 1) = 'test-live-atta',
  'search: price ascending');
select pg_temp.assert(
  (select slug from public.search_catalog(p_category => 'test-cat', p_sort => 'price_desc') limit 1) = 'test-live-atta',
  'search: price descending uses max price (55000 > 30000)');
select pg_temp.assert(
  (select total_count from public.search_catalog(p_category => 'test-cat', p_limit => 1) limit 1) = 2,
  'search: total_count independent of page size');
select pg_temp.assert(
  (select min_price_paise = 12000 and max_price_paise = 55000 and mrp_paise_at_min = 13000 from public.search_catalog(p_q => 'zeta test')),
  'search: price range + MRP of cheapest variant');
select pg_temp.assert(
  (select product_count from public.category_cards() where slug = 'test-cat') = 2,
  'category cards count published products');
select pg_temp.assert(
  (select count(*) from public.reviews where product_id = '20000000-0000-0000-0000-000000000001') = 1,
  'anon sees approved reviews only');
reset role;

-- ── service role (server preview) ───────────────────────────────────
select set_config('request.jwt.claim.role', 'service_role', true);
select pg_temp.assert((select count(*) from public.search_catalog(p_category => 'test-cat', p_include_unpublished => true)) = 3, 'service role can preview drafts');
select pg_temp.assert((select count(*) from public.search_catalog(p_category => 'test-cat')) = 2, 'drafts only when explicitly requested');
select pg_temp.assert((select product_count from public.category_cards(true) where slug = 'test-cat') = 3, 'preview category count includes drafts');
select set_config('request.jwt.claim.role', '', true);

-- ── customer cannot write catalogue ─────────────────────────────────
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'cust3@test.local');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
do $$ begin
  update public.product_variants set price_paise = 1 where sku = 'TEST-1KG';
  if found then raise exception 'customer changed a price'; end if;
  raise notice 'ok - customer cannot change prices';
end $$;
do $$ begin
  insert into public.reviews (product_id, author_name, rating, body, status)
  values ('20000000-0000-0000-0000-000000000001', 'Fake', 5, 'Self-approved fake review', 'approved');
  raise exception 'customer inserted an approved review';
exception when insufficient_privilege then raise notice 'ok - customer cannot insert reviews';
end $$;
reset role;

rollback;

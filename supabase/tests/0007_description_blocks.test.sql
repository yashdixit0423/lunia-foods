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

insert into auth.users (id, email) values
  ('70000000-0000-0000-0000-0000000000a1', 'desc-admin@test.local'),
  ('70000000-0000-0000-0000-0000000000c1', 'desc-shopper@test.local');
insert into public.user_roles (user_id, role) values ('70000000-0000-0000-0000-0000000000a1', 'admin');
insert into public.products (id, slug, name, status, data_verified) values
  ('72000000-0000-0000-0000-000000000001', 'desc-atta', 'Desc Atta', 'published', true);

-- Helpers: a valid image block for product 1, and a text block.
create function pg_temp.img(alt text default 'Back label of the 5 kg pack', product text default '72000000-0000-0000-0000-000000000001',
  extra jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('type', 'image', 'path', 'products/' || product || '/description/' || gen_random_uuid() || '.webp',
    'alt', alt, 'width', 1200, 'height', 900, 'layout', 'inset') || extra
$$;
create function pg_temp.txt(md text default 'Stone-ground **whole wheat**.') returns jsonb language sql as $$
  select jsonb_build_object('type', 'text', 'markdown', md)
$$;
create function pg_temp.ok(b jsonb) returns boolean language sql as $$
  select public.valid_description_blocks('72000000-0000-0000-0000-000000000001', b)
$$;

-- ── Shape validation (the CHECK's function) ─────────────────────────
select pg_temp.assert(pg_temp.ok('[]'), 'empty list is valid');
select pg_temp.assert(pg_temp.ok(jsonb_build_array(pg_temp.txt(), pg_temp.img(), pg_temp.txt('More'))), 'text + image + text is valid');
select pg_temp.assert(pg_temp.ok(jsonb_build_array(pg_temp.img(extra => '{"caption":"Rotis made with this atta","layout":"full"}'))), 'caption + full layout valid');
select pg_temp.assert(not pg_temp.ok('{"type":"text"}'), 'non-array rejected');
select pg_temp.assert(not pg_temp.ok('[{"type":"video","path":"x"}]'), 'unknown block type rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.txt('   '))), 'blank text rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.txt(repeat('a', 3001)))), 'text over 3000 chars rejected');
select pg_temp.assert(pg_temp.ok(jsonb_build_array(pg_temp.txt(repeat('a', 3000)))), 'text of exactly 3000 chars accepted');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.txt() || '{"html":"<b>x</b>"}')), 'extra keys rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img() - 'alt')), 'missing alt rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(alt => 'pic'))), 'alt under 5 chars rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(alt => '     abc     '))), 'alt is measured trimmed');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(alt => repeat('a', 201)))), 'alt over 200 chars rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => jsonb_build_object('caption', repeat('c', 201))))), 'caption over 200 rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => '{"layout":"left"}'))), 'unknown layout rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => '{"width":0}'))), 'zero width rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => '{"width":"1200"}'))), 'string width rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => '{"height":12.5}'))), 'fractional height rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => '{"path":"https://evil.example/x.webp"}'))), 'external URL rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(product => '72000000-0000-0000-0000-000000000999'))), 'another product''s folder rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => jsonb_build_object('path',
  'products/72000000-0000-0000-0000-000000000001/description/../../other.webp')))), 'path traversal rejected');
select pg_temp.assert(not pg_temp.ok(jsonb_build_array(pg_temp.img(extra => jsonb_build_object('path',
  'products/72000000-0000-0000-0000-000000000001/gallery/' || gen_random_uuid() || '.webp')))), 'outside description/ rejected');
select pg_temp.assert(pg_temp.ok((select jsonb_agg(pg_temp.img()) from generate_series(1, 8))), '8 images accepted');
select pg_temp.assert(not pg_temp.ok((select jsonb_agg(pg_temp.img()) from generate_series(1, 9))), '9 images rejected');
select pg_temp.assert(pg_temp.ok((select jsonb_agg(pg_temp.txt('t' || i)) from generate_series(1, 20) i)), '20 blocks accepted');
select pg_temp.assert(not pg_temp.ok((select jsonb_agg(pg_temp.txt('t' || i)) from generate_series(1, 21) i)), '21 blocks rejected');

-- The CHECK itself (direct write, bypassing the RPC)
do $$ begin
  update public.products set description_blocks = jsonb_build_array(pg_temp.img() - 'alt') where slug = 'desc-atta';
  raise exception 'CHECK did not fire';
exception when check_violation then raise notice 'ok - CHECK constraint rejects invalid blocks on direct writes';
end $$;

-- ── Backfill function used by the migration ─────────────────────────
select pg_temp.assert(public.description_to_blocks('Old plain description') = '[{"type":"text","markdown":"Old plain description"}]', 'backfill: one text block');
select pg_temp.assert(jsonb_array_length(public.description_to_blocks(repeat('x', 6500))) = 3, 'backfill: long text split into 3000-char blocks, nothing lost');
select pg_temp.assert(public.description_to_blocks(null) = '[]' and public.description_to_blocks('') = '[]', 'backfill: empty → []');
select pg_temp.assert(pg_temp.ok(public.description_to_blocks(repeat('y', 9000))), 'backfill output passes the CHECK');

-- ── Permissions: anon and customers can't write; admin can, and it is audited ──
set local role anon;
update public.products set description_blocks = jsonb_build_array(pg_temp.txt('anon was here')) where slug = 'desc-atta';
reset role;
select pg_temp.assert((select description_blocks = '[]' from public.products where slug = 'desc-atta'), 'anon cannot update description_blocks (RLS: 0 rows)');

set local role authenticated;
select pg_temp.as_user('70000000-0000-0000-0000-0000000000c1');
update public.products set description_blocks = jsonb_build_array(pg_temp.txt('customer was here')) where slug = 'desc-atta';
do $$ begin
  perform public.admin_save_product(jsonb_build_object('id', '72000000-0000-0000-0000-000000000001', 'name', 'Desc Atta', 'slug', 'desc-atta',
    'description_blocks', jsonb_build_array(pg_temp.txt('customer via rpc'))));
  raise exception 'customer ran admin_save_product';
exception when insufficient_privilege or raise_exception then
  if sqlerrm = 'customer ran admin_save_product' then raise; end if;
  raise notice 'ok - customer cannot save via the admin RPC';
end $$;
reset role;
select pg_temp.assert((select description_blocks = '[]' from public.products where slug = 'desc-atta'), 'customer cannot update description_blocks');

set local role authenticated;
select pg_temp.as_user('70000000-0000-0000-0000-0000000000a1');
select public.admin_save_product(jsonb_build_object('id', '72000000-0000-0000-0000-000000000001', 'name', 'Desc Atta', 'slug', 'desc-atta',
  'data_verified', true, 'description', 'Intro. Made from wheat.',
  'description_blocks', jsonb_build_array(pg_temp.txt('Intro.'), pg_temp.img(), pg_temp.txt('Made from wheat.'))));
select pg_temp.assert((select jsonb_array_length(description_blocks) = 3 and description_blocks -> 1 ->> 'type' = 'image'
  and description = 'Intro. Made from wheat.' from public.products where slug = 'desc-atta'), 'admin saves blocks in order (+ plain-text description)');
select pg_temp.assert((select count(*) = 1 from public.audit_logs where entity = 'products' and entity_id = '72000000-0000-0000-0000-000000000001'
  and actor_id = '70000000-0000-0000-0000-0000000000a1' and before -> 'description_blocks' = '[]'
  and jsonb_array_length(after -> 'description_blocks') = 3), 'audit log has before/after description_blocks and the actor');

do $$ begin
  perform public.admin_save_product(jsonb_build_object('id', '72000000-0000-0000-0000-000000000001', 'name', 'Desc Atta', 'slug', 'desc-atta',
    'data_verified', true, 'description_blocks', jsonb_build_array(pg_temp.img(alt => 'no'))));
  raise exception 'bad blocks saved';
exception when raise_exception then
  if sqlerrm <> 'invalid_description_blocks' then raise; end if;
  raise notice 'ok - RPC refuses invalid blocks with a readable error';
end $$;
do $$ begin
  perform public.admin_save_product(jsonb_build_object('name', 'New With Image', 'slug', 'new-with-image',
    'description_blocks', jsonb_build_array(pg_temp.img())));
  raise exception 'new product saved with image block';
exception when raise_exception then
  if sqlerrm <> 'invalid_description_blocks' then raise; end if;
  raise notice 'ok - new product cannot reference images before it has a folder';
end $$;
select pg_temp.assert((select jsonb_array_length(description_blocks) = 3 from public.products where slug = 'desc-atta'), 'failed saves left the blocks untouched');
reset role;

-- Older callers that don't send description_blocks keep the saved blocks.
set local role authenticated;
select pg_temp.as_user('70000000-0000-0000-0000-0000000000a1');
select public.admin_save_product(jsonb_build_object('id', '72000000-0000-0000-0000-000000000001', 'name', 'Desc Atta renamed',
  'slug', 'desc-atta', 'data_verified', true));
select pg_temp.assert((select jsonb_array_length(description_blocks) = 3 and name = 'Desc Atta renamed' from public.products
  where slug = 'desc-atta'), 'save without the key leaves description_blocks unchanged');
reset role;

rollback;

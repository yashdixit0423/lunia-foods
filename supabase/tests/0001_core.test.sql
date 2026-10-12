-- Core: roles + is_admin() / is_staff(). Runs inside a transaction that is rolled back.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'staff@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'customer@test.local');

insert into public.user_roles (user_id, role) values
  ('00000000-0000-0000-0000-00000000000a', 'admin'),
  ('00000000-0000-0000-0000-00000000000b', 'staff');

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- anon
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select pg_temp.assert(public.is_admin() = false, 'anon is not admin');
select pg_temp.assert(public.is_staff() = false, 'anon is not staff');
do $$ begin
  perform 1 from public.user_roles;
  raise exception 'anon could read user_roles';
exception when insufficient_privilege then raise notice 'ok - anon cannot read user_roles';
end $$;
reset role;

-- customer
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
select pg_temp.assert(public.is_admin() = false, 'customer is not admin');
select pg_temp.assert(public.is_staff() = false, 'customer is not staff');
do $$ begin
  insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000c', 'admin');
  raise exception 'customer could grant themselves admin';
exception when insufficient_privilege then raise notice 'ok - customer cannot self-grant admin';
end $$;
reset role;

-- staff
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select pg_temp.assert(public.is_admin() = false, 'staff is not admin');
select pg_temp.assert(public.is_staff() = true, 'staff is staff');
reset role;

-- admin
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select pg_temp.assert(public.is_admin() = true, 'admin is admin');
select pg_temp.assert(public.is_staff() = true, 'admin counts as staff');
reset role;

-- updated_at trigger
update public.user_roles set role = 'admin'
  where user_id = '00000000-0000-0000-0000-00000000000b'
  returning pg_temp.assert(updated_at >= created_at, 'updated_at trigger fires');

-- RLS is on for every public table
select pg_temp.assert(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'RLS enabled on every public table'
);

rollback;

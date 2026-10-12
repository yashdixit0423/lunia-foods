-- Minimal stand-in for the parts of a Supabase database our migrations rely on,
-- so SQL/RLS tests can run against a disposable vanilla Postgres. NOT a migration.
create schema if not exists extensions;
create schema if not exists auth;

do $$ begin
  create role anon nologin;
exception when duplicate_object then null; end $$;
do $$ begin
  create role authenticated nologin;
exception when duplicate_object then null; end $$;
do $$ begin
  create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

-- Same contract as Supabase: reads the JWT "sub" claim from request settings.
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth, extensions, public to anon, authenticated, service_role;

-- Supabase grants table/function/sequence privileges on public to the API roles by
-- default and relies on RLS. Mirror that so revokes/policies are tested realistically.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

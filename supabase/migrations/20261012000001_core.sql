-- 0001 core: extensions, shared enums, updated_at trigger, roles, is_admin().
-- Every exposed table gets RLS; admin rights come only from public.user_roles,
-- checked through security-definer functions — never from client JWT claims.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ── Enums ───────────────────────────────────────────────────────────
create type public.app_role as enum ('admin', 'staff');

-- ── updated_at trigger ──────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── Roles ───────────────────────────────────────────────────────────
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, role)
);

comment on table public.user_roles is
  'Admin/staff grants. Written only by service role (scripts/grant-admin.mjs). No client access.';

create trigger user_roles_set_updated_at
  before update on public.user_roles
  for each row execute function public.set_updated_at();

alter table public.user_roles enable row level security;
-- No policies: anon and authenticated get nothing. Service role bypasses RLS.
revoke all on public.user_roles from anon, authenticated;

-- ── Role checks ─────────────────────────────────────────────────────
create or replace function public.has_role(required public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.role = required
  );
$$;

-- Admins are the only role with full write access.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('admin');
$$;

-- Staff OR admin: read access to back-office data (orders, enquiries).
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('admin') or public.has_role('staff');
$$;

revoke all on function public.has_role(public.app_role) from public;
revoke all on function public.is_admin() from public;
revoke all on function public.is_staff() from public;
grant execute on function public.has_role(public.app_role) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;

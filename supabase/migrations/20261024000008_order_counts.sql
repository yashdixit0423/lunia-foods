-- 0008 order counts: the "Orders [n]" badges.
--
--   my_order_count()      signed-in customer: their own orders (same filter as /account/orders)
--   admin_order_counts()  staff/admin: { open, total }
--   is_open(orders)       THE definition of an open order, shared by the badge and the admin
--                         Orders list's "Open" tab (PostgREST computed field: ?is_open=eq.true)
--
-- Open = payment confirmed (paid online, or COD placed → status 'confirmed') and still needs
-- action: not delivered or returned, and not refunded. Cancelled/expired orders are never
-- 'confirmed'. Shipped-but-not-delivered orders stay open.

-- No `set search_path`: a SET clause stops Postgres inlining the function, and inlining is what
-- lets `where public.is_open(o)` use the partial index below. Every reference is schema-qualified.
create or replace function public.is_open(o public.orders)
returns boolean language sql immutable as $$
  select o.status = 'confirmed'::public.order_status
     and o.fulfilment_status not in ('delivered'::public.fulfilment_status, 'returned'::public.fulfilment_status)
     and o.payment_status <> 'refunded'::public.payment_status
$$;
revoke all on function public.is_open(public.orders) from public;
grant execute on function public.is_open(public.orders) to authenticated;

-- Same predicate as is_open() (the planner matches it after inlining); ordered for the list view.
create index orders_open_idx on public.orders (created_at desc)
  where status = 'confirmed'
    and fulfilment_status not in ('delivered', 'returned')
    and payment_status <> 'refunded';

-- Customer badge. Explicit user_id filter (not just RLS): staff can read every order through RLS,
-- but their own account badge must count only their own orders, like /account/orders.
create or replace function public.my_order_count()
returns integer language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from public.orders where user_id = (select auth.uid())
$$;
revoke all on function public.my_order_count() from public, anon;
grant execute on function public.my_order_count() to authenticated;

-- Staff/admin badge. Invoker rights: RLS lets staff read all orders; require_staff() refuses
-- everyone else with insufficient_privilege.
create or replace function public.admin_order_counts()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  perform public.require_staff();
  return jsonb_build_object(
    'open', (select count(*) from public.orders o where public.is_open(o)),
    'total', (select count(*) from public.orders)
  );
end;
$$;
revoke all on function public.admin_order_counts() from public, anon;
grant execute on function public.admin_order_counts() to authenticated;

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { OPEN_NOUN, useOrderCounts } from '../orderCounts';
import { badgedLinkLabel } from '@/lib/count-badge';
import { dateTime, money } from '../format';
import { sb } from '../supabase';
import {
  Badge,
  Button,
  CountBadge,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  SelectInput,
  TextInput,
  TableScroll,
} from '../ui';

const PAGE = 25;

export default function Orders() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const status = params.get('status') ?? '';
  const payment = params.get('payment') ?? '';
  const fulfilment = params.get('fulfilment') ?? '';
  const view = params.get('view') === 'open' ? 'open' : 'all';
  const counts = useOrderCounts();
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page');
    setParams(next);
  };

  const q = useQuery({
    queryKey: ['orders', params.toString()],
    queryFn: async () => {
      let query = sb()
        .from('orders')
        .select(
          'id, reference, email, phone, status, payment_status, fulfilment_status, payment_method, total_paise, created_at',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .range((page - 1) * PAGE, page * PAGE - 1);
      const term = (params.get('q') ?? '').replace(/[^A-Za-z0-9@.+_-]/g, '').slice(0, 60);
      if (term)
        query = query.or(`reference.ilike.*${term}*,email.ilike.*${term}*,phone.ilike.*${term}*`);
      // Open tab: the database's own definition (public.is_open, a computed field) — the exact
      // filter admin_order_counts() uses for the badge.
      if (view === 'open') query = query.eq('is_open' as never, true as never);
      if (status) query = query.eq('status', status as never);
      if (payment === 'cod_unpaid')
        query = query
          .eq('payment_method', 'cod')
          .eq('status', 'confirmed')
          .eq('payment_status', 'unpaid');
      else if (payment) query = query.eq('payment_status', payment as never);
      if (fulfilment === 'open')
        query = query
          .eq('status', 'confirmed')
          .in('fulfilment_status', ['unfulfilled', 'processing', 'packed']);
      else if (fulfilment) query = query.eq('fulfilment_status', fulfilment as never);
      const { data, error, count } = await query;
      if (error) throw error;
      return { rows: data, count: count ?? 0 };
    },
  });

  const pages = Math.max(1, Math.ceil((q.data?.count ?? 0) / PAGE));

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle={
          counts.data && (
            <span className="tabular" data-testid="orders-totals">
              {counts.data.total.toLocaleString('en-IN')} total ·{' '}
              {counts.data.open.toLocaleString('en-IN')} open
            </span>
          )
        }
      />
      <nav className="ad-tabs" aria-label="Order views">
        <Link
          to="/orders?view=open"
          aria-label={badgedLinkLabel('Open', counts.data?.open, OPEN_NOUN)}
          aria-current={view === 'open' ? 'page' : undefined}
          className={view === 'open' ? 'is-active' : undefined}
        >
          Open
          <CountBadge count={counts.data?.open} />
        </Link>
        <Link
          to="/orders"
          aria-current={view === 'all' ? 'page' : undefined}
          className={view === 'all' ? 'is-active' : undefined}
        >
          All orders
        </Link>
      </nav>
      <p className="ad-muted ad-small">
        Open = payment confirmed (paid, or cash on delivery placed) and not yet delivered, returned,
        cancelled or refunded.
      </p>
      <form
        className="ad-filters"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          set('q', search.trim());
        }}
      >
        <TextInput
          label="Search"
          type="search"
          placeholder="Reference, email or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <SelectInput
          label="Order status"
          value={status}
          onChange={(e) => set('status', e.target.value)}
        >
          <option value="">Any</option>
          <option value="pending_payment">Awaiting payment</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </SelectInput>
        <SelectInput
          label="Payment"
          value={payment}
          onChange={(e) => set('payment', e.target.value)}
        >
          <option value="">Any</option>
          <option value="unpaid">Unpaid</option>
          <option value="authorized">Confirming</option>
          <option value="paid">Paid</option>
          <option value="cod_unpaid">COD to collect</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
          <option value="partially_refunded">Partly refunded</option>
        </SelectInput>
        <SelectInput
          label="Fulfilment"
          value={fulfilment}
          onChange={(e) => set('fulfilment', e.target.value)}
        >
          <option value="">Any</option>
          <option value="open">Not shipped yet</option>
          <option value="processing">Processing</option>
          <option value="packed">Packed</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="returned">Returned</option>
        </SelectInput>
        <Button type="submit">Search</Button>
      </form>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : q.data.rows.length === 0 ? (
        <Empty title="No orders match these filters" />
      ) : (
        <>
          <p className="ad-muted ad-small" role="status">
            {q.data.count} order{q.data.count === 1 ? '' : 's'}
          </p>
          <TableScroll label="Orders">
            <table className="ad-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {q.data.rows.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link to={`/orders/${o.id}`}>{o.reference}</Link>
                      <div className="ad-muted ad-small">{dateTime(o.created_at)}</div>
                    </td>
                    <td>
                      {o.email}
                      <div className="ad-muted ad-small">{o.phone}</div>
                    </td>
                    <td>
                      <Badge value={o.status} /> <Badge value={o.payment_status} />{' '}
                      <Badge value={o.fulfilment_status} />
                      {o.payment_method === 'cod' && <Badge value="info" label="COD" />}
                    </td>
                    <td className="num tabular">{money(o.total_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <nav className="ad-row ad-pager" aria-label="Pagination">
            <Button
              type="button"
              disabled={page <= 1}
              onClick={() => setParams((p) => (p.set('page', String(page - 1)), p))}
            >
              Previous
            </Button>
            <span className="ad-muted">
              Page {page} of {pages}
            </span>
            <Button
              type="button"
              disabled={page >= pages}
              onClick={() => setParams((p) => (p.set('page', String(page + 1)), p))}
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </>
  );
}

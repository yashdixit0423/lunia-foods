import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { DateRange, rangeFor, type PresetKey } from '../components/DateRange';
import { compactMoney, dateTime, money } from '../format';
import { sb } from '../supabase';
import {
  Badge,
  Card,
  CountBadge,
  Empty,
  ErrorState,
  Loading,
  PageHeader,
  TableScroll,
} from '../ui';
import { OPEN_NOUN, useOrderCounts } from '../orderCounts';
import { badgedLinkLabel } from '@/lib/count-badge';

interface Dash {
  orders: number;
  paid_orders: number;
  gross_sales_paise: number;
  paid_sales_paise: number;
  pending_payments: number;
  pending_payments_paise: number;
  cod_unpaid: number;
  to_fulfil: number;
  products: number;
  draft_products: number;
  low_stock: number;
  open_enquiries: number;
  pending_reviews: number;
  recent_orders: {
    id: string;
    reference: string;
    email: string;
    status: string;
    payment_status: string;
    fulfilment_status: string;
    total_paise: number;
    created_at: string;
  }[];
  low_stock_items: {
    product_name: string;
    label: string;
    sku: string;
    available: number;
    low_stock_threshold: number;
  }[];
}

function Tile({
  label,
  value,
  definition,
  to,
}: {
  label: string;
  value: string;
  definition: string;
  to?: string;
}) {
  const body = (
    <>
      <p className="ad-tile-label">{label}</p>
      <p className="ad-tile-value tabular">{value}</p>
      <p className="ad-tile-def">{definition}</p>
    </>
  );
  return to ? (
    <Link to={to} className="ad-tile ad-tile-link">
      {body}
    </Link>
  ) : (
    <div className="ad-tile">{body}</div>
  );
}

export default function Dashboard() {
  const [preset, setPreset] = useState<PresetKey>('30d');
  const range = rangeFor(preset);
  const counts = useOrderCounts();
  const q = useQuery({
    queryKey: ['dashboard', preset],
    queryFn: async () => {
      const { data, error } = await sb().rpc('admin_dashboard', {
        p_from: range.from,
        p_to: range.to,
      });
      if (error) throw error;
      return data as unknown as Dash;
    },
  });

  return (
    <>
      <PageHeader title="Dashboard" actions={<DateRange value={preset} onChange={setPreset} />} />
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          <div className="ad-tiles">
            <Tile
              label="Orders"
              value={q.data.orders.toLocaleString('en-IN')}
              definition="All orders placed in the period, any status."
            />
            <Tile
              label="Paid sales"
              value={compactMoney(q.data.paid_sales_paise)}
              definition="Totals (incl. delivery) of orders whose payment is confirmed."
            />
            <Tile
              label="Gross sales"
              value={compactMoney(q.data.gross_sales_paise)}
              definition="Item totals before discounts, paid orders only."
            />
            <Tile
              label="Awaiting payment"
              value={`${q.data.pending_payments}`}
              definition={`${money(q.data.pending_payments_paise)} in unpaid online orders (now).`}
              to="/orders?status=pending_payment"
            />
            {counts.data && (
              <Tile
                label="Open orders"
                value={counts.data.open.toLocaleString('en-IN')}
                definition="Paid or COD placed, not yet delivered, cancelled or refunded (now)."
                to="/orders?view=open"
              />
            )}
            <Tile
              label="COD to collect"
              value={`${q.data.cod_unpaid}`}
              definition="Confirmed cash-on-delivery orders not yet marked paid."
              to="/orders?payment=cod_unpaid"
            />
            <Tile
              label="Products live"
              value={`${q.data.products}`}
              definition={`${q.data.draft_products} draft (not visible to customers).`}
              to="/products"
            />
            <Tile
              label="Low stock"
              value={`${q.data.low_stock}`}
              definition="Active pack sizes at or below their low-stock level."
              to="/products"
            />
            <Tile
              label="New enquiries"
              value={`${q.data.open_enquiries}`}
              definition="Messages waiting for a reply."
              to="/enquiries"
            />
            <Tile
              label="Reviews to moderate"
              value={`${q.data.pending_reviews}`}
              definition="Only approved reviews appear on the site."
              to="/reviews"
            />
          </div>
          <div className="ad-grid-2">
            <Card
              title="Recent orders"
              actions={
                <Link
                  to="/orders?view=open"
                  className="ad-inline-badge-link"
                  aria-label={badgedLinkLabel('Orders', counts.data?.open, OPEN_NOUN)}
                >
                  Orders
                  <CountBadge count={counts.data?.open} />
                </Link>
              }
            >
              {q.data.recent_orders.length === 0 ? (
                <Empty title="No orders yet" />
              ) : (
                <TableScroll label="Recent orders">
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th scope="col">Order</th>
                        <th scope="col">Status</th>
                        <th scope="col" className="num">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.recent_orders.map((o) => (
                        <tr key={o.id}>
                          <td>
                            <Link to={`/orders/${o.id}`}>{o.reference}</Link>
                            <div className="ad-muted ad-small">{dateTime(o.created_at)}</div>
                          </td>
                          <td>
                            <Badge value={o.payment_status} /> <Badge value={o.fulfilment_status} />
                          </td>
                          <td className="num tabular">{money(o.total_paise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              )}
            </Card>
            <Card title="Low stock">
              {q.data.low_stock_items.length === 0 ? (
                <Empty title="Nothing is running low" />
              ) : (
                <TableScroll label="Low stock">
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th scope="col">Pack</th>
                        <th scope="col" className="num">
                          Available
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.low_stock_items.map((i) => (
                        <tr key={i.sku}>
                          <td>
                            {i.product_name} · {i.label}
                            <div className="ad-muted ad-small">{i.sku}</div>
                          </td>
                          <td className="num tabular">
                            {i.available}{' '}
                            <span className="ad-muted ad-small">
                              / alert at {i.low_stock_threshold}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}

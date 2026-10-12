import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ColumnChart } from '../components/ColumnChart';
import { DateRange, rangeFor, type PresetKey } from '../components/DateRange';
import { compactMoney, dateOnly, downloadCsv, money } from '../format';
import { sb } from '../supabase';
import { Button, Card, Empty, ErrorState, Loading, PageHeader, TableScroll } from '../ui';

interface Report {
  summary: {
    orders: number;
    paid_orders: number;
    gross_sales_paise: number;
    discounts_paise: number;
    refunds_paise: number;
    net_revenue_paise: number;
    shipping_paise: number;
    tax_paise: number;
    average_order_paise: number;
  };
  by_day: { day: string; orders: number; net_paise: number }[];
  by_status: { status: string; payment_status: string; orders: number }[];
  by_sku: {
    sku: string;
    product_name: string;
    variant_label: string;
    units: number;
    gross_paise: number;
    net_paise: number;
  }[];
  coupons: { code: string; uses: number; discount_paise: number }[];
}

const DEFINITIONS = [
  ['Gross sales', 'Item totals before discounts, on paid orders.'],
  ['Discounts', 'Coupon discounts on those paid orders.'],
  ['Refunds', 'Refunds recorded against those orders.'],
  ['Net revenue', 'Gross sales − discounts − refunds. Delivery and GST are shown separately.'],
] as const;

export default function Reports() {
  const [preset, setPreset] = useState<PresetKey>('30d');
  const range = rangeFor(preset);
  const q = useQuery({
    queryKey: ['report', preset],
    queryFn: async () => {
      const { data, error } = await sb().rpc('admin_report', {
        p_from: range.from,
        p_to: range.to,
      });
      if (error) throw error;
      return data as unknown as Report;
    },
  });

  const file = (name: string) =>
    `lunia-${name}-${range.from.slice(0, 10)}-to-${range.to.slice(0, 10)}.csv`;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Figures come from paid orders unless stated."
        actions={<DateRange value={preset} onChange={setPreset} />}
      />
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          <section className="ad-hero" aria-label="Net revenue">
            <p className="ad-tile-label">Net revenue</p>
            <p className="ad-hero-value tabular">{money(q.data.summary.net_revenue_paise)}</p>
            <p className="ad-muted">
              from {q.data.summary.paid_orders} paid of {q.data.summary.orders} orders · average
              paid order {money(q.data.summary.average_order_paise)}
            </p>
          </section>
          <div className="ad-tiles">
            {(
              [
                ['Gross sales', q.data.summary.gross_sales_paise],
                ['Discounts', q.data.summary.discounts_paise],
                ['Refunds', q.data.summary.refunds_paise],
                ['Delivery charged', q.data.summary.shipping_paise],
                ['GST included', q.data.summary.tax_paise],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="ad-tile">
                <p className="ad-tile-label">{label}</p>
                <p className="ad-tile-value tabular">{compactMoney(v)}</p>
              </div>
            ))}
          </div>
          <details className="ad-defs">
            <summary>How these figures are calculated</summary>
            <dl>
              {DEFINITIONS.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </details>

          <Card
            title="By day"
            actions={
              <Button
                type="button"
                onClick={() =>
                  downloadCsv(
                    file('daily'),
                    q.data.by_day.map((d) => ({
                      day: d.day,
                      paid_orders: d.orders,
                      net_revenue_rupees: (d.net_paise / 100).toFixed(2),
                    })),
                  )
                }
              >
                Export CSV
              </Button>
            }
          >
            <ColumnChart
              title="Net revenue per day"
              points={q.data.by_day.map((d) => ({
                label: dateOnly(d.day),
                full: dateOnly(d.day),
                value: d.net_paise,
              }))}
              format={money}
              tickFormat={compactMoney}
            />
            <ColumnChart
              title="Paid orders per day"
              points={q.data.by_day.map((d) => ({
                label: dateOnly(d.day),
                full: dateOnly(d.day),
                value: d.orders,
              }))}
              format={(v) => `${v} order${v === 1 ? '' : 's'}`}
              tickFormat={(v) => String(v)}
            />
          </Card>

          <div className="ad-grid-2">
            <Card
              title="Sales by product / SKU"
              actions={
                <Button
                  type="button"
                  disabled={!q.data.by_sku.length}
                  onClick={() =>
                    downloadCsv(
                      file('sku-sales'),
                      q.data.by_sku.map((s) => ({
                        ...s,
                        gross_rupees: (s.gross_paise / 100).toFixed(2),
                        net_rupees: (s.net_paise / 100).toFixed(2),
                      })),
                    )
                  }
                >
                  Export CSV
                </Button>
              }
            >
              {q.data.by_sku.length === 0 ? (
                <Empty title="No paid sales in this period" />
              ) : (
                <TableScroll label="Sales by product">
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th scope="col">Product</th>
                        <th scope="col" className="num">
                          Units
                        </th>
                        <th scope="col" className="num">
                          Net
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.by_sku.map((s) => (
                        <tr key={s.sku}>
                          <td>
                            {s.product_name} · {s.variant_label}
                            <div className="ad-muted ad-small">{s.sku}</div>
                          </td>
                          <td className="num tabular">{s.units}</td>
                          <td className="num tabular">{money(s.net_paise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              )}
            </Card>
            <Card title="Orders by status">
              {q.data.by_status.length === 0 ? (
                <Empty title="No orders in this period" />
              ) : (
                <TableScroll label="Orders by status">
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th scope="col">Order status</th>
                        <th scope="col">Payment</th>
                        <th scope="col" className="num">
                          Orders
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.by_status.map((s) => (
                        <tr key={`${s.status}-${s.payment_status}`}>
                          <td>{s.status.replace(/_/g, ' ')}</td>
                          <td>{s.payment_status.replace(/_/g, ' ')}</td>
                          <td className="num tabular">{s.orders}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              )}
            </Card>
            <Card title="Coupon usage">
              {q.data.coupons.length === 0 ? (
                <Empty title="No coupons used on paid orders" />
              ) : (
                <TableScroll label="Coupon usage">
                  <table className="ad-table">
                    <thead>
                      <tr>
                        <th scope="col">Code</th>
                        <th scope="col" className="num">
                          Uses
                        </th>
                        <th scope="col" className="num">
                          Discount given
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.coupons.map((c) => (
                        <tr key={c.code}>
                          <td>{c.code}</td>
                          <td className="num tabular">{c.uses}</td>
                          <td className="num tabular">{money(c.discount_paise)}</td>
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

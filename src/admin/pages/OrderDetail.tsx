import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { stateName } from '@/lib/india';
import { useAuth } from '../auth';
import { dateTime, money, toPaise } from '../format';
import { errorMessage, sb } from '../supabase';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Loading,
  PageHeader,
  TextArea,
  TextInput,
  useConfirm,
  useToast,
  TableScroll,
} from '../ui';

const NEXT: Record<
  string,
  { to: 'processing' | 'packed' | 'shipped' | 'delivered' | 'returned'; label: string }[]
> = {
  unfulfilled: [{ to: 'processing', label: 'Start processing' }],
  processing: [{ to: 'packed', label: 'Mark packed' }],
  packed: [{ to: 'shipped', label: 'Mark shipped' }],
  shipped: [
    { to: 'delivered', label: 'Mark delivered' },
    { to: 'returned', label: 'Record return' },
  ],
  delivered: [{ to: 'returned', label: 'Record return' }],
};

type RpcResult = { ok: boolean; error?: string; message?: string };

export default function OrderDetail() {
  const { id = '' } = useParams();
  const { role } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [tracking, setTracking] = useState('');
  const [note, setNote] = useState('');
  const [refund, setRefund] = useState('');

  const q = useQuery({
    queryKey: ['order', id],
    queryFn: async () => {
      const { data, error } = await sb()
        .from('orders')
        .select('*, items:order_items(*), events:order_events(*), payments(*)')
        .eq('id', id)
        .single();
      if (error) throw error;
      return {
        ...data,
        events: [...data.events].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      };
    },
  });

  const run = useMutation({
    mutationFn: async (fn: () => PromiseLike<{ data: unknown; error: unknown }>) => {
      const { data, error } = await fn();
      if (error) throw error;
      const r = data as RpcResult;
      if (!r.ok) throw new Error(r.message ?? r.error ?? 'Not allowed.');
      return r;
    },
    onSuccess: () => {
      toast('success', 'Order updated.');
      void qc.invalidateQueries({ queryKey: ['order', id] });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (e) => toast('error', errorMessage(e)),
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  const o = q.data;
  const addr = o.shipping_address as {
    full_name: string;
    phone: string;
    line1: string;
    line2?: string | null;
    city: string;
    state_code: string;
    pincode: string;
  };
  const canFulfil = o.status === 'confirmed';
  const canCancel =
    !['cancelled', 'expired'].includes(o.status) &&
    !['shipped', 'delivered', 'returned'].includes(o.fulfilment_status);
  const canMarkPaid =
    role === 'admin' &&
    o.payment_method === 'cod' &&
    o.status === 'confirmed' &&
    o.payment_status === 'unpaid';
  const canRefund = role === 'admin' && ['paid', 'partially_refunded'].includes(o.payment_status);
  const tb = o.tax_breakdown as {
    type: string;
    cgst_paise?: number;
    sgst_paise?: number;
    igst_paise?: number;
    gst_paise?: number;
  };

  return (
    <>
      <PageHeader
        title={`Order ${o.reference}`}
        subtitle={
          <>
            <Link to="/orders">← All orders</Link> · placed {dateTime(o.created_at)}
          </>
        }
        actions={
          <>
            <Badge value={o.status} /> <Badge value={o.payment_status} />{' '}
            <Badge value={o.fulfilment_status} />
          </>
        }
      />
      <div className="ad-grid-2">
        <Card title="Items">
          <TableScroll label="Order items">
            <table className="ad-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" className="num">
                    Qty
                  </th>
                  <th scope="col" className="num">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      {i.product_name} · {i.variant_label}
                      <div className="ad-muted ad-small">
                        {i.sku} · {money(i.unit_price_paise)} each · GST {i.gst_rate_bp / 100}%
                        {i.hsn_code && ` · HSN ${i.hsn_code}`}
                      </div>
                    </td>
                    <td className="num tabular">{i.qty}</td>
                    <td className="num tabular">{money(i.line_total_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <dl className="ad-totals">
            <div>
              <dt>Subtotal</dt>
              <dd>{money(o.subtotal_paise)}</dd>
            </div>
            {o.discount_paise > 0 && (
              <div>
                <dt>Discount {o.coupon_code && `(${o.coupon_code})`}</dt>
                <dd>−{money(o.discount_paise)}</dd>
              </div>
            )}
            <div>
              <dt>Delivery</dt>
              <dd>{money(o.shipping_paise)}</dd>
            </div>
            <div>
              <dt>GST included</dt>
              <dd>
                {tb.type === 'intra'
                  ? `CGST ${money(tb.cgst_paise)} + SGST ${money(tb.sgst_paise)}`
                  : tb.type === 'inter'
                    ? `IGST ${money(tb.igst_paise)}`
                    : money(o.tax_paise)}
              </dd>
            </div>
            <div className="ad-total">
              <dt>Total</dt>
              <dd>{money(o.total_paise)}</dd>
            </div>
          </dl>
        </Card>

        <Card title="Customer & delivery">
          <p>{o.email}</p>
          <p>{o.phone}</p>
          <address className="ad-address">
            {addr.full_name}
            <br />
            {addr.line1}
            {addr.line2 && (
              <>
                <br />
                {addr.line2}
              </>
            )}
            <br />
            {addr.city}, {stateName(addr.state_code)} {addr.pincode}
            <br />
            {addr.phone}
          </address>
          {o.notes && <p className="ad-muted">Customer note: {o.notes}</p>}
          <p className="ad-muted ad-small">
            Payment: {o.payment_method === 'cod' ? 'Cash on delivery' : 'Online (Razorpay)'}
            {o.payments.map((p) => p.razorpay_payment_id && ` · ${p.razorpay_payment_id}`)}
            {o.tracking_ref && ` · Tracking ${o.tracking_ref}`}
          </p>
        </Card>

        <Card title="Fulfilment">
          {!canFulfil ? (
            <p className="ad-muted">
              {o.status === 'pending_payment'
                ? 'Waiting for payment. Online orders become confirmed only when Razorpay confirms payment.'
                : 'This order is closed.'}
            </p>
          ) : (NEXT[o.fulfilment_status] ?? []).length === 0 ? (
            <p className="ad-muted">No further steps.</p>
          ) : (
            <>
              {o.fulfilment_status === 'packed' && (
                <TextInput
                  label="Tracking reference (optional)"
                  value={tracking}
                  onChange={(e) => setTracking(e.target.value)}
                />
              )}
              <div className="ad-row">
                {(NEXT[o.fulfilment_status] ?? []).map((n) => (
                  <Button
                    key={n.to}
                    type="button"
                    variant={n.to === 'returned' ? 'ghost' : 'primary'}
                    busy={run.isPending}
                    onClick={() =>
                      run.mutate(() =>
                        sb().rpc('admin_update_fulfilment', {
                          p_order: o.id,
                          p_to: n.to,
                          ...(tracking.trim() ? { p_tracking: tracking.trim() } : {}),
                        }),
                      )
                    }
                  >
                    {n.label}
                  </Button>
                ))}
              </div>
            </>
          )}
        </Card>

        <Card title="Payment & cancellation">
          <div className="ad-stack">
            {canMarkPaid && (
              <Button
                type="button"
                variant="primary"
                onClick={async () => {
                  const { ok, reason } = await confirm({
                    title: 'Mark this COD order as paid?',
                    body: 'Only after cash has actually been received. This is recorded in the audit log.',
                    confirmLabel: 'Mark paid',
                    reason: { label: 'How was the payment received?', minLength: 5 },
                  });
                  if (ok)
                    run.mutate(() =>
                      sb().rpc('admin_mark_paid_offline', { p_order: o.id, p_reason: reason }),
                    );
                }}
              >
                Mark cash received
              </Button>
            )}
            {o.payment_method === 'razorpay' && o.payment_status !== 'paid' && (
              <p className="ad-muted ad-small">
                Online orders are marked paid only by Razorpay’s verified confirmation — never
                manually.
              </p>
            )}
            {canRefund && (
              <div className="ad-row ad-end-align">
                <TextInput
                  label="Refund amount (₹)"
                  inputMode="decimal"
                  value={refund}
                  onChange={(e) => setRefund(e.target.value)}
                  hint="Make the refund in the Razorpay dashboard first, then record it here."
                />
                <Button
                  type="button"
                  onClick={async () => {
                    let paise: number | null;
                    try {
                      paise = toPaise(refund);
                    } catch (e) {
                      return toast('error', (e as Error).message);
                    }
                    if (!paise) return toast('error', 'Enter the refunded amount.');
                    const { ok, reason } = await confirm({
                      title: `Record a refund of ₹${refund}?`,
                      confirmLabel: 'Record refund',
                      reason: { label: 'Reason / Razorpay refund id', minLength: 3 },
                    });
                    if (ok)
                      run.mutate(() =>
                        sb().rpc('admin_record_refund', {
                          p_order: o.id,
                          p_amount_paise: paise,
                          p_note: reason,
                        }),
                      );
                  }}
                >
                  Record refund
                </Button>
              </div>
            )}
            {canCancel && (
              <Button
                type="button"
                variant="danger"
                onClick={async () => {
                  const { ok, reason } = await confirm({
                    title: 'Cancel this order?',
                    body: 'Reserved or deducted stock is returned. If the customer already paid, refund them in Razorpay and record it here.',
                    confirmLabel: 'Cancel order',
                    danger: true,
                    reason: { label: 'Reason for cancelling', minLength: 3 },
                  });
                  if (ok)
                    run.mutate(() =>
                      sb().rpc('admin_cancel_order', { p_order: o.id, p_reason: reason }),
                    );
                }}
              >
                Cancel order
              </Button>
            )}
          </div>
        </Card>
      </div>

      <Card title="Timeline">
        <ol className="ad-timeline">
          {o.events.map((e) => (
            <li key={e.id}>
              <strong>{e.type.replace(/_/g, ' ')}</strong>{' '}
              <span className="ad-muted ad-small">
                · {dateTime(e.created_at)} · {e.actor.startsWith('admin:') ? 'staff' : e.actor}
              </span>
              {e.note && <p>{e.note}</p>}
            </li>
          ))}
        </ol>
        <form
          className="ad-row ad-end-align"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!note.trim()) return;
            run.mutate(() =>
              sb().rpc('admin_update_order_notes', { p_order: o.id, p_note: note.trim() }),
            );
            setNote('');
          }}
        >
          <TextArea
            label="Add an internal note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit">Add note</Button>
        </form>
      </Card>
    </>
  );
}

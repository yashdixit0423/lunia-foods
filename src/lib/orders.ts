import { stateName } from '@/lib/india';

export interface OrderView {
  reference: string;
  status: 'pending_payment' | 'confirmed' | 'cancelled' | 'expired';
  payment_status: 'unpaid' | 'authorized' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
  fulfilment_status: 'unfulfilled' | 'processing' | 'packed' | 'shipped' | 'delivered' | 'returned';
  payment_method: 'razorpay' | 'cod';
  created_at: string;
  tracking_ref: string | null;
  subtotal_paise: number;
  discount_paise: number;
  shipping_paise: number;
  tax_paise: number;
  tax_breakdown: {
    type: string;
    gst_paise?: number;
    cgst_paise?: number;
    sgst_paise?: number;
    igst_paise?: number;
  };
  total_paise: number;
  coupon_code: string | null;
  email?: string | null;
  shipping_address?: {
    full_name: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state_code: string;
    pincode: string;
  } | null;
  items: {
    product_name: string;
    variant_label: string;
    sku: string;
    qty: number;
    unit_price_paise: number;
    line_total_paise: number;
  }[];
  events: { type: string; to_status: string | null; created_at: string }[];
}

export interface OrderHeadline {
  tone: 'success' | 'pending' | 'error';
  title: string;
  body: string;
  /** Auto-refresh while waiting for the webhook. */
  poll: boolean;
}

/** Customer-facing status. "Paid" is only ever shown once payment_status is 'paid'. */
export function orderHeadline(o: OrderView): OrderHeadline {
  if (o.status === 'expired')
    return {
      tone: 'error',
      title: 'This order expired',
      body: 'Payment was not completed in time, so the order was cancelled and nothing was charged by us.',
      poll: false,
    };
  if (o.status === 'cancelled' || o.payment_status === 'failed')
    return {
      tone: 'error',
      title: 'Payment failed',
      body: 'Your payment did not go through and this order was cancelled. You can place the order again from your bag.',
      poll: false,
    };
  if (o.payment_method === 'cod')
    return {
      tone: 'success',
      title: 'Thank you — your order is placed',
      body: 'Please keep the order total ready to pay in cash on delivery.',
      poll: false,
    };
  if (o.payment_status === 'paid')
    return {
      tone: 'success',
      title: 'Payment confirmed — thank you!',
      body: 'We’ve received your payment and your order is confirmed.',
      poll: false,
    };
  if (o.payment_status === 'authorized')
    return {
      tone: 'pending',
      title: 'Payment received — confirming',
      body: 'We’re waiting for final confirmation from the payment provider. This page updates automatically.',
      poll: true,
    };
  return {
    tone: 'pending',
    title: 'Awaiting payment',
    body: 'We haven’t received a payment for this order yet.',
    poll: false,
  };
}

const FULFILMENT_LABEL: Record<OrderView['fulfilment_status'], string> = {
  unfulfilled: 'Not yet dispatched',
  processing: 'Processing',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  returned: 'Returned',
};
export const fulfilmentLabel = (s: OrderView['fulfilment_status']) => FULFILMENT_LABEL[s];

const EVENT_LABEL: Record<string, string> = {
  created: 'Order placed',
  payment_authorized: 'Payment submitted',
  paid: 'Payment confirmed',
  payment_failed: 'Payment failed',
  cancelled: 'Order cancelled',
  expired: 'Order expired',
  processing: 'Processing',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
};
export const eventLabel = (t: string) => EVENT_LABEL[t] ?? t;

export function formatAddress(a: NonNullable<OrderView['shipping_address']>): string[] {
  return [
    a.full_name,
    a.line1,
    a.line2,
    `${a.city}, ${stateName(a.state_code)} ${a.pincode}`,
    a.phone,
  ].filter((x): x is string => Boolean(x));
}

/** Short status for messages (WhatsApp order enquiry): never claims "paid" unless it is. */
export function orderStatusText(
  o: Pick<OrderView, 'status' | 'payment_status' | 'payment_method' | 'fulfilment_status'>,
): string {
  if (o.status === 'expired') return 'expired';
  if (o.status === 'cancelled' || o.payment_status === 'failed') return 'cancelled';
  if (o.fulfilment_status !== 'unfulfilled')
    return fulfilmentLabel(o.fulfilment_status).toLowerCase();
  if (o.payment_method === 'cod') return 'placed (cash on delivery)';
  if (o.payment_status === 'paid') return 'paid';
  if (o.payment_status === 'authorized') return 'payment confirming';
  return 'awaiting payment';
}

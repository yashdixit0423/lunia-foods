import { describe, expect, it } from 'vitest';
import { orderHeadline, type OrderView } from '@/lib/orders';

const base = {
  payment_method: 'razorpay',
  status: 'pending_payment',
  payment_status: 'unpaid',
} as OrderView;

describe('orderHeadline — never shows "paid" unless the webhook confirmed it', () => {
  it('authorized (checkout said success) is still "confirming" and polls', () => {
    const h = orderHeadline({ ...base, payment_status: 'authorized' });
    expect(h.title).toMatch(/confirming/i);
    expect(h.poll).toBe(true);
  });
  it('only payment_status=paid reads as confirmed', () => {
    expect(orderHeadline({ ...base, payment_status: 'paid', status: 'confirmed' }).title).toMatch(
      /Payment confirmed/,
    );
    for (const ps of ['unpaid', 'authorized', 'failed'] as const) {
      expect(orderHeadline({ ...base, payment_status: ps }).title).not.toMatch(/Payment confirmed/);
    }
  });
  it('failed / expired / COD states', () => {
    expect(orderHeadline({ ...base, payment_status: 'failed', status: 'cancelled' }).tone).toBe(
      'error',
    );
    expect(orderHeadline({ ...base, status: 'expired' }).title).toMatch(/expired/);
    expect(orderHeadline({ ...base, payment_method: 'cod', status: 'confirmed' }).title).toMatch(
      /order is placed/,
    );
  });
});

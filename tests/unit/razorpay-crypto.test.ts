import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  deriveOrderToken,
  sha256Hex,
  timingSafeEqualHex,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../../supabase/functions/_shared/crypto';

const KEY_SECRET = 'test_key_secret_not_real';
const WEBHOOK_SECRET = 'test_webhook_secret_not_real';
const nodeHmac = (secret: string, msg: string) =>
  createHmac('sha256', secret).update(msg).digest('hex');

describe('Razorpay payment signature', () => {
  const orderId = 'order_ABC123';
  const paymentId = 'pay_XYZ789';
  const good = nodeHmac(KEY_SECRET, `${orderId}|${paymentId}`);

  it('accepts the correct signature (matches Node crypto reference)', async () => {
    expect(await verifyPaymentSignature({ orderId, paymentId, signature: good }, KEY_SECRET)).toBe(
      true,
    );
  });
  it('rejects tampered ids, wrong secret, and empty values', async () => {
    expect(
      await verifyPaymentSignature(
        { orderId, paymentId: 'pay_OTHER', signature: good },
        KEY_SECRET,
      ),
    ).toBe(false);
    expect(await verifyPaymentSignature({ orderId, paymentId, signature: good }, 'wrong')).toBe(
      false,
    );
    expect(await verifyPaymentSignature({ orderId, paymentId, signature: '' }, KEY_SECRET)).toBe(
      false,
    );
    expect(await verifyPaymentSignature({ orderId, paymentId, signature: good }, '')).toBe(false);
  });
});

describe('Razorpay webhook signature', () => {
  const body = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { amount: 29000 } } },
  });
  const sig = nodeHmac(WEBHOOK_SECRET, body);

  it('verifies against the exact raw body', async () => {
    expect(await verifyWebhookSignature(body, sig, WEBHOOK_SECRET)).toBe(true);
  });
  it('rejects a body changed by even one character (e.g. amount)', async () => {
    expect(await verifyWebhookSignature(body.replace('29000', '29001'), sig, WEBHOOK_SECRET)).toBe(
      false,
    );
  });
  it('rejects a missing signature or secret', async () => {
    expect(await verifyWebhookSignature(body, null, WEBHOOK_SECRET)).toBe(false);
    expect(await verifyWebhookSignature(body, sig, '')).toBe(false);
  });
});

describe('order tokens', () => {
  it('are deterministic per idempotency key and unguessable without the secret', async () => {
    const a = await deriveOrderToken('server-secret', 'idem-key-123456789');
    expect(await deriveOrderToken('server-secret', 'idem-key-123456789')).toBe(a);
    expect(await deriveOrderToken('other-secret', 'idem-key-123456789')).not.toBe(a);
    expect(await deriveOrderToken('server-secret', 'idem-key-987654321')).not.toBe(a);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('sha256Hex matches Node', async () => {
    const { createHash } = await import('node:crypto');
    expect(await sha256Hex('hello')).toBe(createHash('sha256').update('hello').digest('hex'));
  });
  it('timingSafeEqualHex', () => {
    expect(timingSafeEqualHex('abcd', 'abcd')).toBe(true);
    expect(timingSafeEqualHex('abcd', 'abce')).toBe(false);
    expect(timingSafeEqualHex('abcd', 'abc')).toBe(false);
  });
});

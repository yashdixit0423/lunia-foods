import { z } from 'npm:zod@4.6.5';
import { verifyPaymentSignature } from '../_shared/crypto.ts';
import type { Deps } from '../_shared/deps.ts';
import { errorResponse, json } from '../_shared/http.ts';

const schema = z.object({
  reference: z.string().regex(/^LF-\d{4}-[A-Z0-9]{6}$/),
  accessToken: z.string().min(32).max(100),
  razorpayOrderId: z.string().min(5).max(64),
  razorpayPaymentId: z.string().min(5).max(64),
  razorpaySignature: z.string().regex(/^[0-9a-fA-F]{64}$/),
});

/**
 * Called after Razorpay Checkout reports success. Verifies the handler signature and
 * records the payment as authorised-but-unconfirmed. It NEVER marks an order paid —
 * only the verified webhook (payment.captured / order.paid) does that.
 */
export function createHandler({ db, env }: Deps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
    if (!env.razorpayKeySecret)
      return errorResponse(503, 'payments_not_configured', 'Online payment is not configured.');
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return errorResponse(422, 'invalid_request', 'Invalid payment confirmation.');
    const p = parsed.data;

    // Caller must hold the order's access token.
    const { data: order } = await db.rpc('get_order_by_token', {
      p_reference: p.reference,
      p_token: p.accessToken,
    });
    if (!order) return errorResponse(404, 'not_found', 'Order not found.');

    const valid = await verifyPaymentSignature(
      {
        orderId: p.razorpayOrderId,
        paymentId: p.razorpayPaymentId,
        signature: p.razorpaySignature,
      },
      env.razorpayKeySecret,
    );
    if (!valid) return errorResponse(400, 'invalid_signature', 'Payment could not be verified.');

    const { data, error } = await db.rpc('record_payment_authorized', {
      p_reference: p.reference,
      p_razorpay_order_id: p.razorpayOrderId,
      p_razorpay_payment_id: p.razorpayPaymentId,
    });
    if (error) return errorResponse(500, 'server_error', 'Could not record payment.');
    if (!data?.ok)
      return errorResponse(
        409,
        data?.error ?? 'order_mismatch',
        'Payment does not match this order.',
      );
    return json({ ok: true, reference: data.reference, paymentStatus: data.payment_status });
  };
}

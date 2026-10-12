import { z } from 'npm:zod@4.6.5';
import { deriveOrderToken, sha256Hex } from '../_shared/crypto.ts';
import { type Deps, paymentsConfigured } from '../_shared/deps.ts';
import { bearer, errorResponse, json } from '../_shared/http.ts';

const address = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/)
    .optional(),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  stateCode: z.string().regex(/^[A-Z]{2}$/),
  pincode: z.string().regex(/^[1-9]\d{5}$/),
});

export const createOrderSchema = z.object({
  idempotencyKey: z
    .string()
    .min(16)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/),
  items: z
    .array(z.object({ variantId: z.uuid(), qty: z.number().int().min(1).max(999) }))
    .min(1)
    .max(50),
  email: z.email().max(254),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  shippingAddress: address,
  billingAddress: address.optional(),
  coupon: z.string().trim().max(30).optional(),
  paymentMethod: z.enum(['razorpay', 'cod']),
  notes: z.string().max(500).optional(),
});

const ERROR_STATUS: Record<string, number> = {
  rate_limited: 429,
  cannot_checkout: 409,
  out_of_stock: 409,
  cod_unavailable: 409,
};

export function createHandler(deps: Deps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
    const { env, db } = deps;
    if (!env.orderTokenSecret)
      return errorResponse(503, 'not_configured', 'Ordering is not configured yet.');

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse(400, 'invalid_json', 'Request body must be JSON.');
    }
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(422, 'invalid_request', 'Please check your details.', {
        fields: parsed.error.issues.map((i) => i.path.join('.')),
      });
    }
    const input = parsed.data;

    // No-credentials mode: never create an online-payment order without real Razorpay keys.
    if (input.paymentMethod === 'razorpay' && !paymentsConfigured(env)) {
      return errorResponse(
        503,
        'payments_not_configured',
        'Online payment is being set up. Please contact us to order.',
      );
    }

    // Signed-in customers: link the order to their account (verified server-side).
    let userId: string | null = null;
    const token = bearer(req);
    if (token && token !== env.anonKey) {
      const { data } = await db.auth.getUser(token);
      userId = data.user?.id ?? null;
    }

    const accessToken = await deriveOrderToken(env.orderTokenSecret, input.idempotencyKey);
    const { data: result, error } = await db.rpc('create_order', {
      p_input: {
        idempotency_key: input.idempotencyKey,
        items: input.items,
        email: input.email,
        phone: input.phone,
        payment_method: input.paymentMethod,
        coupon: input.coupon ?? null,
        notes: input.notes ?? null,
        user_id: userId,
        ip: req.headers.get('x-client-ip') ?? null,
        shipping_address: {
          full_name: input.shippingAddress.fullName,
          phone: input.shippingAddress.phone ?? input.phone,
          line1: input.shippingAddress.line1,
          line2: input.shippingAddress.line2 ?? null,
          city: input.shippingAddress.city,
          state_code: input.shippingAddress.stateCode,
          pincode: input.shippingAddress.pincode,
        },
        billing_address: input.billingAddress
          ? {
              full_name: input.billingAddress.fullName,
              line1: input.billingAddress.line1,
              line2: input.billingAddress.line2 ?? null,
              city: input.billingAddress.city,
              state_code: input.billingAddress.stateCode,
              pincode: input.billingAddress.pincode,
            }
          : null,
      },
      p_token_hash: await sha256Hex(accessToken),
    });
    if (error) {
      console.error('create_order rpc failed', error.message);
      return errorResponse(500, 'server_error', 'We could not place your order. Please try again.');
    }
    if (!result?.ok) {
      return errorResponse(
        ERROR_STATUS[result?.error] ?? 422,
        result?.error ?? 'invalid_request',
        result?.message ?? 'Order not created.',
        {
          quote: result?.quote,
        },
      );
    }

    const base = {
      ok: true,
      reference: result.reference as string,
      accessToken,
      paymentMethod: result.payment_method as 'razorpay' | 'cod',
      totalPaise: Number(result.total_paise),
      replay: Boolean(result.replay),
    };
    if (result.payment_method === 'cod') return json(base, result.replay ? 200 : 201);

    // Exactly one Razorpay order per order, even if the customer double-clicks.
    const razorpayOrderId = await ensureRazorpayOrder(
      deps,
      result.order_id,
      result.reference,
      base.totalPaise,
    );
    if (!razorpayOrderId.ok) return razorpayOrderId.response;
    return json(
      {
        ...base,
        razorpay: {
          keyId: env.razorpayKeyId,
          orderId: razorpayOrderId.id,
          amount: base.totalPaise,
          currency: 'INR',
          prefill: { email: result.email, contact: result.phone },
        },
      },
      result.replay ? 200 : 201,
    );
  };
}

async function ensureRazorpayOrder(
  { db, env, fetch }: Deps,
  orderId: string,
  reference: string,
  amount: number,
): Promise<{ ok: true; id: string } | { ok: false; response: Response }> {
  const { data: slot, error } = await db.rpc('claim_razorpay_slot', {
    p_order: orderId,
    p_amount: amount,
  });
  if (error)
    return { ok: false, response: errorResponse(500, 'server_error', 'Could not start payment.') };

  if (!slot.claimed) {
    // Another request owns the slot: wait briefly for its Razorpay order id.
    for (let i = 0; i < 10 && !slot.razorpay_order_id; i++) {
      await new Promise((r) => setTimeout(r, 300));
      const { data } = await db
        .from('payments')
        .select('razorpay_order_id, status')
        .eq('order_id', orderId)
        .eq('provider', 'razorpay')
        .maybeSingle();
      if (data?.razorpay_order_id) return { ok: true, id: data.razorpay_order_id };
      if (!data) break;
    }
    if (slot.razorpay_order_id) return { ok: true, id: slot.razorpay_order_id };
    return {
      ok: false,
      response: errorResponse(
        409,
        'payment_in_progress',
        'Your payment is being set up. Please try again in a moment.',
      ),
    };
  }

  let res: Response;
  try {
    res = await fetch(`${env.razorpayApiBase}/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Basic ${btoa(`${env.razorpayKeyId}:${env.razorpayKeySecret}`)}`,
      },
      body: JSON.stringify({ amount, currency: 'INR', receipt: reference, notes: { reference } }),
    });
  } catch (err) {
    console.error('razorpay unreachable', String(err));
    await db.rpc('fail_order_creation', {
      p_order: orderId,
      p_reason: 'Payment provider unreachable.',
    });
    return {
      ok: false,
      response: errorResponse(
        502,
        'payment_provider_error',
        'Payment could not be started. Please try again.',
      ),
    };
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string; amount?: number };
  if (!res.ok || !data.id || data.amount !== amount) {
    console.error('razorpay order creation failed', res.status);
    await db.rpc('fail_order_creation', {
      p_order: orderId,
      p_reason: `Payment provider error (${res.status}).`,
    });
    return {
      ok: false,
      response: errorResponse(
        502,
        'payment_provider_error',
        'Payment could not be started. Please try again.',
      ),
    };
  }
  await db.rpc('attach_razorpay_order', {
    p_order: orderId,
    p_razorpay_order_id: data.id,
    p_amount: amount,
  });
  return { ok: true, id: data.id };
}

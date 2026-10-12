// Integration tests for the payment Edge Function handlers against the LOCAL Supabase.
// Razorpay's API is replaced by an in-process test double and webhooks are signed with
// a locally generated test secret: this verifies OUR code paths (signatures, idempotency,
// state machine). It is not a real Razorpay transaction.
//
// Run: npm run test:functions
import { assert, assertEquals, assertNotEquals } from 'jsr:@std/assert@1.0.13';
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';
import { hmacSha256Hex } from '../_shared/crypto.ts';
import type { Deps, FunctionEnv } from '../_shared/deps.ts';
import { createHandler as createOrderHandler } from '../create-order/handler.ts';
import { createHandler as verifyHandler } from '../verify-payment/handler.ts';
import { createHandler as webhookHandler } from '../razorpay-webhook/handler.ts';

// ── environment (from .env.local; refuses non-local projects) ────────
async function loadEnvFile(path: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    for (const line of (await Deno.readTextFile(path)).split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1]) out[m[1]] = (m[2] ?? '').replace(/^"|"$/g, '');
    }
  } catch {
    /* missing file */
  }
  return out;
}
const local = await loadEnvFile('../../.env.local');
const SUPABASE_URL = local.PUBLIC_SUPABASE_URL ?? '';
const SERVICE_KEY = local.SUPABASE_SERVICE_ROLE_KEY ?? '';
const ANON_KEY = local.PUBLIC_SUPABASE_ANON_KEY ?? '';
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(SUPABASE_URL) || !SERVICE_KEY) {
  throw new Error('payments.test.ts needs a LOCAL Supabase in .env.local');
}

const TEST_KEY_ID = 'rzp_test_LOCALDOUBLE';
const TEST_KEY_SECRET = 'local_test_key_secret_' + crypto.randomUUID();
const TEST_WEBHOOK_SECRET = 'local_test_webhook_secret_' + crypto.randomUUID();
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

function env(overrides: Partial<FunctionEnv> = {}): FunctionEnv {
  return {
    supabaseUrl: SUPABASE_URL,
    serviceRoleKey: SERVICE_KEY,
    anonKey: ANON_KEY,
    razorpayKeyId: TEST_KEY_ID,
    razorpayKeySecret: TEST_KEY_SECRET,
    razorpayWebhookSecret: TEST_WEBHOOK_SECRET,
    razorpayApiBase: 'https://razorpay.test-double.invalid',
    orderTokenSecret: 'local_order_token_secret',
    ...overrides,
  };
}

// Razorpay Orders API test double.
function razorpayDouble(opts: { fail?: boolean; delayMs?: number } = {}) {
  const calls: { amount: number; receipt: string }[] = [];
  const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push(body);
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    if (opts.fail)
      return new Response(JSON.stringify({ error: { code: 'SERVER_ERROR' } }), { status: 500 });
    return new Response(
      JSON.stringify({
        id: `order_DBL${calls.length}${Date.now()}`,
        amount: body.amount,
        currency: 'INR',
        status: 'created',
      }),
      {
        status: 200,
      },
    );
  }) as typeof fetch;
  return { fetchFn, calls };
}

const deps = (e: FunctionEnv, fetchFn: typeof fetch = razorpayDouble().fetchFn): Deps => ({
  db,
  env: e,
  fetch: fetchFn,
});
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://local/fn', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${ANON_KEY}`,
      ...headers,
    },
    body: JSON.stringify(body),
  });

// ── fixture ─────────────────────────────────────────────────────────
const TAG = `fn${Date.now()}`;
let variantId = '';
let zoneId = '';

async function setup() {
  const { data: cat } = await db
    .from('categories')
    .insert({ slug: `${TAG}-cat`, name: 'Fn Test', is_active: true })
    .select('id')
    .single();
  const { data: prod } = await db
    .from('products')
    .insert({
      slug: `${TAG}-atta`,
      name: 'Fn Test Atta',
      category_id: cat!.id,
      status: 'published',
      data_verified: true,
    })
    .select('id')
    .single();
  const { data: v } = await db
    .from('product_variants')
    .insert({
      product_id: prod!.id,
      sku: `${TAG.toUpperCase()}-1KG`,
      label: '1 kg',
      price_paise: 12000,
      gst_rate_bp: 500,
      max_qty: 10,
    })
    .select('id')
    .single();
  variantId = v!.id;
  await db.from('inventory').insert({ variant_id: variantId, on_hand: 6 });
  const { data: z } = await db
    .from('shipping_zones')
    .insert({
      name: `${TAG} zone`,
      state_codes: ['CG'],
      pincode_prefixes: ['49'],
      flat_fee_paise: 5000,
      cod_allowed: true,
    })
    .select('id')
    .single();
  zoneId = z!.id;
}

async function teardown() {
  await db.from('orders').delete().like('email', `%@${TAG}.example`);
  await db.from('products').delete().like('slug', `${TAG}-%`);
  await db.from('categories').delete().like('slug', `${TAG}-%`);
  await db.from('shipping_zones').delete().eq('id', zoneId);
}

const orderBody = (key: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: key,
  items: [{ variantId, qty: 2 }],
  email: `buyer@${TAG}.example`,
  phone: '9876543210',
  paymentMethod: 'razorpay',
  shippingAddress: {
    fullName: 'Fn Buyer',
    line1: '12 Main Road',
    city: 'Raipur',
    stateCode: 'CG',
    pincode: '492001',
  },
  ...extra,
});

const stock = async () =>
  (await db.from('inventory').select('on_hand, reserved').eq('variant_id', variantId).single())
    .data!;

async function signedWebhook(
  handler: (r: Request) => Promise<Response>,
  body: object,
  eventId: string,
  secret = TEST_WEBHOOK_SECRET,
) {
  const raw = JSON.stringify(body);
  return handler(
    new Request('http://local/webhook', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': await hmacSha256Hex(secret, raw),
        'x-razorpay-event-id': eventId,
      },
      body: raw,
    }),
  );
}

const captured = (rpOrder: string, amount: number, payId = `pay_${rpOrder}`) => ({
  event: 'payment.captured',
  payload: { payment: { entity: { id: payId, order_id: rpOrder, amount, status: 'captured' } } },
});

// ── tests ───────────────────────────────────────────────────────────
Deno.test({
  name: 'payment functions (local Supabase + Razorpay test double)',
  sanitizeOps: false,
  sanitizeResources: false,
  async fn(t) {
    await setup();
    try {
      await t.step('no-credentials mode: online order refused, nothing created', async () => {
        const res = await createOrderHandler(
          deps(env({ razorpayKeyId: '', razorpayKeySecret: '' })),
        )(post(orderBody(`${TAG}-nocreds-00001`)));
        assertEquals(res.status, 503);
        assertEquals((await res.json()).error, 'payments_not_configured');
        const { count } = await db
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('idempotency_key', `${TAG}-nocreds-00001`);
        assertEquals(count, 0);
      });

      let order: {
        reference: string;
        accessToken: string;
        razorpay: { orderId: string; amount: number };
      };
      await t.step('create-order: server-priced, stock reserved, one Razorpay order', async () => {
        const dbl = razorpayDouble();
        const res = await createOrderHandler(deps(env(), dbl.fetchFn))(
          post(
            orderBody(`${TAG}-razorpay-00001`, {
              totalPaise: 1,
              items: [{ variantId, qty: 2, price: 1 }],
            }),
          ),
        );
        assertEquals(res.status, 201);
        order = await res.json();
        assertEquals(
          order.razorpay.amount,
          29000,
          'client price/total ignored: 2×12000 + 5000 shipping',
        );
        assertEquals(dbl.calls.length, 1);
        assertEquals(dbl.calls[0]?.receipt, order.reference);
        assertEquals((await stock()).reserved, 2);
      });

      await t.step(
        'double submit (concurrent, same key) → one order, one Razorpay order',
        async () => {
          const dbl = razorpayDouble({ delayMs: 150 });
          const h = createOrderHandler(deps(env(), dbl.fetchFn));
          const [a, b] = await Promise.all([
            h(post(orderBody(`${TAG}-double-000001`))),
            h(post(orderBody(`${TAG}-double-000001`))),
          ]);
          const [ja, jb] = [await a.json(), await b.json()];
          assertEquals(ja.reference, jb.reference);
          assertEquals(ja.razorpay?.orderId ?? null, jb.razorpay?.orderId ?? ja.razorpay?.orderId);
          assertEquals(dbl.calls.length, 1, 'Razorpay called once');
          const { count } = await db
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('idempotency_key', `${TAG}-double-000001`);
          assertEquals(count, 1);
          assertEquals((await stock()).reserved, 4, 'only one extra reservation of 2');
        },
      );

      await t.step('Razorpay API failure → order cancelled, stock released', async () => {
        const before = await stock();
        const res = await createOrderHandler(deps(env(), razorpayDouble({ fail: true }).fetchFn))(
          post(orderBody(`${TAG}-rzp-fails-0001`, { items: [{ variantId, qty: 1 }] })),
        );
        assertEquals(res.status, 502);
        const { data } = await db
          .from('orders')
          .select('status, stock_state')
          .eq('idempotency_key', `${TAG}-rzp-fails-0001`)
          .single();
        assertEquals(data?.status, 'cancelled');
        assertEquals(data?.stock_state, 'released');
        assertEquals((await stock()).reserved, before.reserved);
      });

      await t.step('out of stock at checkout is refused', async () => {
        const res = await createOrderHandler(deps(env()))(
          post(orderBody(`${TAG}-too-many-00001`, { items: [{ variantId, qty: 5 }] })),
        );
        assertEquals(res.status, 409);
        assertEquals((await res.json()).error, 'cannot_checkout');
      });

      await t.step('verify-payment: bad signature rejected; wrong token rejected', async () => {
        const h = verifyHandler(deps(env()));
        const bad = await h(
          post({
            reference: order.reference,
            accessToken: order.accessToken,
            razorpayOrderId: order.razorpay.orderId,
            razorpayPaymentId: 'pay_X1',
            razorpaySignature: 'a'.repeat(64),
          }),
        );
        assertEquals(bad.status, 400);
        const sig = await hmacSha256Hex(TEST_KEY_SECRET, `${order.razorpay.orderId}|pay_X1`);
        const wrongToken = await h(
          post({
            reference: order.reference,
            accessToken: 'x'.repeat(43),
            razorpayOrderId: order.razorpay.orderId,
            razorpayPaymentId: 'pay_X1',
            razorpaySignature: sig,
          }),
        );
        assertEquals(wrongToken.status, 404);
        const { data } = await db
          .from('orders')
          .select('payment_status')
          .eq('reference', order.reference)
          .single();
        assertEquals(data?.payment_status, 'unpaid');
      });

      await t.step('verify-payment: valid signature → authorized, NOT paid', async () => {
        const sig = await hmacSha256Hex(
          TEST_KEY_SECRET,
          `${order.razorpay.orderId}|pay_${order.razorpay.orderId}`,
        );
        const res = await verifyHandler(deps(env()))(
          post({
            reference: order.reference,
            accessToken: order.accessToken,
            razorpayOrderId: order.razorpay.orderId,
            razorpayPaymentId: `pay_${order.razorpay.orderId}`,
            razorpaySignature: sig,
          }),
        );
        assertEquals(res.status, 200);
        assertEquals((await res.json()).paymentStatus, 'authorized');
        const { data } = await db
          .from('orders')
          .select('payment_status, status')
          .eq('reference', order.reference)
          .single();
        assertEquals(data, { payment_status: 'authorized', status: 'pending_payment' });
      });

      await t.step(
        'webhook: unsigned / tampered / wrong-secret requests are rejected',
        async () => {
          const h = webhookHandler(deps(env()));
          const unsigned = await h(
            new Request('http://local/w', {
              method: 'POST',
              body: JSON.stringify(captured(order.razorpay.orderId, 29000)),
            }),
          );
          assertEquals(unsigned.status, 401);
          const raw = JSON.stringify(captured(order.razorpay.orderId, 29000));
          const tampered = await h(
            new Request('http://local/w', {
              method: 'POST',
              headers: { 'x-razorpay-signature': await hmacSha256Hex(TEST_WEBHOOK_SECRET, raw) },
              body: raw.replace('29000', '1'),
            }),
          );
          assertEquals(tampered.status, 401);
          const wrongSecret = await signedWebhook(
            h,
            captured(order.razorpay.orderId, 29000),
            `${TAG}-evt-ws`,
            'not-the-secret',
          );
          assertEquals(wrongSecret.status, 401);
        },
      );

      await t.step('webhook: amount mismatch does not mark paid', async () => {
        const res = await signedWebhook(
          webhookHandler(deps(env())),
          captured(order.razorpay.orderId, 100),
          `${TAG}-evt-mismatch`,
        );
        assertEquals((await res.json()).outcome, 'amount_mismatch');
      });

      await t.step(
        'webhook: capture marks paid; replayed 3× → exactly one state change',
        async () => {
          const h = webhookHandler(deps(env()));
          const outcomes = [];
          for (let i = 0; i < 4; i++)
            outcomes.push(
              (
                await (
                  await signedWebhook(h, captured(order.razorpay.orderId, 29000), `${TAG}-evt-paid`)
                ).json()
              ).outcome,
            );
          assertEquals(outcomes, ['paid', 'duplicate', 'duplicate', 'duplicate']);
          const { data } = await db
            .from('orders')
            .select('id, payment_status, status')
            .eq('reference', order.reference)
            .single();
          assertEquals([data?.payment_status, data?.status], ['paid', 'confirmed']);
          const { count } = await db
            .from('order_events')
            .select('id', { count: 'exact', head: true })
            .eq('order_id', data!.id)
            .eq('type', 'paid');
          assertEquals(count, 1);
          const s = await stock();
          assertEquals(
            [s.on_hand, s.reserved],
            [4, 2],
            'paid order deducted 2; the other order still holds 2',
          );
        },
      );

      await t.step('webhook: payment.failed releases the other order’s stock', async () => {
        const { data: other } = await db
          .from('orders')
          .select('id')
          .eq('idempotency_key', `${TAG}-double-000001`)
          .single();
        const { data: pay } = await db
          .from('payments')
          .select('razorpay_order_id')
          .eq('order_id', other!.id)
          .single();
        const res = await signedWebhook(
          webhookHandler(deps(env())),
          {
            event: 'payment.failed',
            payload: {
              payment: {
                entity: {
                  id: 'pay_fail_1',
                  order_id: pay!.razorpay_order_id,
                  amount: 29000,
                  error_description: 'Card declined',
                },
              },
            },
          },
          `${TAG}-evt-failed`,
        );
        assertEquals((await res.json()).outcome, 'failed');
        assertEquals((await stock()).reserved, 0);
      });

      await t.step('COD refused while disabled in settings', async () => {
        const res = await createOrderHandler(deps(env()))(
          post(orderBody(`${TAG}-cod-off-00001`, { paymentMethod: 'cod' })),
        );
        assertEquals(res.status, 409);
        assertEquals((await res.json()).error, 'cod_unavailable');
      });

      await t.step('access tokens differ per order and are not stored in plain text', async () => {
        const { data } = await db
          .from('orders')
          .select('access_token_hash')
          .eq('reference', order.reference)
          .single();
        assertNotEquals(data?.access_token_hash, order.accessToken);
        assert(/^[0-9a-f]{64}$/.test(data?.access_token_hash ?? ''));
      });
    } finally {
      await teardown();
    }
  },
});

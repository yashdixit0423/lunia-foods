// Web Crypto only (no Deno/Node APIs) so this runs in the Edge runtime and in Vitest.
const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64Url(buf: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(secret: string, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', key, enc.encode(message));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  return toHex(await hmac(secret, message));
}

export async function sha256Hex(message: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(message)));
}

/** Constant-time comparison of two hex strings (length leaks only). */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Razorpay Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export async function verifyPaymentSignature(
  p: { orderId: string; paymentId: string; signature: string },
  keySecret: string,
): Promise<boolean> {
  if (!keySecret || !p.orderId || !p.paymentId || !p.signature) return false;
  const expected = await hmacSha256Hex(keySecret, `${p.orderId}|${p.paymentId}`);
  return timingSafeEqualHex(expected, p.signature.toLowerCase());
}

/** Razorpay webhook signature: HMAC_SHA256(raw request body, webhook_secret). */
export async function verifyWebhookSignature(
  rawBody: string,
  signature: string | null,
  webhookSecret: string,
): Promise<boolean> {
  if (!webhookSecret || !signature) return false;
  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  return timingSafeEqualHex(expected, signature.toLowerCase());
}

/**
 * Per-order access token, derived (not stored) from the client's idempotency key:
 * the same submission always yields the same token, and only its SHA-256 is kept.
 */
export async function deriveOrderToken(secret: string, idempotencyKey: string): Promise<string> {
  return toBase64Url(await hmac(secret, `order-token:${idempotencyKey}`));
}

import { sha256Hex, verifyWebhookSignature } from '../_shared/crypto.ts';
import type { Deps } from '../_shared/deps.ts';
import { errorResponse, json } from '../_shared/http.ts';

/**
 * Razorpay → us. The raw body is verified with the webhook secret BEFORE parsing.
 * Each event id is processed once (webhook_events ledger); replays return 200 and do nothing.
 */
export function createHandler({ db, env }: Deps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
    if (!env.razorpayWebhookSecret)
      return errorResponse(503, 'not_configured', 'Webhook secret not configured.');

    const raw = await req.text();
    const ok = await verifyWebhookSignature(
      raw,
      req.headers.get('x-razorpay-signature'),
      env.razorpayWebhookSecret,
    );
    if (!ok) return errorResponse(401, 'invalid_signature', 'Signature verification failed.');

    let payload: { event?: string };
    try {
      payload = JSON.parse(raw);
    } catch {
      return errorResponse(400, 'invalid_json', 'Body is not JSON.');
    }
    const eventId = req.headers.get('x-razorpay-event-id') ?? `sha256:${await sha256Hex(raw)}`;
    const { data, error } = await db.rpc('process_razorpay_webhook', {
      p_event_id: eventId,
      p_type: payload.event ?? 'unknown',
      p_payload: payload,
    });
    if (error) {
      console.error('webhook processing failed', error.message);
      return errorResponse(500, 'server_error', 'Processing failed; Razorpay will retry.');
    }
    return json({ ok: true, outcome: data });
  };
}

import type { APIContext } from 'astro';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';
import { json } from '@/lib/http';

/**
 * Forwards a same-origin request to a Supabase Edge Function, authenticating as the
 * signed-in user when there is one (so orders link to their account), else as anon.
 * Razorpay secrets stay inside the Edge Function; this server never sees them.
 */
export async function forwardToFunction(
  context: APIContext,
  fn: 'create-order' | 'verify-payment',
): Promise<Response> {
  const config = getPublicSupabaseConfig();
  if (!config) {
    return json(
      { ok: false, error: 'unavailable', message: 'Ordering is not available right now.' },
      503,
    );
  }

  let token = config.anonKey;
  if (context.locals.user && context.locals.supabase) {
    const { data } = await context.locals.supabase.auth.getSession();
    if (data.session?.access_token) token = data.session.access_token;
  }
  const body = await context.request.text();
  if (body.length > 20_000) return json({ ok: false, error: 'too_large' }, 413);

  let res: Response;
  try {
    res = await fetch(`${config.url}/functions/v1/${fn}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        apikey: config.anonKey,
        'x-client-ip': context.clientAddress ?? '',
      },
      body,
    });
  } catch {
    return json(
      {
        ok: false,
        error: 'unavailable',
        message: 'Ordering is not available right now. Please try again.',
      },
      503,
    );
  }
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

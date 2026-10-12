import type { APIRoute } from 'astro';
import { getQuote, quoteRequestSchema } from '@/lib/checkout/quote';
import { json } from '@/lib/http';
import { getAnonServerClient } from '@/lib/supabase/server-anon';

export const prerender = false;

/** Cart & checkout totals. Always computed by the database (quote_cart); the client sends ids + qty only. */
export const POST: APIRoute = async ({ request }) => {
  const parsed = quoteRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: 'invalid_request' }, 422);
  const supabase = getAnonServerClient();
  if (!supabase) return json({ ok: false, error: 'unavailable' }, 503);
  const quote = await getQuote(supabase, parsed.data);
  if (!quote) return json({ ok: false, error: 'unavailable' }, 503);
  return json({ ok: true, quote });
};

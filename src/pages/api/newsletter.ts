import type { APIRoute } from 'astro';
import { getAnonServerClient } from '@/lib/supabase/server-anon';
import { backPath, json, redirect, wantsJson } from '@/lib/http';
import { fieldErrors, formToObject, newsletterSchema } from '@/lib/validation/forms';
import { getSettings } from '@/lib/content/settings';

export const prerender = false;

const MESSAGES = {
  subscribed: "You're subscribed. Thank you!",
  resubscribed: "Welcome back — you're subscribed again.",
  already_subscribed: "You're already on our list. Thank you!",
  invalid: 'Please check the highlighted fields.',
  rate_limited: 'Too many sign-ups right now. Please try again in a few minutes.',
  unavailable: "Sorry, we couldn't sign you up just now. Please try again later.",
} as const;
type Status = keyof typeof MESSAGES;

export const POST: APIRoute = async ({ request }) => {
  const asJson = wantsJson(request);
  const respond = (status: Status, ok: boolean, errors?: Record<string, string>, http = 200) =>
    asJson
      ? json({ ok, status, message: MESSAGES[status], errors }, http)
      : redirect(`${backPath(request, '/')}?newsletter=${status}#newsletter`);

  const parsed = newsletterSchema.safeParse(formToObject(await request.formData()));
  if (!parsed.success) return respond('invalid', false, fieldErrors(parsed.error), 422);
  // Honeypot filled → pretend success, store nothing.
  if (parsed.data.company) return respond('subscribed', true);

  const supabase = getAnonServerClient();
  const { settings, live } = await getSettings();
  if (!supabase || !live || !settings.newsletter.enabled)
    return respond('unavailable', false, undefined, 503);

  const { data, error } = await supabase.rpc('subscribe_newsletter', {
    p_email: parsed.data.email,
    p_consent_text: settings.newsletter.consent_text,
  });
  if (error) {
    if (error.message.includes('rate_limited'))
      return respond('rate_limited', false, undefined, 429);
    console.error('[newsletter]', error.message);
    return respond('unavailable', false, undefined, 503);
  }
  const status =
    (['subscribed', 'resubscribed', 'already_subscribed'] as const).find((s) => s === data) ??
    'subscribed';
  return respond(status, true);
};

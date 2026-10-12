import type { APIRoute } from 'astro';
import { getAnonServerClient } from '@/lib/supabase/server-anon';
import { json, redirect, wantsJson } from '@/lib/http';
import { enquirySchema, fieldErrors, formToObject } from '@/lib/validation/forms';

export const prerender = false;

const MESSAGES = {
  sent: "Thank you — your message has been sent. We'll reply to the contact details you gave us.",
  invalid: 'Please check the highlighted fields.',
  rate_limited:
    "You've sent several messages recently. Please wait a little before sending another.",
  unavailable: "Sorry, we couldn't send your message just now. Please try again later.",
} as const;
type Status = keyof typeof MESSAGES;

export const POST: APIRoute = async ({ request }) => {
  const asJson = wantsJson(request);
  const respond = (status: Status, ok: boolean, errors?: Record<string, string>, http = 200) =>
    asJson
      ? json({ ok, status, message: MESSAGES[status], errors }, http)
      : redirect(`/contact?sent=${status}#contact-form`);

  const parsed = enquirySchema.safeParse(formToObject(await request.formData()));
  if (!parsed.success) return respond('invalid', false, fieldErrors(parsed.error), 422);
  if (parsed.data.company) return respond('sent', true);

  const supabase = getAnonServerClient();
  if (!supabase) return respond('unavailable', false, undefined, 503);

  const { topic, name, email, phone, message } = parsed.data;
  const { error } = await supabase.rpc('submit_enquiry', {
    p_name: name,
    p_message: topic ? `[${topic}] ${message}` : message,
    ...(email ? { p_email: email } : {}),
    ...(phone ? { p_phone: phone } : {}),
    p_type: 'contact',
  });
  if (error) {
    if (error.message.includes('rate_limited'))
      return respond('rate_limited', false, undefined, 429);
    console.error('[enquiry]', error.message);
    return respond('unavailable', false, undefined, 503);
  }
  return respond('sent', true);
};

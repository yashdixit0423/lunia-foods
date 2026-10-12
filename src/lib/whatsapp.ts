/**
 * WhatsApp click-to-chat helpers (no API, no sending — just wa.me links).
 * Pure functions: used on the server and in the browser.
 */
export const WA_PLACEHOLDERS = ['product', 'variant', 'url', 'ref', 'status', 'items'] as const;
export type WaPlaceholder = (typeof WA_PLACEHOLDERS)[number];
export const MAX_MESSAGE_CHARS = 1000;

/**
 * Digits-only international number for wa.me. Accepts an Indian 10-digit mobile
 * (with or without +91 / 0 / spaces / dashes) or any +E.164 number (8–15 digits).
 */
export function normalisePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 12 && /^91[6-9]/.test(digits)) return digits;
  // Other countries only when written in international form (+CC…): bare 10-digit
  // input is treated as an (invalid) Indian mobile, never guessed as foreign.
  if (input.trim().startsWith('+') && /^[1-9]\d{7,14}$/.test(digits) && !digits.startsWith('91'))
    return digits;
  return null;
}

/** Strip control characters (keeping newlines) and trim. */
function clean(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
}

/**
 * Fill {placeholders}. Only whitelisted names are replaced; anything else is left
 * exactly as typed, so a template can never pull in arbitrary data.
 */
export function renderTemplate(
  template: string,
  vars: Partial<Record<WaPlaceholder, string>>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    if (!(WA_PLACEHOLDERS as readonly string[]).includes(name)) return match;
    const value = vars[name as WaPlaceholder];
    return value === undefined ? '' : clean(value);
  });
}

/** Truncate by code points (never splits an emoji or a Devanagari character's surrogate pair). */
export function truncateMessage(message: string, max = MAX_MESSAGE_CHARS): string {
  const chars = Array.from(message);
  return chars.length <= max ? message : `${chars.slice(0, max - 1).join('')}…`;
}

export function buildWaLink(phone: string | null | undefined, message?: string): string | null {
  const digits = normalisePhone(phone);
  if (!digits) return null;
  const text = message ? truncateMessage(clean(message)) : '';
  return text
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/${digits}`;
}

/** Display form: +91 90000 00000 */
export function formatPhone(phone: string | null | undefined): string {
  const d = normalisePhone(phone);
  if (!d) return '';
  return d.startsWith('91') && d.length === 12 ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`;
}

export interface CartEnquiryLine {
  name: string;
  label: string;
  qty: number;
}
export function cartItemsText(lines: CartEnquiryLine[]): string {
  return lines.map((l) => `• ${l.name} (${l.label}) × ${l.qty}`).join('\n');
}

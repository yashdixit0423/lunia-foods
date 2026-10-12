import { z } from '@/lib/validation/zod';

/** Indian mobile: 10 digits starting 6–9, optional +91 / 91 / 0 prefix and spaces/dashes. */
export function normaliseIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const ten =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'Enter a valid email address.' }));

export const newsletterSchema = z.object({
  email,
  consent: z.literal('on', { error: 'Please tick the box to agree to emails.' }),
  // Honeypot: real users never fill it. Accepted here; the endpoint drops it silently.
  company: z.string().max(200).optional(),
});

export const enquirySchema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.').max(120, 'Name is too long.'),
    email: z.union([email, z.literal('')]).optional(),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const n = normaliseIndianMobile(v);
        if (!n) {
          ctx.addIssue({ code: 'custom', message: 'Enter a 10-digit Indian mobile number.' });
          return z.NEVER;
        }
        return n;
      }),
    message: z
      .string()
      .trim()
      .min(5, 'Message is too short.')
      .max(4000, 'Message is too long (4000 characters max).'),
    topic: z.string().trim().max(60).optional(),
    // Honeypot: real users never fill it. Accepted here; the endpoint drops it silently.
    company: z.string().max(200).optional(),
  })
  .refine((v) => Boolean(v.email) || Boolean(v.phone), {
    message: 'Give us an email address or phone number so we can reply.',
    path: ['email'],
  });

export type FieldErrors = Record<string, string>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    out[key] ??= issue.message;
  }
  return out;
}

export function formToObject(form: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string') obj[k] = v;
  return obj;
}

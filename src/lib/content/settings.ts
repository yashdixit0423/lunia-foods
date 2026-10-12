import { z } from '@/lib/validation/zod';
import { getAnonServerClient } from '@/lib/supabase/server-anon';

const link = z.object({ label: z.string(), href: z.string() });

export const settingsSchemas = {
  announcement: z.object({ enabled: z.boolean(), text: z.string(), href: z.string().optional() }),
  hero: z.object({
    eyebrow: z.string(),
    headline: z.string(),
    body: z.string(),
    primary_cta: link,
    secondary_cta: link,
    featured_note: z.string(),
    featured_href: z.string(),
  }),
  trust: z.object({
    items: z.array(
      z.object({ icon: z.enum(['label', 'bag', 'chat']), title: z.string(), body: z.string() }),
    ),
  }),
  story: z.object({
    eyebrow: z.string(),
    headline: z.string(),
    body: z.array(z.string()),
    show_gate_photo: z.boolean(),
  }),
  promise: z.object({ items: z.array(z.object({ title: z.string(), body: z.string() })) }),
  whatsapp: z.object({
    phone: z.string(),
    demo: z.boolean().default(false),
    default_message: z.string(),
    product_template: z.string().default(''),
    cart_template: z.string().default(''),
    order_template: z.string().default(''),
    availability_text: z.string().default(''),
    banner_heading: z.string(),
    banner_body: z.string(),
    floating_enabled: z.boolean(),
  }),
  newsletter: z.object({
    enabled: z.boolean(),
    heading: z.string(),
    body: z.string(),
    consent_text: z.string(),
  }),
  business: z.object({
    legal_name: z.string(),
    address: z.string(),
    fssai: z.string(),
    gstin: z.string(),
    email: z.string(),
    phone: z.string(),
    hours: z.string(),
  }),
  socials: z.object({ items: z.array(z.object({ label: z.string(), href: z.url() })) }),
  checkout: z.object({
    cod_enabled: z.boolean(),
    order_expiry_minutes: z.number().int().positive(),
  }),
  tax: z.object({
    business_state: z.string(),
    prices_include_tax: z.boolean(),
    shipping_gst_rate_bp: z.number().int(),
  }),
} as const;

export type SettingKey = keyof typeof settingsSchemas;
export type Settings = { [K in SettingKey]: z.infer<(typeof settingsSchemas)[K]> };

/**
 * Safe fallbacks used only if the database is unreachable. They mirror the
 * migration defaults and contain no business facts; WhatsApp and business
 * details are empty so nothing unverified can render.
 */
export const DEFAULT_SETTINGS: Settings = {
  announcement: { enabled: false, text: '' },
  hero: {
    eyebrow: 'Rooted in Indian food traditions',
    headline: 'Everyday goodness. Rooted in tradition.',
    body: 'Kitchen staples for the way India cooks — chosen with care, packed with clear information, and easy to order.',
    primary_cta: { label: 'Explore Our Products', href: '/shop' },
    secondary_cta: { label: 'Our Story', href: '/our-story' },
    featured_note: 'Featuring Bhoramdev Chakki Fresh Atta — a Lunia Foods product',
    featured_href: '/product/bhoramdev-chakki-fresh-atta',
  },
  trust: { items: [] },
  story: {
    eyebrow: 'Our story',
    headline: 'Tradition in spirit. Thoughtful in every detail.',
    body: [],
    show_gate_photo: false,
  },
  promise: { items: [] },
  whatsapp: {
    phone: '',
    demo: false,
    default_message: '',
    product_template: '',
    cart_template: '',
    order_template: '',
    availability_text: '',
    banner_heading: '',
    banner_body: '',
    floating_enabled: false,
  },
  newsletter: { enabled: false, heading: '', body: '', consent_text: '' },
  business: { legal_name: '', address: '', fssai: '', gstin: '', email: '', phone: '', hours: '' },
  socials: { items: [] },
  checkout: { cod_enabled: false, order_expiry_minutes: 30 },
  tax: { business_state: '', prices_include_tax: true, shipping_gst_rate_bp: 0 },
};

export interface SettingsResult {
  settings: Settings;
  /** False when the database could not be read and fallbacks are in use. */
  live: boolean;
}

export async function getSettings(): Promise<SettingsResult> {
  const supabase = getAnonServerClient();
  if (!supabase) return { settings: DEFAULT_SETTINGS, live: false };

  const { data, error } = await supabase
    .from('site_settings')
    .select('key, value')
    .in('key', Object.keys(settingsSchemas));
  if (error || !data) {
    console.error('[settings] falling back to defaults:', error?.message);
    return { settings: DEFAULT_SETTINGS, live: false };
  }

  const settings = { ...DEFAULT_SETTINGS } as Record<SettingKey, unknown>;
  for (const row of data) {
    const key = row.key as SettingKey;
    const parsed = settingsSchemas[key]?.safeParse(row.value);
    if (parsed?.success) settings[key] = parsed.data;
    else console.error(`[settings] invalid value for "${key}", using default`);
  }
  return { settings: settings as Settings, live: true };
}

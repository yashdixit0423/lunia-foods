/**
 * Analytics event bus. `track()` never talks to a vendor directly: it records the event
 * (`window.lfEvents`, used by tests) and emits `lf:analytics`. The consent-gated loader
 * (src/scripts/analytics-loader.ts) forwards events to GA4 / Meta Pixel only after the
 * visitor allows analytics. Nothing is sent when no IDs are configured.
 */
export interface AnalyticsItem {
  item_id: string; // SKU
  item_name: string;
  item_variant?: string;
  /** Unit price in rupees (GA4 convention), derived from paise. */
  price?: number;
  quantity?: number;
}

interface Commerce {
  currency: 'INR';
  /** Rupees. */
  value: number;
  items: AnalyticsItem[];
}

export type AnalyticsEvent =
  | {
      event: 'whatsapp_click';
      context: 'floating' | 'product' | 'cart' | 'order' | 'banner' | 'contact';
    }
  | ({ event: 'product_view' } & Commerce)
  | ({ event: 'add_to_cart' } & Commerce)
  | ({ event: 'remove_from_cart' } & Commerce)
  | ({ event: 'begin_checkout' } & Commerce)
  | ({
      event: 'purchase';
      transaction_id: string;
      shipping: number;
      tax: number;
      coupon?: string;
    } & Commerce)
  | { event: 'search'; search_term: string }
  | { event: 'newsletter_signup' };

declare global {
  interface Window {
    lfEvents?: AnalyticsEvent[];
  }
}

export const ANALYTICS_EVENT = 'lf:analytics';

export function track(payload: AnalyticsEvent): void {
  if (typeof window === 'undefined') return;
  (window.lfEvents ??= []).push(payload);
  window.dispatchEvent(new CustomEvent<AnalyticsEvent>(ANALYTICS_EVENT, { detail: payload }));
}

export const rupees = (paise: number): number => Math.round(paise) / 100;

/** Structural subset of a server quote / order line. */
export interface LineLike {
  sku: string | null;
  product_name: string | null;
  variant_label: string | null;
  unit_price_paise: number | null;
  qty: number;
}
export function lineItems(lines: LineLike[]): AnalyticsItem[] {
  return lines
    .filter((l) => l.sku && l.product_name)
    .map((l) => ({
      item_id: l.sku ?? '',
      item_name: l.product_name ?? '',
      ...(l.variant_label ? { item_variant: l.variant_label } : {}),
      ...(l.unit_price_paise != null ? { price: rupees(l.unit_price_paise) } : {}),
      quantity: l.qty,
    }));
}

// ── Vendor mapping (pure; unit-tested) ─────────────────────────────

/** GA4 event name + params. product_view → view_item; the rest are GA4 names or custom. */
export function toGa4(e: AnalyticsEvent): [string, Record<string, unknown>] {
  const { event, ...params } = e;
  return [event === 'product_view' ? 'view_item' : event, params];
}

/** Meta Pixel call. Standard events where Meta defines one, custom otherwise. */
export function toPixel(
  e: AnalyticsEvent,
): ['track' | 'trackCustom', string, Record<string, unknown>] {
  const contents = (items: AnalyticsItem[]) =>
    items.map((i) => ({ id: i.item_id, quantity: i.quantity ?? 1 }));
  switch (e.event) {
    case 'product_view':
    case 'add_to_cart':
    case 'begin_checkout':
    case 'purchase':
      return [
        'track',
        {
          product_view: 'ViewContent',
          add_to_cart: 'AddToCart',
          begin_checkout: 'InitiateCheckout',
          purchase: 'Purchase',
        }[e.event],
        {
          currency: e.currency,
          value: e.value,
          content_type: 'product',
          contents: contents(e.items),
        },
      ];
    case 'search':
      return ['track', 'Search', { search_string: e.search_term }];
    case 'remove_from_cart':
      return ['trackCustom', 'RemoveFromCart', { currency: e.currency, value: e.value }];
    case 'newsletter_signup':
      return ['trackCustom', 'NewsletterSignup', {}];
    case 'whatsapp_click':
      return ['trackCustom', 'WhatsAppClick', { context: e.context }];
  }
}

// ── Consent ────────────────────────────────────────────────────────

export const CONSENT_KEY = 'lf-consent-v1';
export const CONSENT_EVENT = 'lf:consent';
export type Consent = 'granted' | 'denied';

export function readConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null; // storage blocked → treated as "not decided" (nothing loads)
  }
}

export function writeConsent(v: Consent): void {
  try {
    localStorage.setItem(CONSENT_KEY, v);
  } catch {
    /* blocked storage: choice applies to this page view only */
  }
  window.dispatchEvent(new CustomEvent<Consent>(CONSENT_EVENT, { detail: v }));
}

export const GA4_ID = /^G-[A-Z0-9]{4,20}$/;
export const PIXEL_ID = /^\d{5,20}$/;

/** Purchase is sent at most once per order reference per browser. */
export const PURCHASE_SENT_KEY = 'lf-purchase-sent';
export function markPurchaseSent(ref: string): boolean {
  try {
    const sent = JSON.parse(localStorage.getItem(PURCHASE_SENT_KEY) ?? '[]') as unknown;
    const list = Array.isArray(sent) ? sent.filter((x): x is string => typeof x === 'string') : [];
    if (list.includes(ref)) return false;
    localStorage.setItem(PURCHASE_SENT_KEY, JSON.stringify([...list.slice(-49), ref]));
    return true;
  } catch {
    return true;
  }
}

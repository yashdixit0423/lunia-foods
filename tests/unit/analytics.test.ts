import { beforeEach, describe, expect, it } from 'vitest';
import {
  GA4_ID,
  PIXEL_ID,
  lineItems,
  markPurchaseSent,
  readConsent,
  rupees,
  toGa4,
  toPixel,
  track,
  writeConsent,
  type AnalyticsEvent,
} from '@/lib/analytics';

const item = {
  item_id: 'SKU-1',
  item_name: 'Atta',
  item_variant: '5 kg',
  price: 249.5,
  quantity: 2,
};
const commerce = { currency: 'INR' as const, value: 499, items: [item] };

beforeEach(() => {
  localStorage.clear();
  window.lfEvents = [];
});

describe('track', () => {
  it('records locally and emits a DOM event; never touches dataLayer', () => {
    const seen: AnalyticsEvent[] = [];
    window.addEventListener('lf:analytics', (e) => seen.push((e as CustomEvent).detail), {
      once: true,
    });
    track({ event: 'newsletter_signup' });
    expect(window.lfEvents).toEqual([{ event: 'newsletter_signup' }]);
    expect(seen).toEqual([{ event: 'newsletter_signup' }]);
    expect((window as { dataLayer?: unknown }).dataLayer).toBeUndefined();
  });
});

describe('vendor mapping', () => {
  it('GA4: product_view → view_item; recommended names otherwise', () => {
    expect(toGa4({ event: 'product_view', ...commerce })).toEqual(['view_item', commerce]);
    expect(toGa4({ event: 'search', search_term: 'atta' })).toEqual([
      'search',
      { search_term: 'atta' },
    ]);
  });
  it('Pixel: standard events where Meta has them', () => {
    expect(toPixel({ event: 'add_to_cart', ...commerce })).toEqual([
      'track',
      'AddToCart',
      {
        currency: 'INR',
        value: 499,
        content_type: 'product',
        contents: [{ id: 'SKU-1', quantity: 2 }],
      },
    ]);
    expect(
      toPixel({ event: 'purchase', transaction_id: 'LF-1', shipping: 50, tax: 10, ...commerce })[1],
    ).toBe('Purchase');
    expect(toPixel({ event: 'whatsapp_click', context: 'product' })).toEqual([
      'trackCustom',
      'WhatsAppClick',
      { context: 'product' },
    ]);
  });
});

describe('helpers', () => {
  it('rupees converts paise exactly', () => {
    expect(rupees(24950)).toBe(249.5);
    expect(rupees(12000 * 3)).toBe(360);
  });
  it('lineItems skips unavailable lines', () => {
    expect(
      lineItems([
        { sku: 'A', product_name: 'Atta', variant_label: '1 kg', unit_price_paise: 12000, qty: 1 },
        { sku: null, product_name: null, variant_label: null, unit_price_paise: null, qty: 1 },
      ]),
    ).toEqual([{ item_id: 'A', item_name: 'Atta', item_variant: '1 kg', price: 120, quantity: 1 }]);
  });
  it('purchase is sent once per order reference', () => {
    expect(markPurchaseSent('LF-2026-AAAAAA')).toBe(true);
    expect(markPurchaseSent('LF-2026-AAAAAA')).toBe(false);
    expect(markPurchaseSent('LF-2026-BBBBBB')).toBe(true);
  });
  it('consent: unknown → null; stored choices round-trip; junk is ignored', () => {
    expect(readConsent()).toBeNull();
    writeConsent('granted');
    expect(readConsent()).toBe('granted');
    localStorage.setItem('lf-consent-v1', 'yes please');
    expect(readConsent()).toBeNull();
  });
  it('ID validation', () => {
    expect(GA4_ID.test('G-ABC123XYZ')).toBe(true);
    expect(GA4_ID.test('UA-12345-1')).toBe(false);
    expect(PIXEL_ID.test('1234567890')).toBe(true);
    expect(PIXEL_ID.test('12ab')).toBe(false);
  });
});

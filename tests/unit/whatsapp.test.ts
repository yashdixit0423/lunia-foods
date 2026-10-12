import { describe, expect, it } from 'vitest';
import {
  buildWaLink,
  cartItemsText,
  formatPhone,
  MAX_MESSAGE_CHARS,
  normalisePhone,
  renderTemplate,
  truncateMessage,
} from '@/lib/whatsapp';

const textOf = (link: string | null) =>
  decodeURIComponent(new URL(link ?? 'https://x').searchParams.get('text') ?? '');

describe('normalisePhone', () => {
  it.each([
    ['9000000000', '919000000000'],
    ['+91 90000 00000', '919000000000'],
    ['091-9000-000000'.replace('091', '0'), '919000000000'],
    ['919000000000', '919000000000'],
    ['+44 20 7946 0958', '442079460958'],
  ])('%s → %s', (input, out) => expect(normalisePhone(input)).toBe(out));

  it.each(['', '12345', '5000000000', '+91 12345 67890', 'abc', '0000000000'])(
    'rejects %s',
    (input) => {
      expect(normalisePhone(input)).toBeNull();
    },
  );
});

describe('buildWaLink encoding', () => {
  it('encodes spaces, &, #, ? and newlines', () => {
    const link = buildWaLink('9000000000', 'Atta & flour #1?\nLine two');
    expect(link).toBe('https://wa.me/919000000000?text=Atta%20%26%20flour%20%231%3F%0ALine%20two');
    expect(textOf(link)).toBe('Atta & flour #1?\nLine two');
  });

  it('round-trips Hindi (Devanagari) text exactly', () => {
    const msg = 'नमस्ते, भोरमदेव चक्की फ्रेश आटा के बारे में जानकारी चाहिए';
    const link = buildWaLink('+91 90000 00000', msg);
    expect(link).toMatch(/^https:\/\/wa\.me\/919000000000\?text=%E0%A4/);
    expect(textOf(link)).toBe(msg);
  });

  it('omits text when there is no message; returns null for a bad number', () => {
    expect(buildWaLink('9000000000')).toBe('https://wa.me/919000000000');
    expect(buildWaLink('123', 'hi')).toBeNull();
    expect(buildWaLink('', 'hi')).toBeNull();
  });

  it('strips control characters but keeps newlines', () => {
    expect(textOf(buildWaLink('9000000000', 'a\u0000b\u0007c\nd'))).toBe('abc\nd');
  });

  it('guards the length without splitting characters', () => {
    const long = 'आ'.repeat(MAX_MESSAGE_CHARS + 50);
    const out = textOf(buildWaLink('9000000000', long));
    expect(Array.from(out)).toHaveLength(MAX_MESSAGE_CHARS);
    expect(out.endsWith('…')).toBe(true);
    expect(truncateMessage('short')).toBe('short');
  });
});

describe('renderTemplate', () => {
  it('fills whitelisted placeholders only', () => {
    expect(
      renderTemplate('About {product} ({variant}) {url} {secret}', {
        product: 'Atta',
        variant: '5 kg',
        url: 'https://x/p',
      }),
    ).toBe('About Atta (5 kg) https://x/p {secret}');
  });
  it('blanks missing values and cleans injected control characters', () => {
    expect(renderTemplate('Order {ref} — {status}', { ref: 'LF-2610-ABC123\u0000' })).toBe(
      'Order LF-2610-ABC123 — ',
    );
  });
});

describe('helpers', () => {
  it('formats numbers for display', () => {
    expect(formatPhone('9000000000')).toBe('+91 90000 00000');
    expect(formatPhone('nope')).toBe('');
  });
  it('lists cart items one per line', () => {
    expect(
      cartItemsText([
        { name: 'Atta', label: '1 kg', qty: 2 },
        { name: 'Atta', label: '5 kg', qty: 1 },
      ]),
    ).toBe('• Atta (1 kg) × 2\n• Atta (5 kg) × 1');
  });
});

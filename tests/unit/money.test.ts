import { describe, expect, it } from 'vitest';
import { formatINR, MoneyError, multiplyPaise, rupeesToPaise, sumPaise } from '@/lib/money';

describe('rupeesToPaise', () => {
  it('parses whole and fractional rupees exactly', () => {
    expect(rupeesToPaise('249')).toBe(24900);
    expect(rupeesToPaise('249.5')).toBe(24950);
    expect(rupeesToPaise('0.10')).toBe(10);
    // 0.1 + 0.2 style float drift must not leak in
    expect(rupeesToPaise('1234.99')).toBe(123499);
  });

  it('rejects malformed input', () => {
    for (const bad of ['', 'abc', '-5', '1.234', '1,000', '₹10']) {
      expect(() => rupeesToPaise(bad)).toThrow(MoneyError);
    }
  });
});

describe('arithmetic', () => {
  it('sums and multiplies integer paise', () => {
    expect(sumPaise([100, 250, 5])).toBe(355);
    expect(multiplyPaise(24900, 3)).toBe(74700);
  });

  it('refuses non-integer paise and bad quantities', () => {
    expect(() => sumPaise([1.5])).toThrow(MoneyError);
    expect(() => multiplyPaise(100, -1)).toThrow(MoneyError);
    expect(() => multiplyPaise(100, 1.5)).toThrow(MoneyError);
  });
});

describe('formatINR', () => {
  it('uses Indian digit grouping', () => {
    expect(formatINR(12345600)).toBe('₹1,23,456');
    expect(formatINR(24950)).toBe('₹249.50');
    expect(formatINR(24900, { alwaysDecimals: true })).toBe('₹249.00');
  });
});

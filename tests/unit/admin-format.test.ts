import { describe, expect, it } from 'vitest';
import { compactMoney, slugify, toCsv, toPaise, toRupees } from '@/admin/format';

describe('admin money inputs', () => {
  it('converts rupees ↔ paise exactly', () => {
    expect(toPaise('249.5')).toBe(24950);
    expect(toPaise('100')).toBe(10000);
    expect(toPaise('')).toBeNull();
    expect(() => toPaise('12.345')).toThrow();
    expect(() => toPaise('-5')).toThrow();
    expect(toRupees(24950)).toBe('249.50');
    expect(toRupees(10000)).toBe('100');
  });
  it('compacts big amounts the Indian way', () => {
    expect(compactMoney(12_50_000_00)).toBe('₹12.5L');
    expect(compactMoney(2_00_00_000_00)).toBe('₹2Cr');
  });
});

describe('slugify', () => {
  it('makes URL-safe slugs', () =>
    expect(slugify('Bhoramdev Chakki Fresh Atta — 5 kg!')).toBe(
      'bhoramdev-chakki-fresh-atta-5-kg',
    ));
});

describe('toCsv', () => {
  it('quotes and neutralises formula injection', () => {
    const csv = toCsv([{ a: 'x,y', b: '=HYPERLINK("evil")', c: 'line\nbreak' }]);
    expect(csv.split('\n')[0]).toBe('a,b,c');
    expect(csv).toContain('"x,y"');
    expect(csv).toContain(`"'=HYPERLINK(""evil"")"`);
  });
});

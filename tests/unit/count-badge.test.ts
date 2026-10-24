import { describe, expect, it } from 'vitest';
import { badgedLinkLabel, badgeLabel, badgeText } from '@/lib/count-badge';

describe('badgeText', () => {
  it('shows no badge for 0, negatives and unknown counts', () => {
    for (const n of [0, -1, null, undefined, Number.NaN, Number.POSITIVE_INFINITY])
      expect(badgeText(n)).toBeNull();
  });
  it('shows the number up to 999', () => {
    expect(badgeText(1)).toBe('1');
    expect(badgeText(9)).toBe('9');
    expect(badgeText(43)).toBe('43');
    expect(badgeText(100)).toBe('100');
    expect(badgeText(999)).toBe('999');
  });
  it('caps at 999+', () => {
    expect(badgeText(1000)).toBe('999+');
    expect(badgeText(125_000)).toBe('999+');
  });
});

describe('badgeLabel (screen readers hear "Orders, <label>")', () => {
  it('pluralises', () => {
    expect(badgeLabel(1)).toBe('1 order');
    expect(badgeLabel(9)).toBe('9 orders');
    expect(badgeLabel(999)).toBe('999 orders');
  });
  it('says "more than 999" past the cap, not "999+"', () => {
    expect(badgeLabel(1000)).toBe('more than 999 orders');
  });
  it('supports the admin wording', () => {
    expect(badgeLabel(1, ['open order', 'open orders'])).toBe('1 open order');
    expect(badgeLabel(9, ['open order', 'open orders'])).toBe('9 open orders');
  });
  it('is null exactly when there is no badge', () => {
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(null)).toBeNull();
  });
});

describe('badgedLinkLabel', () => {
  it('reads "Orders, 9 orders" with a badge and plain "Orders" without', () => {
    expect(badgedLinkLabel('Orders', 9)).toBe('Orders, 9 orders');
    expect(badgedLinkLabel('Orders', 1000)).toBe('Orders, more than 999 orders');
    expect(badgedLinkLabel('Orders', 0)).toBe('Orders');
    expect(badgedLinkLabel('Orders', null)).toBe('Orders');
  });
});

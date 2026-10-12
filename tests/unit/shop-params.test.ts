import { describe, expect, it } from 'vitest';
import { parseShopParams, shopHref } from '@/lib/catalog/params';

const parse = (qs: string) => parseShopParams(new URLSearchParams(qs));

describe('parseShopParams', () => {
  it('parses a full query', () => {
    const r = parse(
      'q=atta&category=atta-wheat-flour&min=100&max=499.50&stock=1&sort=price_asc&page=2',
    );
    expect(r).toMatchObject({
      q: 'atta',
      category: 'atta-wheat-flour',
      minPaise: 10000,
      maxPaise: 49950,
      inStock: true,
      sort: 'price_asc',
      page: 2,
    });
  });
  it('drops invalid values instead of trusting them', () => {
    const r = parse("category=Robert');DROP&min=abc&max=-5&sort=evil&page=0");
    expect(r.category).toBeUndefined();
    expect(r.minPaise).toBeUndefined();
    expect(r.maxPaise).toBeUndefined();
    expect(r.sort).toBe('featured');
    expect(r.page).toBe(1);
  });
  it('swaps an inverted price range', () => {
    const r = parse('min=500&max=100');
    expect([r.minPaise, r.maxPaise]).toEqual([10000, 50000]);
  });
  it('caps the search term length', () => {
    expect(parse(`q=${'a'.repeat(200)}`).q).toHaveLength(80);
  });
});

describe('shopHref', () => {
  it('preserves filters and replaces/removes keys', () => {
    expect(shopHref({ q: 'atta', sort: 'newest' }, { page: '3' })).toBe(
      '/shop?q=atta&sort=newest&page=3',
    );
    expect(shopHref({ q: 'atta' }, { q: null })).toBe('/shop');
    expect(shopHref({ category: 'x' }, { page: '1' })).toBe('/shop?category=x');
  });
});

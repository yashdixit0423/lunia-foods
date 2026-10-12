import { describe, expect, it } from 'vitest';
import { breadcrumbJsonLd, jsonLd, paiseToSchemaPrice, productJsonLd } from '@/lib/seo';

const base = {
  url: 'https://luniafoods.in/product/x',
  name: 'Test Atta',
  description: 'Fresh atta',
  brand: 'Bhoramdev',
  images: ['https://luniafoods.in/images/a.webp'],
  reviews: [],
};

describe('productJsonLd', () => {
  it('formats paise as a decimal INR string', () => {
    expect(paiseToSchemaPrice(24950)).toBe('249.50');
    expect(paiseToSchemaPrice(10000)).toBe('100.00');
  });

  it('emits one Offer per variant with matching price and availability', () => {
    const ld = productJsonLd({
      ...base,
      variants: [
        { sku: 'A-1KG', label: '1 kg', pricePaise: 12000, inStock: true },
        { sku: 'A-5KG', label: '5 kg', pricePaise: 55000, inStock: false },
      ],
    });
    expect(ld.offers).toEqual([
      expect.objectContaining({
        sku: 'A-1KG',
        price: '120.00',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
      }),
      expect.objectContaining({
        sku: 'A-5KG',
        price: '550.00',
        availability: 'https://schema.org/OutOfStock',
      }),
    ]);
    expect(ld.brand).toEqual({ '@type': 'Brand', name: 'Bhoramdev' });
  });

  it('never invents a rating: aggregateRating only with real reviews', () => {
    const v = [{ sku: 'A', label: '1 kg', pricePaise: 100, inStock: true }];
    expect(productJsonLd({ ...base, variants: v })).not.toHaveProperty('aggregateRating');
    const rated = productJsonLd({ ...base, variants: v, reviews: [{ rating: 5 }, { rating: 4 }] });
    expect(rated.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: '4.5',
      reviewCount: 2,
    });
  });
});

describe('breadcrumbJsonLd / jsonLd', () => {
  it('numbers positions from 1', () => {
    const ld = breadcrumbJsonLd([
      { name: 'Home', url: 'https://x/' },
      { name: 'Shop', url: 'https://x/shop' },
    ]) as { itemListElement: { position: number }[] };
    expect(ld.itemListElement.map((i) => i.position)).toEqual([1, 2]);
  });
  it('escapes < so JSON-LD cannot close the script tag', () => {
    expect(jsonLd({ name: '</script><script>alert(1)</script>' })).not.toContain('</script>');
  });
});

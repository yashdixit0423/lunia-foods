import { describe, expect, it } from 'vitest';
import { isoMinutes, recipeJsonLd, robotsTxt, sitemapXml, websiteJsonLd } from '@/lib/seo';

const site = new URL('https://luniafoods.in');

describe('sitemapXml', () => {
  it('lists absolute URLs with lastmod dates, escaped and de-duplicated', () => {
    const xml = sitemapXml(
      [
        { path: '/' },
        { path: '/product/atta', lastmod: '2026-10-01T10:00:00Z' },
        { path: '/product/atta' },
        { path: '/shop?a=1&b=2' },
      ],
      site,
    );
    expect(xml).toContain(
      '<loc>https://luniafoods.in/product/atta</loc><lastmod>2026-10-01</lastmod>',
    );
    expect(xml.match(/product\/atta/g)).toHaveLength(1);
    expect(xml).toContain('a=1&amp;b=2');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it('never lists private paths', () => {
    const xml = sitemapXml(
      [
        '/admin',
        '/admin/orders',
        '/account/orders',
        '/cart',
        '/checkout',
        '/api/quote',
        '/track-order',
        '/shop',
      ].map((path) => ({ path })),
      site,
    );
    expect([...xml.matchAll(/<loc>([^<]+)</g)].map((m) => m[1])).toEqual([
      'https://luniafoods.in/shop',
    ]);
  });

  it('does not treat lookalike paths as private', () => {
    expect(sitemapXml([{ path: '/cartography' }], site)).toContain('/cartography');
  });
});

describe('robotsTxt', () => {
  it('blocks everything unless the deployment is production', () => {
    expect(robotsTxt(site, false)).toBe('User-agent: *\nDisallow: /\n');
  });
  it('production: disallows private areas and points to the sitemap', () => {
    const txt = robotsTxt(site, true);
    expect(txt).toContain('Disallow: /admin');
    expect(txt).toContain('Disallow: /checkout');
    expect(txt).not.toMatch(/^Disallow: \/$/m);
    expect(txt).toContain('Sitemap: https://luniafoods.in/sitemap.xml');
  });
});

describe('recipe & website JSON-LD', () => {
  it('only includes fields we actually have', () => {
    const ld = recipeJsonLd({
      url: 'https://luniafoods.in/recipes/roti',
      name: 'Soft rotis',
      description: null,
      image: null,
      prepMinutes: 10,
      cookMinutes: null,
      servings: null,
      ingredients: ['2 cups atta', 'water'],
      steps: ['Knead', 'Roll', 'Cook'],
      datePublished: '2026-10-01T08:00:00Z',
    });
    expect(ld).toMatchObject({
      '@type': 'Recipe',
      prepTime: 'PT10M',
      datePublished: '2026-10-01',
      recipeIngredient: ['2 cups atta', 'water'],
    });
    expect(ld).not.toHaveProperty('cookTime');
    expect(ld).not.toHaveProperty('totalTime');
    expect(ld).not.toHaveProperty('aggregateRating');
    expect(ld).not.toHaveProperty('nutrition');
    expect((ld.recipeInstructions as unknown[]).length).toBe(3);
  });
  it('isoMinutes', () => {
    expect(isoMinutes(45)).toBe('PT45M');
    expect(isoMinutes(-3)).toBe('PT0M');
  });
  it('website search action points at /shop?q=', () => {
    expect(JSON.stringify(websiteJsonLd(site))).toContain(
      'https://luniafoods.in/shop?q={search_term_string}',
    );
  });
});

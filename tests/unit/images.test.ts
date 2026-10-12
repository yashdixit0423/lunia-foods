import { describe, expect, it } from 'vitest';
import images from '@/data/images.json';
import { EXCLUDED_SOURCES } from '../../scripts/image-sources.mjs';

type Entry = (typeof images)[keyof typeof images];
const entries = Object.entries(images) as [string, Entry][];

describe('optimised image set', () => {
  it('never includes an excluded reference image', () => {
    const excluded = EXCLUDED_SOURCES.map((e) => e.file);
    for (const [, img] of entries) {
      for (const file of excluded) expect(img.source).not.toContain(file);
    }
  });

  it('keeps every WebP variant up to 1600 px within the 150 KB budget', () => {
    for (const [slug, img] of entries) {
      for (const v of img.variants) {
        expect(v.webpBytes, `${slug} @${v.width}`).toBeLessThanOrEqual(150 * 1024);
      }
    }
  });

  it('records intrinsic dimensions for every variant', () => {
    for (const [, img] of entries) {
      expect(img.variants.length).toBeGreaterThan(0);
      for (const v of img.variants) {
        expect(Number.isInteger(v.width) && Number.isInteger(v.height)).toBe(true);
        expect(v.height).toBeGreaterThan(0);
      }
    }
  });
});

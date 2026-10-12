import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/auth';

describe('safeNext', () => {
  it('allows same-site paths', () => {
    expect(safeNext('/checkout')).toBe('/checkout');
    expect(safeNext('/account/orders?x=1')).toBe('/account/orders?x=1');
  });
  it('blocks open redirects', () => {
    for (const bad of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      '',
      null,
      undefined,
    ]) {
      expect(safeNext(bad)).toBe('/account');
    }
  });
});

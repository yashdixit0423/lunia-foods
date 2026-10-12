import { expect, test } from '@playwright/test';
import { adminClient, FIX } from './fixtures';

// *.serial.spec.ts files mutate shared site settings. They run in their own
// Playwright project AFTER the parallel projects finish (see playwright.config.ts),
// so no other test can observe the temporary state.
const PRODUCT = `/product/${FIX.product.slug}`;

test.describe('fallback without a valid number', () => {
  test('every WhatsApp entry point disappears; the contact form remains', async ({ page }) => {
    const db = adminClient();
    const { data } = await db.from('site_settings').select('value').eq('key', 'whatsapp').single();
    const original = data?.value as Record<string, unknown>;
    await db
      .from('site_settings')
      .update({ value: { ...original, phone: '' } })
      .eq('key', 'whatsapp');
    try {
      for (const route of ['/', PRODUCT, '/contact']) {
        await page.goto(route);
        await expect(page.locator('a[data-wa-context]')).toHaveCount(0);
      }
      await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Need a little help choosing?' })).toHaveCount(
        0,
      );
    } finally {
      await db
        .from('site_settings')
        .update({ value: original as never })
        .eq('key', 'whatsapp');
    }
  });
});

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { adminClient, E2E_EMAIL_DOMAIN, FIX } from './fixtures';

const PRODUCT = `/product/${FIX.product.slug}`;
const textOf = (href: string | null) => new URL(href ?? 'https://x').searchParams.get('text') ?? '';

async function variantId(sku: string) {
  const { data } = await adminClient()
    .from('product_variants')
    .select('id')
    .eq('sku', sku)
    .single();
  return data?.id as string;
}

const WA = /^https:\/\/wa\.me\/919424130839\?text=/; // business number, demo mode off

test.describe('WhatsApp (business number)', () => {
  test('floating button: labelled, real wa.me link, tracked, opens WhatsApp in a new tab', async ({
    page,
    context,
  }) => {
    // Never reach the real WhatsApp from tests.
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ status: 200, body: 'ok' }));
    await page.goto('/');
    const fab = page.getByRole('link', { name: 'Chat with Lunia Foods on WhatsApp' });
    await expect(fab).toBeVisible();
    const href = await fab.getAttribute('href');
    expect(href).toMatch(WA);
    expect(textOf(href)).toBe('Hello Lunia Foods, I have a question.');
    await expect(page.locator('[data-wa-demo]')).toHaveCount(0); // no demo preview dialog

    const [popup] = await Promise.all([page.waitForEvent('popup'), fab.click()]);
    expect(popup.url()).toMatch(WA);
    await popup.close();
    const events = await page.evaluate(
      () => (window.lfEvents ?? []) as { event: string; context?: string }[],
    );
    expect(events).toContainEqual({ event: 'whatsapp_click', context: 'floating' });
  });

  test('product and bag links open the business number with the message encoded (Hindi intact)', async ({
    page,
    context,
  }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ status: 200, body: 'ok' }));
    // Product link
    await page.goto(PRODUCT);
    const link = page.getByRole('link', { name: 'Enquire on WhatsApp' });
    const href = (await link.getAttribute('href')) ?? '';
    expect(href).toMatch(WA);
    expect(href).not.toMatch(/ /); // fully percent-encoded
    const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    expect(decodeURIComponent(new URL(popup.url()).searchParams.get('text') ?? '')).toContain(
      `${FIX.product.name} (1 kg)`,
    );
    await popup.close();

    // Bag link, with a Hindi product name round-tripping through the URL. A dedicated product
    // (e2e- slug, removed by fixture clean-up) so shared fixtures aren't touched mid-run.
    const db = adminClient();
    const hindi = 'चक्की आटा';
    const slug = `e2e-hindi-${Date.now()}-${test.info().project.name}`;
    const { data: cat } = await db
      .from('categories')
      .select('id')
      .eq('slug', FIX.category.slug)
      .single();
    const { data: prod, error: pErr } = await db
      .from('products')
      .insert({
        slug,
        name: `Hindi Test ${hindi}`,
        category_id: cat?.id ?? null,
        status: 'published',
        data_verified: true,
      })
      .select('id')
      .single();
    if (pErr) throw pErr;
    const { data: variant, error: vErr } = await db
      .from('product_variants')
      .insert({
        product_id: prod.id,
        sku: `E2E-HI-${Date.now() % 1e8}`,
        label: '1 kg',
        price_paise: 10000,
        gst_rate_bp: 500,
      })
      .select('id')
      .single();
    if (vErr) throw vErr;
    await db.from('inventory').insert({ variant_id: variant.id, on_hand: 10 });
    try {
      await page.evaluate(
        (v) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: v, qty: 1 }])),
        variant.id,
      );
      await page.goto('/cart');
      const bag = page.getByRole('link', { name: 'Ask about these items on WhatsApp' });
      await expect(bag).toHaveAttribute('href', WA);
      const bagHref = (await bag.getAttribute('href')) ?? '';
      expect(bagHref).toContain(encodeURIComponent(hindi)); // UTF-8 percent-encoded
      expect(textOf(bagHref)).toContain(`Hindi Test ${hindi} (1 kg) × 1`); // decodes back exactly
      const [popup] = await Promise.all([page.waitForEvent('popup'), bag.click()]);
      expect(popup.url()).toMatch(WA);
      expect(new URL(popup.url()).searchParams.get('text')).toContain(hindi);
      await popup.close();
    } finally {
      await db.from('products').delete().eq('id', prod.id);
    }
  });

  test('homepage banner renders with the number configured', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Need a little help choosing?' }),
    ).toBeAttached();
    await expect(page.getByRole('link', { name: 'Chat with Us on WhatsApp' })).toHaveAttribute(
      'data-wa-context',
      'banner',
    );
  });

  test('product enquiry names the product, pack size and page — never a price — and follows the selected size', async ({
    page,
  }) => {
    await page.goto(PRODUCT);
    const link = page.getByRole('link', { name: 'Enquire on WhatsApp' });
    let msg = textOf(await link.getAttribute('href'));
    expect(msg).toContain(`${FIX.product.name} (1 kg)`);
    expect(msg).toMatch(new RegExp(`https?://[^\\s]+${PRODUCT}`));
    expect(msg).not.toMatch(/₹|price|stock/i);

    await page.getByRole('radio', { name: /^5 kg/ }).check();
    msg = textOf(await link.getAttribute('href'));
    expect(msg).toContain(`${FIX.product.name} (5 kg)`);
  });

  test('bag enquiry lists items and says it is not a confirmed order', async ({ page }) => {
    await page.goto('/');
    const id = await variantId(FIX.skuIn);
    await page.evaluate(
      (v) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: v, qty: 2 }])),
      id,
    );
    await page.goto('/cart');
    const link = page.getByRole('link', { name: 'Ask about these items on WhatsApp' });
    await expect(link).toBeVisible();
    const msg = textOf(await link.getAttribute('href'));
    expect(msg).toContain(`• ${FIX.product.name} (1 kg) × 2`);
    expect(msg).toContain('This is an enquiry, not a confirmed order; stock is not reserved.');
    await expect(link).toHaveAttribute('data-wa-context', 'cart');
  });

  test('floating button is hidden on /cart and /checkout (never over the main CTAs)', async ({
    page,
  }) => {
    for (const route of ['/cart', '/checkout']) {
      await page.goto(route);
      await expect(
        page.getByRole('link', { name: 'Chat with Lunia Foods on WhatsApp' }),
      ).toHaveCount(0);
    }
  });

  test('at 360px the floating button does not cover the product CTAs or the footer’s last line', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(PRODUCT);
    const fab = page.getByRole('link', { name: 'Chat with Lunia Foods on WhatsApp' });
    for (const name of ['Add to bag', 'Buy now', 'Enquire on WhatsApp']) {
      const target = page.getByRole(name === 'Enquire on WhatsApp' ? 'link' : 'button', { name });
      await target.scrollIntoViewIfNeeded();
      const [a, b] = [await fab.boundingBox(), await target.boundingBox()];
      if (!a || !b) throw new Error('missing box');
      // The CTA must stay clickable: its centre may never sit under the floating button.
      const centreCovered =
        b.x + b.width / 2 > a.x &&
        b.x + b.width / 2 < a.x + a.width &&
        b.y + b.height / 2 > a.y &&
        b.y + b.height / 2 < a.y + a.height;
      expect(centreCovered, `${name} centre covered`).toBe(false);
    }
    await page.locator('.footer-legal p').last().scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const [fabBox, last] = [
      await fab.boundingBox(),
      await page.locator('.footer-legal p').last().boundingBox(),
    ];
    if (!fabBox || !last) throw new Error('missing box');
    expect(last.y + last.height <= fabBox.y || last.x + last.width <= fabBox.x).toBe(true);
  });

  test('order page enquiry carries only reference and status', async ({ page }) => {
    const id = await variantId(FIX.skuIn);
    await page.goto('/');
    await page.evaluate(
      (v) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: v, qty: 1 }])),
      id,
    );
    await page.goto('/checkout');
    await page.getByLabel('Email').fill(`wa-${Date.now()}@${E2E_EMAIL_DOMAIN}`);
    await page.getByLabel('Mobile number').fill('9876543210');
    await page.getByLabel('Full name').fill('WA Tester');
    await page.getByLabel('House / flat, street').fill('12 Test Road');
    await page.getByLabel('City / town').fill('Raipur');
    await page.getByLabel('State', { exact: true }).selectOption('CG');
    await page.getByRole('textbox', { name: 'PIN code' }).fill('492001');
    await expect(page.getByTestId('ck-total')).toHaveText('₹170');
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page).toHaveURL(/order-confirmation/);
    const ref = (await page.locator('.od-meta dd').first().textContent())?.trim() ?? '';
    const link = page.getByRole('link', { name: 'Questions? Chat on WhatsApp' });
    const msg = textOf(await link.getAttribute('href'));
    expect(msg).toBe(
      `Hello Lunia Foods, I have a question about my order ${ref} (status: placed (cash on delivery)).`,
    );
    expect(msg).not.toMatch(/Raipur|12 Test Road|@/); // no address or email in the message
  });

  test('contact page offers WhatsApp alongside the form; axe clean with the dark banner', async ({
    page,
  }) => {
    await page.goto('/contact');
    await expect(page.getByRole('heading', { name: 'Chat on WhatsApp' })).toBeVisible();
    await expect(page.locator('.contact-wa').getByText('+91 94241 30839')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
    for (const route of ['/', '/contact', PRODUCT]) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      );
      expect(
        serious.map(
          (v) => `${route} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    }
  });
});

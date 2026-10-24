import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Page } from '@playwright/test';
import { adminClient, E2E_EMAIL_DOMAIN, FIX, readUsers } from './fixtures';
import { collectConsoleErrors, hasHorizontalOverflow } from './helpers';

const PUBLIC_ROUTES = [
  '/',
  '/shop',
  `/category/${FIX.category.slug}`,
  `/product/${FIX.product.slug}`,
  '/our-story',
  '/contact',
  '/cart',
  '/checkout',
  '/track-order',
  '/policies/privacy',
  '/account/sign-in',
];

/** Records CSP violations from the very first byte of the page. */
async function watchCsp(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  return () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
}

/** Never let tests reach Google or Meta; record what would have been requested. */
async function stubVendors(page: Page): Promise<string[]> {
  const hits: string[] = [];
  await page.route(/googletagmanager\.com|google-analytics\.com|facebook\.(net|com)/, (route) => {
    hits.push(new URL(route.request().url()).hostname);
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  return hits;
}

test.describe('every public page: accessibility, CSP, console, headers', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route}`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const csp = await watchCsp(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await page.waitForLoadState('networkidle');

      const h = res?.headers() ?? {};
      expect(h['x-content-type-options']).toBe('nosniff');
      expect(h['x-frame-options']).toBe('DENY');
      expect(h['strict-transport-security']).toContain('max-age=');
      expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(h['permissions-policy']).toContain('camera=()');
      // Not a production deployment → never indexable.
      expect(h['x-robots-tag']).toContain('noindex');

      const policy = h['content-security-policy'] ?? '';
      expect(policy).toMatch(/script-src 'self'[^;]*'sha256-/);
      expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
      expect(policy).toContain("object-src 'none'");
      expect(policy).toContain("frame-ancestors 'none'");

      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(
        axe.violations
          .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
      expect(await csp()).toEqual([]);
      expect(errors).toEqual([]);
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  }
});

test.describe('SEO', () => {
  test('robots.txt blocks everything on non-production deployments', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    expect(await res.text()).toBe('User-agent: *\nDisallow: /\n');
  });

  test('sitemap lists published content only', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.headers()['content-type']).toContain('application/xml');
    const xml = await res.text();
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset /);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] ?? '').pathname);
    expect(locs).toEqual(expect.arrayContaining(['/', '/shop', '/our-story', '/contact']));
    expect(locs).toContain(`/product/${FIX.product.slug}`);
    expect(locs).toContain(`/category/${FIX.category.slug}`);
    expect(locs.filter((l) => /^\/(admin|account|cart|checkout|api|track-order)/.test(l))).toEqual(
      [],
    );
    // Seed products are unverified drafts: they must never be listed.
    const { data: drafts } = await adminClient()
      .from('products')
      .select('slug')
      .neq('status', 'published');
    for (const d of drafts ?? []) expect(locs).not.toContain(`/product/${d.slug}`);
    expect(new Set(locs).size).toBe(locs.length);
  });

  test('structured data: Organization + WebSite on home; Product + BreadcrumbList on product pages', async ({
    page,
  }) => {
    const ld = async () =>
      (await page.locator('script[type="application/ld+json"]').allTextContents()).map(
        (t) => JSON.parse(t) as Record<string, unknown>,
      );
    await page.goto('/');
    expect((await ld()).map((d) => d['@type'])).toEqual(['Organization', 'WebSite']);

    await page.goto(`/product/${FIX.product.slug}`);
    const data = await ld();
    const product = data.find((d) => d['@type'] === 'Product');
    expect(product).toBeTruthy();
    expect(data.some((d) => d['@type'] === 'BreadcrumbList')).toBe(true);
    // Offers mirror the page; INR decimal strings from paise.
    expect(JSON.stringify(product?.offers)).toMatch(/"priceCurrency":"INR"/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /^https?:\/\//,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`/product/${FIX.product.slug}$`),
    );
  });

  test('private pages are noindex', async ({ page }) => {
    for (const route of ['/cart', '/checkout', '/track-order', '/account/sign-in']) {
      await page.goto(route);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    }
  });
});

test.describe('analytics consent', () => {
  test('nothing loads before consent; Decline keeps it that way; preferences can be reopened', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('cleared')) {
        localStorage.removeItem('lf-consent-v1');
        sessionStorage.setItem('cleared', '1');
      }
    });
    const hits = await stubVendors(page);
    await page.goto(`/product/${FIX.product.slug}`);
    const banner = page.getByRole('region', { name: 'Allow analytics cookies?' });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole('button', { name: 'Decline' })).toBeVisible();
    await expect(banner.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/policies/privacy',
    );
    // The event is recorded locally but nothing is sent anywhere.
    expect(await page.evaluate(() => window.lfEvents?.map((e) => e.event))).toContain(
      'product_view',
    );
    await banner.getByRole('button', { name: 'Decline' }).click();
    await expect(banner).toBeHidden();
    await page.reload();
    await expect(banner).toBeHidden();
    await page.waitForLoadState('networkidle');
    expect(hits).toEqual([]);

    await page.getByRole('button', { name: 'Cookie preferences' }).click();
    await expect(banner).toBeVisible();
    await expect(banner.getByRole('button', { name: 'Decline' })).toBeFocused();
  });

  test('Allow loads GA4 + Pixel and forwards the events buffered on this page', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('cleared')) {
        localStorage.removeItem('lf-consent-v1');
        sessionStorage.setItem('cleared', '1');
      }
    });
    const hits = await stubVendors(page);
    await page.goto(`/product/${FIX.product.slug}`);
    expect(hits).toEqual([]);
    await page.getByRole('button', { name: 'Allow analytics' }).click();
    await expect
      .poll(() => [...new Set(hits)].sort())
      .toEqual(['connect.facebook.net', 'www.googletagmanager.com']);
    const sent = await page.evaluate(() => ({
      ga: (window.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>)),
      fb: (window.fbq?.queue ?? []) as unknown[][],
    }));
    expect(sent.ga).toContainEqual(['config', 'G-E2ETEST000']);
    expect(sent.ga.some((a) => a[0] === 'event' && a[1] === 'view_item')).toBe(true);
    expect(sent.fb.some((a) => a[0] === 'track' && a[1] === 'ViewContent')).toBe(true);

    // Consent persists: next page loads vendors immediately.
    hits.length = 0;
    await page.goto('/shop');
    await expect.poll(() => hits.length).toBeGreaterThan(0);
  });
});

test.describe('commerce events', () => {
  test('product_view, add_to_cart, remove_from_cart, begin_checkout, search', async ({ page }) => {
    await page.goto(`/product/${FIX.product.slug}`);
    await page.getByRole('button', { name: 'Add to bag' }).click();
    const events = await page.evaluate(() => window.lfEvents ?? []);
    expect(events.map((e) => e.event)).toEqual(['product_view', 'add_to_cart']);
    expect(events[1]).toMatchObject({
      currency: 'INR',
      value: 120,
      items: [{ item_id: FIX.skuIn, item_name: FIX.product.name, price: 120, quantity: 1 }],
    });

    await page.goto('/checkout');
    await expect
      .poll(() => page.evaluate(() => window.lfEvents?.map((e) => e.event)))
      .toEqual(['begin_checkout']);

    await page.goto('/cart');
    await page.getByRole('button', { name: `Remove ${FIX.product.name}` }).click();
    expect(await page.evaluate(() => window.lfEvents?.map((e) => e.event))).toEqual([
      'remove_from_cart',
    ]);

    await page.goto('/shop?q=atta');
    expect(await page.evaluate(() => window.lfEvents)).toEqual([
      { event: 'search', search_term: 'atta' },
    ]);
  });

  test('purchase fires only once the order is paid, and only once per order', async ({ page }) => {
    const { data: v } = await adminClient()
      .from('product_variants')
      .select('id')
      .eq('sku', FIX.skuIn)
      .single();
    await page.goto('/');
    await page.evaluate(
      (id) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: id, qty: 1 }])),
      v?.id,
    );
    await page.goto('/checkout');
    await page.getByLabel('Email').fill(`purchase-${Date.now()}@${E2E_EMAIL_DOMAIN}`);
    await page.getByLabel('Mobile number').fill('9876543210');
    await page.getByLabel('Full name').fill('Purchase Event');
    await page.getByLabel('House / flat, street').fill('1 Event Lane');
    await page.getByLabel('City / town').fill('Raipur');
    await page.getByLabel('State', { exact: true }).selectOption('CG');
    await page.getByRole('textbox', { name: 'PIN code' }).fill('492001');
    await expect(page.getByTestId('ck-total')).toHaveText('₹170');
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page).toHaveURL(/order-confirmation/);
    const ref = new URL(page.url()).pathname.split('/').pop() ?? '';

    // COD, unpaid → no purchase event.
    expect(await page.evaluate(() => window.lfEvents?.map((e) => e.event) ?? [])).not.toContain(
      'purchase',
    );

    // An admin records the cash (the real path), then the customer revisits the page.
    const url = process.env.PUBLIC_SUPABASE_URL ?? '';
    const anon = process.env.PUBLIC_SUPABASE_ANON_KEY ?? '';
    const admin = createClient(url, anon, { auth: { persistSession: false } });
    const { email, password } = readUsers().admin;
    expect((await admin.auth.signInWithPassword({ email, password })).error).toBeNull();
    const { data: order } = await adminClient()
      .from('orders')
      .select('id')
      .eq('reference', ref)
      .single();
    const { error } = await admin.rpc('admin_mark_paid_offline', {
      p_order: order?.id,
      p_reason: 'E2E cash received',
    });
    expect(error).toBeNull();

    await page.reload();
    const purchase = await page.evaluate(() =>
      window.lfEvents?.find((e) => e.event === 'purchase'),
    );
    expect(purchase).toMatchObject({
      transaction_id: ref,
      currency: 'INR',
      value: 120,
      shipping: 50,
      items: [{ item_id: FIX.skuIn, quantity: 1 }],
    });
    await page.reload();
    expect(await page.evaluate(() => window.lfEvents?.map((e) => e.event) ?? [])).not.toContain(
      'purchase',
    );
  });
});

test.describe('links', () => {
  test('no broken internal links (crawl from home, nav, sitemap)', async ({ request }) => {
    test.skip(test.info().project.name !== 'desktop', 'one crawl is enough');
    test.setTimeout(120_000);
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const queue = new Set<string>([
      '/',
      ...[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] ?? '').pathname),
    ]);
    const checked = new Map<string, number>();
    for (const path of queue) {
      if (checked.size >= 150) break;
      const res = await request.get(path, { maxRedirects: 5 });
      checked.set(path, res.status());
      if (!(res.headers()['content-type'] ?? '').includes('text/html') || res.status() >= 400)
        continue;
      const html = await res.text();
      const hrefs = [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) =>
        (m[1] ?? '').replace(/&amp;/g, '&'),
      );
      for (const h of hrefs) {
        if (!h.startsWith('/') || h.startsWith('//')) continue;
        const clean = h.split('#')[0] ?? '';
        if (clean && !clean.startsWith('/admin')) queue.add(clean);
      }
    }
    const broken = [...checked].filter(([, s]) => s >= 400);
    expect(broken).toEqual([]);
    expect(checked.size).toBeGreaterThan(10);
  });
});

test.describe('keyboard-only journeys', () => {
  test('variant selector (arrows) → Add to bag (Enter) → cart drawer traps focus, Escape returns it', async ({
    page,
  }) => {
    test.skip(test.info().project.name !== 'desktop', 'physical keyboard journey');
    await page.goto(`/product/${FIX.product.slug}`);
    const first = page.getByRole('radio', { name: /1 kg/ });
    await first.focus();
    await page.keyboard.press('ArrowRight');
    const second = page.getByRole('radio', { name: /5 kg/ });
    await expect(second).toBeFocused();
    await expect(second).toBeChecked();
    const add = page.getByRole('button', { name: 'Add to bag' });
    await expect(add).toBeDisabled(); // 5 kg fixture is out of stock
    await expect(page.locator('[data-variant-panel]:visible')).toContainText('Out of stock');
    await page.keyboard.press('ArrowLeft');
    await expect(first).toBeChecked();

    await add.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: /bag/i });
    await expect(drawer).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(document.activeElement?.closest('[data-cart-drawer]'))),
      )
      .toBe(true);
    // Modal (showModal): the page behind is inert. Chromium may let Tab step out to the browser's
    // own UI after the last control (activeElement = body) — allowed; landing on page content isn't.
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => {
          const el = document.activeElement;
          return !el || el === document.body || Boolean(el.closest('[data-cart-drawer]'));
        }),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(add).toBeFocused();
  });

  test('checkout: submitting with errors moves focus to the first invalid field and explains it', async ({
    page,
  }) => {
    test.skip(test.info().project.name !== 'desktop', 'physical keyboard journey');
    const { data: v } = await adminClient()
      .from('product_variants')
      .select('id')
      .eq('sku', FIX.skuIn)
      .single();
    await page.goto('/');
    await page.evaluate(
      (id) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: id, qty: 1 }])),
      v?.id,
    );
    await page.goto('/checkout');
    await page.getByRole('button', { name: 'Place order' }).focus();
    await page.keyboard.press('Enter');
    const email = page.getByLabel('Email');
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    const describedBy = (await email.getAttribute('aria-describedby')) ?? '';
    expect(describedBy).not.toBe('');
    const message = page.locator(`[id="${describedBy.split(' ').pop()}"]`);
    await expect(message).not.toBeEmpty();
    await expect(page).toHaveURL(/\/checkout$/);
  });
});

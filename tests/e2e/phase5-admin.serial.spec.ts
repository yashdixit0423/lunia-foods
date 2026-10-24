import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { adminClient, E2E_EMAIL_DOMAIN, FIX, readUsers } from './fixtures';

// Admin flows change shared data (publishing products, settings), so this file runs in
// the serial project after the parallel suites (see playwright.config.ts).
test.describe.configure({ mode: 'serial' });

async function signIn(page: Page, who: 'admin' | 'staff' | 'customer') {
  const u = readUsers()[who];
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Click "Save product" and wait for the server round-trip (toasts from earlier saves linger). */
async function saveProduct(page: Page) {
  const done = page.waitForResponse(
    (r) => r.url().includes('/rpc/admin_save_product') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Save product' }).click();
  expect((await done).ok()).toBe(true);
}

test.describe('access control', () => {
  test('anonymous visitors are sent to the admin sign-in; there is no sign-up', async ({
    page,
  }) => {
    await page.goto('/admin/orders');
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Forders/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText(/sign.?up/i).first()).toHaveText(/There is no sign-up here/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('a customer account gets no admin access', async ({ page }) => {
    await signIn(page, 'customer');
    await expect(page.getByRole('alert')).toHaveText(/doesn’t have admin access/);
  });

  test('wrong password is refused', async ({ page }) => {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(readUsers().admin.email);
    await page.getByLabel('Password').fill('definitely-not-it');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText(/incorrect/);
  });

  test('staff see orders but not catalogue or money controls', async ({ page }) => {
    await signIn(page, 'staff');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(
      page
        .getByRole('complementary', { name: 'Admin navigation' })
        .getByRole('link', { name: /^Orders(,|$)/ }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Products', exact: true })).toHaveCount(0);
    await page.goto('/admin/products');
    await expect(page.getByRole('heading', { name: 'Admins only' })).toBeVisible();
  });
});

test.describe('admin workflows', () => {
  test('create → verify → publish a product; it appears on the storefront; price edits show live', async ({
    page,
    browser,
  }) => {
    await signIn(page, 'admin');
    await page.getByRole('link', { name: 'Products', exact: true }).click();
    await page.getByRole('link', { name: 'New product', exact: true }).click();
    await page.getByLabel('Name', { exact: true }).fill('Admin Flow Atta');
    await expect(page.getByLabel('URL slug')).toHaveValue('admin-flow-atta');
    await page.getByLabel('URL slug').fill('e2e-admin-flow-atta');
    await page.getByLabel('Category').selectOption({ label: FIX.category.name });
    await page.getByLabel('Short description').fill('Created by the admin E2E test.');
    await page.getByLabel('Label').fill('2 kg');
    await page.getByLabel('SKU').fill('e2e-admin-2kg');
    await page.getByLabel('Price (₹)').fill('210');
    await page.getByLabel('MRP (₹, optional)').fill('200');
    await page.getByLabel('Stock on hand').fill('12');
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText('Must be ≥ price')).toBeVisible(); // client validation: MRP < price
    await page.getByLabel('MRP (₹, optional)').fill('225');

    // Publishing is impossible until data is verified.
    await expect(page.getByRole('radio', { name: 'published' })).toBeDisabled();
    await page.getByRole('button', { name: 'Save product' }).click();
    await expect(page.getByText('Product saved.')).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}$/);

    // Not visible to customers while draft.
    const anon = await browser.newPage();
    expect((await anon.goto('/product/e2e-admin-flow-atta'))?.status()).toBe(404);

    await page.getByLabel(/Data verified/).check();
    await page.getByRole('radio', { name: 'published' }).check();
    await saveProduct(page);

    await anon.goto('/product/e2e-admin-flow-atta');
    await expect(anon.getByRole('heading', { name: 'Admin Flow Atta', level: 1 })).toBeVisible();
    await expect(anon.locator('[data-variant-panel]:visible .price-now')).toHaveText('₹210');

    // Price edit persists and shows on the storefront (SSR, no rebuild).
    await page.getByLabel('Price (₹)').fill('199.50');
    await saveProduct(page);
    await anon.reload();
    await expect(anon.locator('[data-variant-panel]:visible .price-now')).toHaveText('₹199.50');
    await anon.close();

    // Audited with actor + before/after.
    const { data } = await adminClient()
      .from('audit_logs')
      .select('actor_email, before, after')
      .eq('entity', 'product_variants')
      .order('id', { ascending: false })
      .limit(1)
      .single();
    expect(data?.actor_email).toBe(readUsers().admin.email);
    expect((data?.after as { price_paise: number }).price_paise).toBe(19950);
    expect((data?.before as { price_paise: number }).price_paise).toBe(21000);
  });

  test('order fulfilment end to end: customer COD order → processing → packed → shipped → delivered; cash recorded', async ({
    page,
    browser,
  }) => {
    // Customer places a COD order on the storefront.
    const shopper = await browser.newPage();
    const { data: v } = await adminClient()
      .from('product_variants')
      .select('id')
      .eq('sku', FIX.skuIn)
      .single();
    await shopper.goto('/');
    await shopper.evaluate(
      (id) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: id, qty: 1 }])),
      v?.id,
    );
    await shopper.goto('/checkout');
    const email = `admin-flow-${Date.now()}@${E2E_EMAIL_DOMAIN}`;
    await shopper.getByLabel('Email').fill(email);
    await shopper.getByLabel('Mobile number').fill('9876543210');
    await shopper.getByLabel('Full name').fill('Fulfil Tester');
    await shopper.getByLabel('House / flat, street').fill('12 Test Road');
    await shopper.getByLabel('City / town').fill('Raipur');
    await shopper.getByLabel('State', { exact: true }).selectOption('CG');
    await shopper.getByRole('textbox', { name: 'PIN code' }).fill('492001');
    await expect(shopper.getByTestId('ck-total')).toHaveText('₹170');
    await shopper.getByRole('button', { name: 'Place order' }).click();
    await expect(shopper).toHaveURL(/order-confirmation/);
    const ref = (await shopper.locator('.od-meta dd').first().textContent())?.trim() ?? '';

    await signIn(page, 'admin');
    await page
      .getByRole('complementary', { name: 'Admin navigation' })
      .getByRole('link', { name: /^Orders(,|$)/ })
      .click();
    await page.getByLabel('Search').fill(ref);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('link', { name: ref }).click();
    await expect(page.getByRole('heading', { name: `Order ${ref}` })).toBeVisible();

    for (const step of ['Start processing', 'Mark packed']) {
      await page.getByRole('button', { name: step }).click();
      await expect(page.getByText('Order updated.').last()).toBeVisible();
    }
    await page.getByLabel('Tracking reference (optional)').fill('DTDC-E2E-123');
    await page.getByRole('button', { name: 'Mark shipped' }).click();
    await expect(page.getByText('Tracking DTDC-E2E-123')).toBeVisible();

    // Manual paid needs a reason (dialog), then records it.
    await page.getByRole('button', { name: 'Mark cash received' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Mark paid' })).toBeDisabled();
    await dialog.getByLabel('How was the payment received?').fill('Cash collected by courier');
    await dialog.getByRole('button', { name: 'Mark paid' }).click();
    await expect(page.locator('.ad-page-head .ad-badge', { hasText: /^paid$/ })).toBeVisible();

    await page.getByRole('button', { name: 'Mark delivered' }).click();
    await expect(page.getByText('Order updated.').last()).toBeVisible();

    // The customer's tracking page reflects it.
    await shopper.goto('/track-order');
    await shopper.getByLabel('Order reference').fill(ref);
    await shopper.getByLabel('Email or mobile number').fill(email);
    await shopper.getByRole('button', { name: 'Find my order' }).click();
    await expect(shopper.getByText('Delivered').first()).toBeVisible();
    await expect(shopper.getByText(/Tracking DTDC-E2E-123/)).toBeVisible();
    await shopper.close();
  });

  test('coupon created in admin works in the bag; settings edits reach the storefront', async ({
    page,
    browser,
  }) => {
    await signIn(page, 'admin');
    await page.getByRole('link', { name: 'Coupons', exact: true }).click();
    await page.getByRole('button', { name: 'New coupon' }).click();
    await page.getByLabel('Code').fill('E2EADMIN20');
    await page.getByLabel('Percent off').fill('20');
    await page.getByLabel('Maximum discount (₹)').fill('30');
    await page.getByRole('button', { name: 'Save coupon' }).click();
    await expect(page.getByText(/Coupon saved/)).toBeVisible();

    await page.getByRole('link', { name: 'Site content & settings', exact: true }).click();
    const section = page.locator('#set-announcement');
    await section.getByLabel('Text').fill('E2E announcement from the admin');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/Announcement strip saved/)).toBeVisible();

    const shopper = await browser.newPage();
    await shopper.goto('/');
    await expect(shopper.getByText('E2E announcement from the admin')).toBeVisible();
    const { data: v } = await adminClient()
      .from('product_variants')
      .select('id')
      .eq('sku', FIX.skuIn)
      .single();
    await shopper.evaluate(
      (id) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: id, qty: 2 }])),
      v?.id,
    );
    await shopper.goto('/cart');
    await shopper.getByLabel('Coupon code').fill('e2eadmin20');
    await shopper.getByRole('button', { name: 'Apply' }).click();
    await expect(shopper.locator('.cv-sum-row.discount dd')).toHaveText('−₹30'); // 20% of 240 = 48, capped at 30
    await shopper.close();

    // Restore the announcement.
    await section
      .getByLabel('Text')
      .fill('Introducing Bhoramdev Chakki Fresh Atta — a Lunia Foods product');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/Announcement strip saved/).last()).toBeVisible();
  });

  test('enquiries and reviews: contact message appears in admin; only approved reviews show on the site', async ({
    page,
    browser,
  }) => {
    const db = adminClient();
    const { data: prod } = await db
      .from('products')
      .select('id')
      .eq('slug', FIX.product.slug)
      .single();
    await db.from('reviews').insert({
      product_id: String(prod?.id),
      author_name: 'E2E Reviewer',
      rating: 5,
      body: 'Genuinely lovely atta, soft rotis.',
      status: 'pending',
    });

    const visitor = await browser.newPage();
    await visitor.goto('/contact');
    await visitor.getByLabel('Your name').fill('E2E Enquirer');
    await visitor.getByLabel('Email').fill(`enq-${Date.now()}@${E2E_EMAIL_DOMAIN}`);
    await visitor.getByLabel('Message').fill('Do you supply in bulk to restaurants?');
    await visitor.getByRole('button', { name: 'Send message' }).click();
    await expect(
      visitor.getByRole('status').filter({ hasText: 'message has been sent' }),
    ).toBeVisible();

    await signIn(page, 'admin');
    await page.getByRole('link', { name: 'Enquiries', exact: true }).click();
    const card = page.locator('.ad-card', { hasText: 'E2E Enquirer' });
    await expect(card.getByText('Do you supply in bulk to restaurants?')).toBeVisible();
    await card.getByRole('button', { name: 'Mark replied' }).click();
    await expect(page.getByText('Enquiry updated.')).toBeVisible();

    await visitor.goto(`/product/${FIX.product.slug}`);
    await expect(visitor.getByText('Genuinely lovely atta, soft rotis.')).toHaveCount(0);
    await page.getByRole('link', { name: 'Reviews', exact: true }).click();
    await page
      .locator('.ad-card', { hasText: 'E2E Reviewer' })
      .getByRole('button', { name: 'Approve' })
      .click();
    await expect(page.getByText('Review updated.')).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByText('Genuinely lovely atta, soft rotis.')).toBeVisible();
    await visitor.close();
  });

  test('reports render a chart with table view and export CSV; audit log lists changes', async ({
    page,
  }) => {
    await signIn(page, 'admin');
    await page.getByRole('link', { name: 'Reports', exact: true }).click();
    await expect(page.getByText('Net revenue', { exact: true }).first()).toBeVisible();
    await expect(page.locator('.ad-chart svg').first()).toBeVisible();
    await page.getByRole('button', { name: 'Show table' }).first().click();
    await expect(page.locator('.ad-chart table').first()).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export CSV' }).first().click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^lunia-daily-.*\.csv$/);

    await page.getByRole('link', { name: 'Audit log', exact: true }).click();
    await expect(page.getByRole('cell', { name: readUsers().admin.email }).first()).toBeVisible();
  });

  test('admin pages are accessible (axe) and do not overflow at 390px', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/admin/login');
    let results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(
      results.violations
        .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
        .map((v) => v.id),
    ).toEqual([]);
    await signIn(page, 'admin');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    for (const route of [
      '/admin',
      '/admin/orders',
      '/admin/products',
      '/admin/reports',
      '/admin/content',
    ]) {
      await page.goto(route);
      await expect(page.locator('.ad-page-head h1')).toBeVisible();
      results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(
        results.violations
          .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
          .map((v) => `${route} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/orders');
    await expect(page.locator('.ad-page-head h1')).toBeVisible();
    // Name the offenders (empty when nothing pokes past the viewport).
    const overflowing = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      return (
        [...document.querySelectorAll('body *')]
          // Wide tables scroll inside their own region by design.
          .filter(
            (el) => !el.closest('.ad-table-scroll') && el.getBoundingClientRect().right > w + 1,
          )
          .map((el) => `${el.tagName.toLowerCase()}.${el.className}`)
          .slice(0, 8)
      );
    });
    expect(overflowing).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
  });
});

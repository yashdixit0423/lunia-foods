import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { adminClient, E2E_COUPON, E2E_EMAIL_DOMAIN, FIX } from './fixtures';

// Commerce flows write real rows to the LOCAL Supabase; run once (desktop project).
test.skip(({ isMobile }) => isMobile, 'commerce flows run on the desktop project');

const PRODUCT = `/product/${FIX.product.slug}`;
const email = (tag: string) =>
  `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@${E2E_EMAIL_DOMAIN}`;

async function variantIds() {
  const db = adminClient();
  const { data } = await db
    .from('product_variants')
    .select('id, sku')
    .in('sku', [FIX.skuIn, FIX.skuOut, FIX.skuSecond]);
  const by = Object.fromEntries((data ?? []).map((v) => [v.sku, v.id]));
  return {
    inStock: by[FIX.skuIn] as string,
    outOfStock: by[FIX.skuOut] as string,
    second: by[FIX.skuSecond] as string,
  };
}

async function setCart(page: Page, lines: unknown[]) {
  await page.goto('/');
  await page.evaluate((l) => localStorage.setItem('lf-cart-v1', JSON.stringify(l)), lines);
}

async function fillCheckout(page: Page, opts: { email: string; pin?: string; state?: string }) {
  await page.getByLabel('Email').fill(opts.email);
  await page.getByLabel('Mobile number').fill('98765 43210');
  await page.getByLabel('Full name').fill('E2E Buyer');
  await page.getByLabel('House / flat, street').fill('12 Test Road');
  await page.getByLabel('City / town').fill('Raipur');
  await page.getByLabel('State', { exact: true }).selectOption(opts.state ?? 'CG');
  await page.getByRole('textbox', { name: 'PIN code' }).fill(opts.pin ?? '492001');
}

test.describe('cart drawer and bag page (server-priced)', () => {
  test('add → drawer → change qty → switch to out-of-stock size → remove', async ({ page }) => {
    await page.goto(PRODUCT);
    await page.evaluate(() => localStorage.removeItem('lf-cart-v1'));
    await page.getByRole('button', { name: 'Add to bag' }).click();
    const drawer = page.getByRole('dialog', { name: 'Your bag' });
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('.cv-total')).toHaveText('₹120');

    await drawer.getByRole('button', { name: `Increase quantity of ${FIX.product.name}` }).click();
    await expect(drawer.locator('.cv-total')).toHaveText('₹240');
    await expect(page.locator('[data-cart-count]')).toHaveText('2');

    await drawer
      .getByLabel(`Pack size for ${FIX.product.name}`)
      .selectOption({ label: '5 kg · ₹550' });
    await expect(drawer.locator('.cv-issue')).toHaveText('Out of stock.');
    await expect(drawer.getByRole('link', { name: 'Checkout' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await drawer.getByRole('button', { name: `Remove ${FIX.product.name}` }).click();
    await expect(drawer.getByText('Your bag is empty')).toBeVisible();
  });

  test('tampered local cart: prices ignored, impossible quantities flagged', async ({ page }) => {
    const v = await variantIds();
    await setCart(page, [
      { variantId: v.inStock, qty: 2, price: 1, unit_price_paise: 1 },
      { variantId: v.second, qty: 50 },
    ]);
    await page.goto('/cart');
    await expect(
      page.locator('.cv-line', { hasText: FIX.product.name }).locator('.cv-total'),
    ).toHaveText('₹240');
    await expect(page.locator('.cv-issue')).toHaveText(/reduce the quantity|maximum/);
    await expect(page.getByRole('link', { name: 'Checkout' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('coupon and PIN estimate validate inline', async ({ page }) => {
    const v = await variantIds();
    await setCart(page, [{ variantId: v.inStock, qty: 2 }]);
    await page.goto('/cart');

    await page.getByLabel('Coupon code').fill('NOT-A-CODE');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('#cv-coupon-msg')).toHaveText(/isn.t valid/);
    await expect(page.getByLabel('Coupon code')).toHaveAttribute('aria-invalid', 'true');

    await page.getByLabel('Coupon code').fill(E2E_COUPON.toLowerCase());
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('#cv-coupon-msg')).toHaveText('Coupon applied.');
    await expect(page.locator('.cv-sum-row.discount dd')).toHaveText('−₹24');

    await page.getByLabel('Delivery PIN code').fill('012345');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('#cv-pin-msg')).toHaveText(/valid 6-digit/);

    await page.getByLabel('Delivery PIN code').fill('110001');
    await page.locator('#cv-state').selectOption('DL');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('#cv-pin-msg')).toHaveText(/don.t deliver/);

    await page.getByLabel('Delivery PIN code').fill('492001');
    await page.locator('#cv-state').selectOption('CG');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('#cv-pin-msg')).toHaveText('Delivery: ₹50');
    // 240 − 24 + 50
    await expect(page.locator('.cv-sum-total dd')).toHaveText('₹266');
  });
});

test.describe('checkout', () => {
  test('online payment is clearly unavailable without Razorpay keys', async ({ page }) => {
    const v = await variantIds();
    await setCart(page, [{ variantId: v.inStock, qty: 1 }]);
    await page.goto('/checkout');
    const online = page.getByRole('radio', { name: 'Pay online' });
    await expect(online).toBeDisabled();
    await expect(page.getByText('Online payment is being set up.')).toBeVisible();
  });

  test('invalid PIN and missing fields show inline errors', async ({ page }) => {
    const v = await variantIds();
    await setCart(page, [{ variantId: v.inStock, qty: 1 }]);
    await page.goto('/checkout');
    await page.getByRole('textbox', { name: 'PIN code' }).fill('12');
    await page.getByRole('textbox', { name: 'PIN code' }).blur();
    await expect(page.locator('#ck-pincode-error')).toHaveText(/6-digit PIN/);
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Email').blur();
    await expect(page.locator('#ck-email-error')).toHaveText(/valid email/);
  });

  test('COD order end-to-end: server totals, confirmation, cart cleared — and a double click makes one order', async ({
    page,
  }) => {
    const v = await variantIds();
    await setCart(page, [{ variantId: v.inStock, qty: 1 }]);
    await page.goto('/checkout');
    const buyer = email('cod');
    await fillCheckout(page, { email: buyer });
    await expect(page.locator('#ck-pincode-ship')).toHaveText('Delivery ₹50');
    await expect(page.getByTestId('ck-total')).toHaveText('₹170');
    await expect(page.getByRole('radio', { name: 'Cash on delivery' })).toBeChecked();

    // Tamper with the outgoing request: client totals/prices must be ignored.
    await page.route('**/api/checkout/order', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      await route.continue({
        postData: JSON.stringify({
          ...body,
          totalPaise: 1,
          items: [{ variantId: v.inStock, qty: 1, price: 1 }],
        }),
      });
    });
    const submit = page.getByRole('button', { name: 'Place order' });
    await submit.dblclick();
    await expect(page).toHaveURL(/\/order-confirmation\/LF-\d{4}-[A-Z0-9]{6}\?t=/);
    await expect(
      page.getByRole('heading', { name: 'Thank you — your order is placed' }),
    ).toBeVisible();
    await expect(page.locator('.od-total dd')).toHaveText('₹170');
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('[data-cart-count]')).toBeHidden();

    const { data: orders } = await adminClient()
      .from('orders')
      .select('reference, total_paise, payment_method, status')
      .eq('email', buyer);
    expect(orders).toHaveLength(1);
    expect(orders?.[0]).toMatchObject({
      total_paise: 17000,
      payment_method: 'cod',
      status: 'confirmed',
    });

    // Reference alone (no/incorrect token) reveals nothing.
    const ref = orders?.[0]?.reference ?? '';
    const res = await page.goto(`/order-confirmation/${ref}?t=${'x'.repeat(43)}`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Order not found', level: 1 })).toBeVisible();
  });

  test('stock that disappears before submit blocks the order with a clear message', async ({
    page,
  }) => {
    const v = await variantIds();
    await setCart(page, [{ variantId: v.second, qty: 2 }]);
    await page.goto('/checkout');
    await fillCheckout(page, { email: email('oos') });
    await expect(page.getByTestId('ck-total')).toHaveText('₹650');
    const db = adminClient();
    const { data: inv } = await db
      .from('inventory')
      .select('on_hand')
      .eq('variant_id', v.second)
      .single();
    await db.from('inventory').update({ on_hand: 1 }).eq('variant_id', v.second);
    try {
      await page.getByRole('button', { name: 'Place order' }).click();
      await expect(page.getByRole('alert').first()).toHaveText(/need attention|out of stock/i);
      await expect(page).toHaveURL(/\/checkout$/);
    } finally {
      await db
        .from('inventory')
        .update({ on_hand: inv?.on_hand ?? 8 })
        .eq('variant_id', v.second);
    }
  });
});

test.describe('track order', () => {
  test('reference + email or phone; wrong contact reveals nothing', async ({ page }) => {
    const v = await variantIds();
    await setCart(page, [{ variantId: v.inStock, qty: 1 }]);
    await page.goto('/checkout');
    const buyer = email('track');
    await fillCheckout(page, { email: buyer });
    await expect(page.getByTestId('ck-total')).toHaveText('₹170');
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page).toHaveURL(/order-confirmation/);
    const ref = (await page.locator('.od-meta dd').first().textContent())?.trim() ?? '';

    await page.goto('/track-order');
    await page.getByLabel('Order reference').fill(ref);
    await page.getByLabel('Email or mobile number').fill('someone-else@example.com');
    await page.getByRole('button', { name: 'Find my order' }).click();
    await expect(page.getByRole('alert')).toHaveText(/couldn.t find an order/);

    await page.getByLabel('Email or mobile number').fill('+91 98765 43210');
    await page.getByRole('button', { name: 'Find my order' }).click();
    await expect(
      page.getByRole('heading', { name: 'Thank you — your order is placed' }),
    ).toBeVisible();
    await expect(page.locator('.od-address')).toHaveCount(0); // address never shown on tracking
  });
});

test.describe('accounts', () => {
  test('sign up → profile → signed-in order appears only in that account', async ({
    page,
    browser,
  }) => {
    const user = email('acct');
    await page.goto('/account/sign-up');
    await page.getByLabel('Full name').fill('Account Tester');
    await page.getByLabel('Email').fill(user);
    await page.getByLabel('Password').fill('correct-horse-battery');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('heading', { name: 'Hello, Account' })).toBeVisible();

    await page.getByLabel('Mobile number').fill('9876543210');
    await page.getByRole('button', { name: 'Save details' }).click();
    await expect(page.getByRole('status')).toHaveText('Saved.');

    const v = await variantIds();
    await page.evaluate(
      (id) => localStorage.setItem('lf-cart-v1', JSON.stringify([{ variantId: id, qty: 1 }])),
      v.inStock,
    );
    await page.goto('/checkout');
    await expect(page.getByLabel('Email')).toHaveValue(user);
    await expect(page.getByLabel('Full name')).toHaveValue('Account Tester');
    await page.getByLabel('House / flat, street').fill('12 Test Road');
    await page.getByLabel('City / town').fill('Raipur');
    await page.getByLabel('State', { exact: true }).selectOption('CG');
    await page.getByRole('textbox', { name: 'PIN code' }).fill('492001');
    await expect(page.getByTestId('ck-total')).toHaveText('₹170');
    await page.getByRole('button', { name: 'Place order' }).click();
    await expect(page).toHaveURL(/order-confirmation/);
    const ref = (await page.locator('.od-meta dd').first().textContent())?.trim() ?? '';

    await page.goto('/account/orders');
    await expect(page.getByText(ref)).toBeVisible();
    await page.getByText(ref).click();
    await expect(page.getByRole('heading', { name: `Order ${ref}`, level: 1 })).toBeVisible();

    // A different customer cannot open it.
    const other = await browser.newContext();
    const p2 = await other.newPage();
    await p2.goto('/account/sign-up');
    await p2.getByLabel('Email').fill(email('other'));
    await p2.getByLabel('Password').fill('another-strong-pass');
    await p2.getByRole('button', { name: 'Create account' }).click();
    await expect(p2).toHaveURL(/\/account$/);
    const res = await p2.goto(`/account/orders/${ref}`);
    expect(res?.status()).toBe(404);
    await other.close();

    // Sign out, sign back in.
    await page.goto('/account');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/account');
    await expect(page).toHaveURL(/sign-in/);
    await page.getByLabel('Email').fill(user);
    await page.getByLabel('Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText(/don.t match/);
    await page.getByLabel('Password').fill('correct-horse-battery');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/account$/);
  });

  test('password reset by email link (local Mailpit inbox)', async ({ page, request }) => {
    const user = email('reset');
    await page.goto('/account/sign-up');
    await page.getByLabel('Email').fill(user);
    await page.getByLabel('Password').fill('original-password-1');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/account$/);
    await page.getByRole('button', { name: 'Sign out' }).click();

    await page.goto('/account/forgot-password');
    await page.getByLabel('Email').fill(user);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toHaveText(/If an account exists/);

    // Read the reset email from the local Supabase Mailpit inbox.
    let link = '';
    for (let i = 0; i < 20 && !link; i++) {
      const list = await (
        await request.get(
          `http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${user}`)}`,
        )
      ).json();
      const id = list.messages?.[0]?.ID;
      if (id) {
        const msg = await (await request.get(`http://127.0.0.1:54324/api/v1/message/${id}`)).json();
        link =
          /https?:\/\/[^\s"<>]+verify[^\s"<>]+/
            .exec(msg.Text ?? msg.HTML ?? '')?.[0]
            ?.replace(/&amp;/g, '&') ?? '';
      }
      if (!link) await page.waitForTimeout(500);
    }
    expect(link, 'reset email with link').toBeTruthy();
    await page.goto(link);
    await expect(page).toHaveURL(/\/account\/reset-password$/);
    await page.getByLabel('New password').fill('brand-new-password-2');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page).toHaveURL(/sign-in\?reset=1/);
    await page.getByLabel('Email').fill(user);
    await page.getByLabel('Password').fill('brand-new-password-2');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/account$/);
  });

  test('open redirects are refused after sign-in', async ({ page }) => {
    await page.goto('/account/sign-in?next=//evil.example');
    await expect(page.locator('input[name="next"]')).toHaveValue('/account');
  });
});

test.describe('commerce pages: axe + layout', () => {
  for (const route of [
    '/cart',
    '/checkout',
    '/track-order',
    '/account/sign-in',
    '/account/sign-up',
    '/account/forgot-password',
  ]) {
    test(`${route}: no serious axe violations, no overflow at 360px`, async ({ page }) => {
      const v = await variantIds();
      await setCart(page, [{ variantId: v.inStock, qty: 1 }]);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(route);
      await page.waitForTimeout(400);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        ),
      ).toBe(false);
      await page.setViewportSize({ width: 1280, height: 900 });
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const serious = results.violations.filter(
        (x) => x.impact === 'serious' || x.impact === 'critical',
      );
      expect(
        serious.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
    });
  }
});

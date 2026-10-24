import { createHash, randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { adminClient, E2E_EMAIL_DOMAIN, FIX, readUsers } from './fixtures';
import { hasHorizontalOverflow } from './helpers';

// Open-order counts are global, so this runs in the serial project after the parallel suites
// (no checkout tests creating orders mid-assertion).
test.describe.configure({ mode: 'serial' });

/** A real COD order (confirmed, unfulfilled → open) through create_order, optionally owned by a user. */
async function createOrder(userId?: string): Promise<{ id: string; reference: string }> {
  const db = adminClient();
  const { data: v } = await db.from('product_variants').select('id').eq('sku', FIX.skuIn).single();
  const { data, error } = await db.rpc('create_order', {
    p_input: {
      idempotency_key: `badge-${randomBytes(9).toString('hex')}`,
      email: `badge-${Date.now()}-${randomBytes(3).toString('hex')}@${E2E_EMAIL_DOMAIN}`,
      phone: '9876543210',
      payment_method: 'cod',
      items: [{ variantId: v?.id, qty: 1 }],
      shipping_address: {
        full_name: 'Badge Test',
        line1: '1 Road',
        city: 'Raipur',
        state_code: 'CG',
        pincode: '492001',
      },
    },
    p_token_hash: createHash('sha256').update(randomBytes(32)).digest('hex'),
  });
  const res = data as { ok: boolean; order_id: string; reference: string } | null;
  if (error || !res?.ok)
    throw new Error(`create_order failed: ${error?.message ?? JSON.stringify(data)}`);
  if (userId) await db.from('orders').update({ user_id: userId }).eq('id', res.order_id);
  return { id: res.order_id, reference: res.reference };
}

/** What the Open tab / badge must show, counted by the database's own is_open definition. */
async function openCount(): Promise<number> {
  const { count } = await adminClient()
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('is_open' as never, true as never);
  return count ?? 0;
}

async function signInAdmin(page: Page, who: 'admin' | 'staff') {
  const u = readUsers()[who];
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

const sidebarOrders = (page: Page) =>
  page
    .getByRole('complementary', { name: 'Admin navigation' })
    .getByRole('link', { name: /^Orders/ });

async function axeSerious(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return r.violations
    .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test.describe('customer account', () => {
  const email = `e2e-badge-${Date.now()}@${E2E_EMAIL_DOMAIN}`;
  const password = randomBytes(18).toString('base64url');
  let userId = '';

  test.beforeAll(async () => {
    const { data, error } = await adminClient().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    userId = data.user.id;
  });
  test.afterAll(async () => {
    if (userId) await adminClient().auth.admin.deleteUser(userId);
  });

  async function signIn(page: Page) {
    await page.goto('/account/sign-in');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/account$/);
  }

  test('no orders → no badge, just "Orders"', async ({ page }) => {
    await signIn(page);
    const nav = page.getByRole('navigation', { name: 'Account' });
    await expect(nav.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
    await expect(page.locator('[data-count-badge]')).toHaveCount(0);
    await expect(page.locator('.acct-tile')).toContainText('Orders you place while signed in');
  });

  test('3 orders → "Orders 3" in the account nav and on the account dashboard; matches the list', async ({
    page,
  }) => {
    for (let i = 0; i < 3; i++) await createOrder(userId);
    await signIn(page);

    const nav = page.getByRole('navigation', { name: 'Account' });
    const navLink = nav.getByRole('link', { name: 'Orders, 3 orders' });
    await expect(navLink).toBeVisible();
    await expect(navLink.locator('[data-count-badge]')).toHaveText('3');
    await expect(navLink.locator('[data-count-badge]')).toHaveAttribute('aria-hidden', 'true');
    const tile = page.locator('a.acct-tile');
    await expect(tile).toHaveAccessibleName('Orders, 3 orders');
    await expect(tile).toHaveAccessibleDescription(/See status/);
    await expect(tile.locator('[data-count-badge]')).toHaveText('3');
    // The badge is part of the link, not a separate tab stop.
    expect(await page.locator('[data-count-badge][tabindex]').count()).toBe(0);
    expect(await axeSerious(page)).toEqual([]);

    await navLink.click();
    await expect(page).toHaveURL(/\/account\/orders$/);
    await expect(page.locator('.orders > li')).toHaveCount(3); // badge === list
    await expect(nav.getByRole('link', { name: 'Orders, 3 orders' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(await axeSerious(page)).toEqual([]);

    // Nav height unchanged by the badge (Profile link has none).
    const heights = await nav
      .locator('a')
      .evaluateAll((as) => as.map((a) => Math.round(a.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.reload();
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.goto('/account');
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test('account pages are never cached', async ({ page }) => {
    await signIn(page);
    const res = await page.goto('/account');
    expect(res?.headers()['cache-control']).toContain('no-store');
  });
});

test.describe('admin and staff', () => {
  test('admin: open count in sidebar + dashboard; delivering one lowers it live; badge → Open tab', async ({
    page,
  }) => {
    await createOrder();
    const target = await createOrder();
    const expected = await openCount();
    expect(expected).toBeGreaterThanOrEqual(2);

    await signInAdmin(page, 'admin');
    const label = (n: number) => `Orders, ${n} open order${n === 1 ? '' : 's'}`;
    await expect(sidebarOrders(page)).toHaveAccessibleName(label(expected));
    await expect(sidebarOrders(page).locator('[data-count-badge]')).toHaveText(
      expected > 999 ? '999+' : String(expected),
    );
    const tile = page.getByRole('link', { name: /Open orders/ });
    await expect(tile.locator('.ad-tile-value')).toHaveText(expected.toLocaleString('en-IN'));
    expect(await axeSerious(page)).toEqual([]);

    // Fulfil one order to delivered, all inside the SPA (no reload).
    await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));
    await sidebarOrders(page).click();
    await page.getByLabel('Search').fill(target.reference);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('link', { name: target.reference }).click();
    for (const step of ['Start processing', 'Mark packed', 'Mark shipped', 'Mark delivered']) {
      await page.getByRole('button', { name: step }).click();
      await expect(page.getByText('Order updated.').last()).toBeVisible();
    }
    await expect(sidebarOrders(page)).toHaveAccessibleName(label(expected - 1));
    expect(
      await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload),
    ).toBe(true);

    // The badge/link lands on the Open tab, which shows the same number.
    await sidebarOrders(page).click();
    await expect(page).toHaveURL(/\/admin\/orders\?view=open$/);
    const openTab = page.getByRole('navigation', { name: 'Order views' }).getByRole('link', {
      name: label(expected - 1).replace('Orders', 'Open'),
    });
    await expect(openTab).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('status').filter({ hasText: / orders?$/ })).toHaveText(
      `${expected - 1} order${expected - 1 === 1 ? '' : 's'}`,
    );
    const { count: total } = await adminClient()
      .from('orders')
      .select('id', { count: 'exact', head: true });
    await expect(page.getByTestId('orders-totals')).toHaveText(
      `${(total ?? 0).toLocaleString('en-IN')} total · ${(expected - 1).toLocaleString('en-IN')} open`,
    );
    expect(await axeSerious(page)).toEqual([]);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.reload();
    await expect(page.locator('.ad-page-head h1')).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test('staff see the badge too', async ({ page }) => {
    await signInAdmin(page, 'staff');
    const n = await openCount();
    await expect(sidebarOrders(page)).toHaveAccessibleName(
      n ? `Orders, ${n} open order${n === 1 ? '' : 's'}` : 'Orders',
    );
  });

  test('if the count fails to load, the badge is hidden (no error shown)', async ({ page }) => {
    await page.route('**/rest/v1/rpc/admin_order_counts', (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }),
    );
    await signInAdmin(page, 'admin');
    await expect(sidebarOrders(page)).toHaveAccessibleName('Orders');
    await expect(page.locator('[data-count-badge]')).toHaveCount(0);
    await expect(page.getByText('boom')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Open orders/ })).toHaveCount(0);
  });
});

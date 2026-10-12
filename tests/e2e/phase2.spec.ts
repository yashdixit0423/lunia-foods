import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { FIX } from './fixtures';
import { hasHorizontalOverflow } from './helpers';

const PRODUCT = `/product/${FIX.product.slug}`;
const CATEGORY = `/category/${FIX.category.slug}`;

test.describe('shop: filters and sort operate on DB data', () => {
  test('lists published fixture products and searches by text', async ({ page }) => {
    await page.goto('/shop?q=E2E');
    await expect(page.getByRole('status').filter({ hasText: 'products' })).toHaveText('2 products');
    await expect(page.getByRole('heading', { name: FIX.product.name })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('category + max price filter narrows results', async ({ page }) => {
    await page.goto(`/shop?category=${FIX.category.slug}&max=150`);
    await expect(page.locator('.card-title')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: FIX.product.name })).toBeVisible();
  });

  test('sorting by price changes the order', async ({ page }) => {
    await page.goto(`/shop?category=${FIX.category.slug}&sort=price_asc`);
    await expect(page.locator('.card-title').first()).toHaveText(FIX.product.name);
    await page.goto(`/shop?category=${FIX.category.slug}&sort=price_desc`);
    await expect(page.locator('.card-title').first()).toHaveText(FIX.product.name); // max 550 > 300
    await page.goto(`/shop?category=${FIX.category.slug}&sort=newest`);
    await expect(page.locator('.card-title')).toHaveCount(2);
  });

  test('filters are URL-driven: selecting a sort updates the URL', async ({ page }) => {
    await page.goto(`/shop?category=${FIX.category.slug}`);
    await page.getByLabel('Sort by').selectOption('price_desc');
    await expect(page).toHaveURL(/sort=price_desc/);
    await expect(page).toHaveURL(new RegExp(`category=${FIX.category.slug}`));
  });

  test('no results shows a helpful empty state', async ({ page }) => {
    await page.goto('/shop?q=zzzz-no-such-thing');
    await expect(page.getByRole('heading', { name: 'No products match' })).toBeVisible();
  });
});

test.describe('visibility rules', () => {
  test('unpublished (DEV SEED draft) products return 404', async ({ page }) => {
    const res = await page.goto('/product/bhoramdev-chakki-fresh-atta');
    expect(res?.status()).toBe(404);
  });

  test('inactive categories show a noindex "coming soon" page', async ({ page }) => {
    const res = await page.goto('/category/sooji');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Sooji is coming soon' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('active category lists its products', async ({ page }) => {
    await page.goto(CATEGORY);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(FIX.category.name);
    await expect(page.locator('.card-title')).toHaveCount(2);
  });
});

test.describe('product page', () => {
  test('variant selection updates price; out-of-stock variant disables Add to bag', async ({
    page,
  }) => {
    await page.goto(PRODUCT);
    const add = page.getByRole('button', { name: 'Add to bag' });
    await expect(page.locator('[data-variant-panel]:visible .price-now')).toHaveText('₹120');
    await expect(page.locator('[data-variant-panel]:visible .price-mrp')).toContainText('₹130');
    await expect(add).toBeEnabled();

    await page.getByRole('radio', { name: /^5 kg/ }).check();
    await expect(page.locator('[data-variant-panel]:visible .price-now')).toHaveText('₹550');
    await expect(page.locator('[data-variant-panel]:visible .pp-stock')).toHaveText('Out of stock');
    await expect(add).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Buy now' })).toBeDisabled();
  });

  test('quantity stepper honours min and max', async ({ page }) => {
    await page.goto(PRODUCT);
    const qty = page.getByRole('spinbutton', { name: 'Quantity' });
    const inc = page.getByRole('button', { name: 'Increase quantity' });
    await expect(page.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
    for (let i = 0; i < 8; i++) if (await inc.isEnabled()) await inc.click();
    await expect(qty).toHaveValue('5');
    await expect(inc).toBeDisabled();
    await qty.fill('50');
    await qty.blur();
    await expect(qty).toHaveValue('5');
  });

  test('add to bag stores the line and updates the header count', async ({ page }) => {
    await page.goto(PRODUCT);
    await page.getByRole('button', { name: 'Increase quantity' }).click();
    await page.getByRole('button', { name: 'Add to bag' }).click();
    await expect(page.locator('[data-status]')).toContainText('added to your bag');
    await expect(page.locator('[data-cart-count]')).toHaveText('2');
    const stored = await page.evaluate(() => localStorage.getItem('lf-cart-v1'));
    const lines = JSON.parse(stored ?? '[]') as {
      variantId: string;
      qty: number;
      price?: unknown;
    }[];
    expect(lines).toHaveLength(1);
    expect(lines[0]?.qty).toBe(2);
    expect(lines[0]).not.toHaveProperty('price');
    // persists across navigation
    await page.goto('/');
    await expect(page.locator('[data-cart-count]')).toHaveText('2');
  });

  test('gallery is keyboard navigable', async ({ page }) => {
    await page.goto(PRODUCT);
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);
    await tabs.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#gallery-panel-1')).toBeVisible();
    await expect(page.locator('#gallery-panel-0')).toBeHidden();
    await page.keyboard.press('Home');
    await expect(page.locator('#gallery-panel-0')).toBeVisible();
  });

  test('only supplied details are shown', async ({ page }) => {
    await page.goto(PRODUCT);
    await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Storage' })).toHaveCount(0);
  });

  test('Product + Breadcrumb JSON-LD match the visible price and availability', async ({
    page,
  }) => {
    await page.goto(PRODUCT);
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) =>
        els.map((e) => JSON.parse(e.textContent ?? '{}') as Record<string, unknown>),
      );
    const product = blocks.find((b) => b['@type'] === 'Product') as {
      name: string;
      offers: { sku: string; price: string; priceCurrency: string; availability: string }[];
      aggregateRating?: unknown;
    };
    expect(product.name).toBe(FIX.product.name);
    expect(product.offers).toEqual([
      expect.objectContaining({
        sku: FIX.skuIn,
        price: '120.00',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
      }),
      expect.objectContaining({
        sku: FIX.skuOut,
        price: '550.00',
        availability: 'https://schema.org/OutOfStock',
      }),
    ]);
    expect(product.aggregateRating).toBeUndefined();
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList') as {
      itemListElement: { name: string }[];
    };
    expect(crumbs.itemListElement.map((c) => c.name)).toEqual([
      'Home',
      'Shop',
      FIX.category.name,
      FIX.product.name,
    ]);
  });

  test('related products come from the same category', async ({ page }) => {
    await page.goto(PRODUCT);
    await expect(page.getByRole('heading', { name: 'You may also like' })).toBeVisible();
    await expect(page.locator('.pdp-related .card-title')).toHaveText([FIX.second.name]);
  });
});

test.describe('header search suggestions', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop header search');

  test('debounced suggestions (max 5), keyboard selectable', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Search products' }).click();
    const box = page.getByRole('combobox', { name: 'Search products' });
    await expect(box).toBeFocused();
    await box.fill('E2E');
    const options = page.getByRole('option');
    await expect(options.first()).toBeVisible();
    expect(await options.count()).toBeLessThanOrEqual(5);
    await box.press('ArrowDown');
    await expect(box).toHaveAttribute('aria-activedescendant', 'site-q-opt-0');
    await box.press('Enter');
    await expect(page).toHaveURL(/\/product\/e2e-/);
  });

  test('Enter without a selection searches the shop; Escape closes', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Search products' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Search products' })).toBeFocused();
    await page.getByRole('button', { name: 'Search products' }).click();
    await page.getByRole('combobox', { name: 'Search products' }).fill('second');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/\/shop\?q=second/);
    await expect(page.locator('.card-title')).toHaveText([FIX.second.name]);
  });
});

test.describe('catalogue a11y and layout', () => {
  const routes = ['/shop', PRODUCT, CATEGORY, '/category/sooji', '/shop?q=zzzz'];
  for (const route of routes) {
    test(`${route}: axe clean and no overflow`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route);
        expect(await hasHorizontalOverflow(page), `${route} overflow at ${width}`).toBe(false);
      }
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      );
      expect(
        serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
    });
  }
});

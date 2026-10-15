import sharp from 'sharp';
import { expect, test, type Page } from '@playwright/test';
import { adminClient, FIX, readUsers } from './fixtures';
import { hasHorizontalOverflow } from './helpers';

// Edits the second fixture product, so it runs in the serial project after the parallel suites.
test.describe.configure({ mode: 'serial' });

const BUCKET = 'product-images';

async function signIn(page: Page) {
  const u = readUsers().admin;
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

async function productId(slug: string) {
  const { data } = await adminClient().from('products').select('id').eq('slug', slug).single();
  return data?.id ?? '';
}

async function storedFiles(id: string) {
  const folder = `products/${id}/description`;
  const { data } = await adminClient().storage.from(BUCKET).list(folder, { limit: 100 });
  return (data ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
}

/** A 2400×1600 PNG: large enough to prove the browser resizes it to 1600 px wide. */
async function bigPng(color: string) {
  return sharp({ create: { width: 2400, height: 1600, channels: 3, background: color } })
    .png()
    .toBuffer();
}

async function save(page: Page) {
  const done = page.waitForResponse(
    (r) => r.url().includes('/rpc/admin_save_product') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Save product' }).click();
  expect((await done).ok()).toBe(true);
}

test('products without blocks fall back to the old description text', async ({ page }) => {
  await page.goto(`/product/${FIX.product.slug}`);
  const about = page.getByRole('region', { name: 'About this product' });
  await expect(about).toContainText('Fixture description for automated tests.');
});

test('admin builds text + image + text, reorders, saves; the product page shows exactly that', async ({
  page,
  browser,
}) => {
  const id = await productId(FIX.second.slug);
  await signIn(page);
  await page.goto(`/admin/products/${id}`);
  await expect(page.getByRole('heading', { name: FIX.second.name })).toBeVisible();

  // text A, text B, image — then move the image up to sit between them.
  await page.getByRole('button', { name: '+ Add text' }).click();
  await expect(page.getByLabel('Text (block 1)')).toBeFocused(); // new block gets focus
  await page.getByLabel('Text (block 1)').fill('Stone-ground in **small batches**.');
  await expect(page.getByLabel('Live preview of block 1').locator('strong')).toHaveText(
    'small batches',
  );
  await page.getByRole('button', { name: '+ Add text' }).click();
  await page.getByLabel('Text (block 2)').fill('Makes soft rotis. <script>alert(1)</script>');
  await page.getByRole('button', { name: '+ Add image' }).click();

  // Wrong file type → inline error, no popup.
  let dialogs = 0;
  page.on('dialog', () => dialogs++);
  await page.getByLabel('Image file (block 3)').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello'),
  });
  await expect(
    page.getByRole('alert').filter({ hasText: 'Use a JPEG, PNG, WebP or AVIF' }),
  ).toBeVisible();

  await page.getByLabel('Image file (block 3)').setInputFiles({
    name: 'rotis.png',
    mimeType: 'image/png',
    buffer: await bigPng('#c9a451'),
  });
  await expect(page.getByRole('status').filter({ hasText: /% uploaded/ })).toBeHidden({
    timeout: 15_000,
  });
  await expect(page.getByLabel('Replace image (block 3)')).toBeVisible();

  // Alt text is required: saving shows an inline error and nothing is sent.
  await page.getByRole('button', { name: 'Save product' }).click();
  const altError = page.getByRole('alert').filter({ hasText: 'Describe the image' });
  await expect(altError).toBeVisible();
  expect(dialogs).toBe(0);
  await page.getByLabel('Alt text (block 3)').fill('Soft rotis made with Bhoramdev atta');
  await page.getByLabel('Caption (block 3, optional)').fill('Rotis made with this atta');
  await page.getByRole('radio', { name: /Inset/ }).check();

  // Reorder by keyboard: focus stays on the moved block's button.
  await page.getByRole('button', { name: 'Move image block 3 up' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move image block 2 up' })).toBeFocused();
  await expect(page.locator('[data-block-type]')).toHaveCount(3);
  expect(
    await page
      .locator('.ad-blocks > li')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.blockType)),
  ).toEqual(['text', 'image', 'text']);

  // Preview matches the storefront structure.
  await page.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByLabel('Product page preview');
  await expect(preview.locator('.pd-figure--inset figcaption')).toHaveText(
    'Rotis made with this atta',
  );
  await expect(preview.locator('script')).toHaveCount(0);

  await save(page);

  const { data: saved } = await adminClient()
    .from('products')
    .select('description, description_blocks')
    .eq('id', id)
    .single();
  const blocks = saved?.description_blocks as {
    type: string;
    path?: string;
    width?: number;
    height?: number;
    layout?: string;
  }[];
  expect(blocks.map((b) => b.type)).toEqual(['text', 'image', 'text']);
  expect(blocks[1]).toMatchObject({ width: 1600, height: 1067, layout: 'inset' });
  expect(blocks[1]?.path).toMatch(new RegExp(`^products/${id}/description/[0-9a-f-]{36}\\.webp$`));
  expect(saved?.description).toBe('Stone-ground in small batches.\n\nMakes soft rotis.');
  const download = await adminClient()
    .storage.from(BUCKET)
    .download(blocks[1]?.path ?? '');
  expect(download.data?.type).toBe('image/webp');

  // Audited with before/after.
  const { data: audit } = await adminClient()
    .from('audit_logs')
    .select('actor_email, after')
    .eq('entity', 'products')
    .eq('entity_id', id)
    .order('id', { ascending: false })
    .limit(1)
    .single();
  expect(audit?.actor_email).toBe(readUsers().admin.email);
  expect((audit?.after as { description_blocks: unknown[] }).description_blocks).toHaveLength(3);

  // ── Storefront ──
  const shopper = await browser.newPage();
  await shopper.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await shopper.goto(`/product/${FIX.second.slug}`);
  const about = shopper.getByRole('region', { name: 'About this product' });
  await expect(about.getByRole('heading', { name: 'About this product' })).toBeVisible();
  expect(
    await about
      .locator('[data-block]')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.block)),
  ).toEqual(['text', 'image', 'text']);
  await expect(about.locator('[data-block="text"]').first()).toContainText(
    'Stone-ground in small batches.',
  );
  await expect(about.locator('script')).toHaveCount(0);
  await expect(about.locator('[data-block="text"]').last()).not.toContainText('alert(1)');
  const pic = about.getByRole('img', { name: 'Soft rotis made with Bhoramdev atta' });
  await expect(pic).toHaveAttribute('width', '1600');
  await expect(pic).toHaveAttribute('height', '1067');
  await expect(pic).toHaveAttribute('loading', 'lazy');
  await expect(pic).toHaveAttribute('decoding', 'async');
  await expect(about.locator('figure.pd-figure--inset figcaption')).toHaveText(
    'Rotis made with this atta',
  );
  await pic.scrollIntoViewIfNeeded();
  await expect.poll(() => pic.evaluate((i) => (i as HTMLImageElement).complete)).toBe(true);
  await shopper.waitForTimeout(300);
  expect(await shopper.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(
    0.05,
  );

  // Description images never become structured data or the share image.
  const ld = await shopper.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join(' ')).not.toContain('/description/');
  expect(await shopper.locator('meta[property="og:image"]').getAttribute('content')).not.toContain(
    '/description/',
  );

  await shopper.setViewportSize({ width: 360, height: 800 });
  await shopper.reload();
  await expect(about).toBeVisible();
  expect(await hasHorizontalOverflow(shopper)).toBe(false);
  // Inset goes full width on phones.
  const widths = await about.locator('figure').evaluate((f) => ({
    figure: f.getBoundingClientRect().width,
    body: (f.parentElement as HTMLElement).getBoundingClientRect().width,
  }));
  expect(widths.figure).toBeGreaterThan(widths.body - 2);
  await shopper.close();
});

test('removing an image block deletes its file after saving; abandoned uploads are deleted too', async ({
  page,
}) => {
  const id = await productId(FIX.second.slug);
  const before = await storedFiles(id);
  expect(before).toHaveLength(1);

  await signIn(page);
  await page.goto(`/admin/products/${id}`);
  await page.getByRole('button', { name: 'Remove image block 2' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('[data-block-type="image"]')).toHaveCount(0);
  expect(await storedFiles(id)).toEqual(before); // still saved: not deleted yet
  await save(page);
  await expect.poll(() => storedFiles(id)).toEqual([]);

  // Abandoned edit: upload, then leave without saving.
  await page.getByRole('button', { name: '+ Add image' }).click();
  await page.getByLabel(/Image file \(block \d\)/).setInputFiles({
    name: 'label.png',
    mimeType: 'image/png',
    buffer: await bigPng('#214f32'),
  });
  await expect(page.getByLabel(/Replace image/)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => storedFiles(id)).toHaveLength(1);
  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await expect.poll(() => storedFiles(id)).toEqual([]);
});

test('unused images left behind (e.g. a crashed tab) are listed and can be deleted', async ({
  page,
}) => {
  const id = await productId(FIX.second.slug);
  const orphan = `products/${id}/description/${crypto.randomUUID()}.webp`;
  const webp = await sharp({
    create: { width: 10, height: 10, channels: 3, background: '#fff' },
  })
    .webp()
    .toBuffer();
  await adminClient().storage.from(BUCKET).upload(orphan, webp, { contentType: 'image/webp' });

  await signIn(page);
  await page.goto(`/admin/products/${id}`);
  await expect(page.getByText('1 uploaded description image isn’t used')).toBeVisible();
  await page.getByRole('button', { name: 'Delete unused images' }).click();
  await expect(page.getByText(/uploaded description image/)).toBeHidden();
  await expect.poll(() => storedFiles(id)).toEqual([]);
});

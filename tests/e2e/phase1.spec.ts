import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { collectConsoleErrors, hasHorizontalOverflow, uniqueEmail } from './helpers';

const ROUTES = [
  '/',
  '/our-story',
  '/contact',
  '/policies/privacy',
  '/policies/shipping',
  '/no-such-page',
];
const WIDTHS = [360, 390, 768, 1024, 1440];

test.describe('layout at every breakpoint', () => {
  test.skip(({ isMobile }) => isMobile, 'viewport widths are set explicitly; run once on desktop');

  for (const route of ROUTES) {
    test(`${route}: no horizontal overflow or console errors at ${WIDTHS.join('/')}px`, async ({
      page,
    }) => {
      const errors = collectConsoleErrors(page);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route);
        expect(await hasHorizontalOverflow(page), `overflow at ${width}px`).toBe(false);
      }
      // 404 pages log the failed document request; that is expected.
      expect(errors.filter((e) => !e.includes('404'))).toEqual([]);
    });
  }
});

test('unknown routes return a real 404 with search and key links', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/couldn't find/);
  await expect(page.getByRole('search')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test.describe('hero', () => {
  for (const vp of [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 412, height: 915 },
  ]) {
    test(`primary CTA is inside the first viewport at ${vp.width}×${vp.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await page.goto('/');
      const cta = page.getByRole('link', { name: 'Explore Our Products' });
      const box = await cta.boundingBox();
      if (!box) throw new Error('CTA not rendered');
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    });
  }

  test('LCP element is the preloaded AVIF hero pack image', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('link[rel="preload"][as="image"][type="image/avif"]')).toHaveCount(1);
    const lcp = await page.evaluate(
      () =>
        new Promise<{ tag: string; src: string }>((resolve) => {
          new PerformanceObserver((list) => {
            const last = list.getEntries().at(-1) as PerformanceEntry & { element?: Element };
            const el = last?.element as HTMLImageElement | undefined;
            resolve({ tag: el?.tagName ?? '', src: el?.currentSrc ?? '' });
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        }),
    );
    expect(lcp.tag).toBe('IMG');
    expect(lcp.src).toMatch(/bhoramdev-5kg-pack-\d+\.avif$/);
  });

  test('CLS stays below 0.05 through load and a full scroll', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
    });
    await page.waitForTimeout(500);
    const cls = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let total = 0;
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as (PerformanceEntry & {
              value: number;
              hadRecentInput: boolean;
            })[]) {
              if (!e.hadRecentInput) total += e.value;
            }
          }).observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => resolve(total), 200);
        }),
    );
    expect(cls).toBeLessThan(0.05);
  });
});

test.describe('accessibility', () => {
  for (const route of ROUTES) {
    test(`${route}: axe finds no serious or critical violations`, async ({ page }) => {
      // Reduced motion disables the reveal fade, so axe measures final colours (and the path is exercised).
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(route);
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

  test('keyboard reaches every visible interactive control on the homepage', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'desktop navigation');
    await page.goto('/');
    const expected = await page.evaluate(() => {
      const els = [
        ...document.querySelectorAll<HTMLElement>('a[href], button, input, textarea, select'),
      ];
      return els
        .filter(
          (el) =>
            el.tabIndex >= 0 &&
            !el.closest('dialog:not([open]), [hidden], .honeypot') &&
            el.offsetParent !== null,
        )
        .map((el, i) => (el.dataset.kb = String(i)));
    });
    const reached = new Set<string>();
    for (let i = 0; i < expected.length + 5; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(
        () => (document.activeElement as HTMLElement | null)?.dataset.kb,
      );
      if (id) reached.add(id);
    }
    expect([...expected].filter((id) => !reached.has(id))).toEqual([]);
  });

  test('skip link is the first tab stop and moves focus to main', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
  });
});

test.describe('mobile navigation drawer', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens from the keyboard, traps focus, closes on Escape and restores focus', async ({
    page,
  }) => {
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'Open menu' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const drawer = page.locator('dialog[data-nav-drawer]');
    await expect(drawer).toHaveAttribute('open', '');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => !!document.activeElement?.closest('dialog[open]'));
      expect(inside).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).not.toHaveAttribute('open', '');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('forms (real writes to the configured Supabase)', () => {
  test('newsletter: subscribe, then duplicate is recognised', async ({ page }) => {
    const email = uniqueEmail('nl');
    await page.goto('/#newsletter');
    const form = page.locator('#newsletter form');
    await form.getByLabel('Email address').fill(email);
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: 'Subscribe' }).click();
    await expect(form.getByRole('status')).toHaveText(/subscribed/i);

    await form.getByLabel('Email address').fill(email.toUpperCase());
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: 'Subscribe' }).click();
    await expect(form.getByRole('status')).toHaveText(/already on our list/i);
  });

  test('contact: server-side validation errors appear inline', async ({ page }) => {
    await page.goto('/contact');
    await page.getByLabel('Your name').fill('E2E Tester');
    await page.getByLabel('Message').fill('Testing validation without contact details');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('status')).toHaveText(/check the highlighted fields/i);
    await expect(page.locator('#contact-email-error')).toHaveText(/email address or phone/);
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  test('contact: a valid enquiry is stored and confirmed', async ({ page }) => {
    await page.goto('/contact?topic=bhoramdev');
    await expect(page.getByText('About: Bhoramdev Chakki Fresh Atta')).toBeVisible();
    await page.getByLabel('Your name').fill('E2E Tester');
    await page.getByLabel('Email').fill(uniqueEmail('contact'));
    await page.getByLabel('Message').fill('Automated test enquiry — please ignore.');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('status')).toHaveText(/message has been sent/i);
  });

  test('contact works without JavaScript (303 redirect + status)', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/contact');
    await page.getByLabel('Your name').fill('No JS Tester');
    await page.getByLabel('Email').fill(uniqueEmail('nojs'));
    await page.getByLabel('Message').fill('Sent from a browser with JavaScript disabled.');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page).toHaveURL(/sent=sent/);
    await expect(page.getByRole('status')).toHaveText(/message has been sent/i);
    await ctx.close();
  });
});

test.describe('content pages', () => {
  test('draft policies show the approval banner and are noindex', async ({ page }) => {
    await page.goto('/policies/shipping');
    await expect(page.getByText('Draft — awaiting business approval')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('our story shows brand architecture', async ({ page }) => {
    await page.goto('/our-story');
    await expect(
      page.getByRole('heading', { name: 'One family of food essentials' }),
    ).toBeVisible();
    await expect(page.locator('.tree-name', { hasText: 'Bhoramdev' })).toBeVisible();
  });

  test('no unverified business details are rendered', async ({ page }) => {
    for (const route of ['/', '/contact', '/our-story']) {
      await page.goto(route);
      const html = await page.content();
      expect(html).not.toContain('Jayanta Foods');
      expect(html).not.toContain('1052009000012');
      expect(html).not.toContain('carejfpl@gmail.com');
    }
  });
});

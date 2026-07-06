import { test, expect, type Page } from '@playwright/test';

/**
 * Visual regression suite. Each test compares a screenshot to a committed
 * baseline (snapshots/) and fails on any pixel drift beyond the tolerance in
 * playwright.config.ts.
 *
 * VARIANT=v2 points the same tests at the "regressed deployment" — that's the
 * `npm run test:regressed` demo, which shows these exact comparisons catching
 * an unintended UI change across deploys.
 */
const VARIANT = process.env.VARIANT === 'v2' ? '?variant=v2' : '';

async function gotoHome(page: Page): Promise<void> {
  await page.goto(`/${VARIANT}`, { waitUntil: 'load' });
  // Ensure web fonts are settled so text isn't mid-swap when we capture.
  await page.evaluate(() => document.fonts.ready);
}

test.describe('Homepage visuals', () => {
  test('full page matches the baseline', async ({ page }) => {
    await gotoHome(page);
    await expect(page).toHaveScreenshot('home-full.png', {
      fullPage: true,
      // The footer timestamp changes on every load — mask it so it can't make
      // the snapshot flaky. Masking is how you keep genuinely dynamic content
      // out of a visual comparison.
      mask: [page.getByTestId('footer').locator('.updated')],
    });
  });

  // Component-level snapshots: a small change (a button colour, a shifted card)
  // is a large fraction of a component's pixels, so it's caught precisely even
  // when it would be lost in the tolerance of a full-page diff.
  const components = ['nav', 'hero', 'stats', 'features'] as const;
  for (const name of components) {
    test(`${name} component matches the baseline`, async ({ page }) => {
      await gotoHome(page);
      await expect(page.getByTestId(name)).toHaveScreenshot(`${name}.png`);
    });
  }
});

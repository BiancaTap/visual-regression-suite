import { test, expect, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/**
 * Detection proof — the "contract test" for the visual harness.
 *
 * A visual suite that only ever passes proves nothing. This test captures the
 * baseline and the regressed deployment *in the same run on the same machine*
 * (so it's independent of the committed, platform-specific baselines) and
 * asserts the pixel diff actually fires: near-zero for an identical build, and
 * large for the regressed one. It attaches the diff image to the report.
 */
function pixelDiff(a: Buffer, b: Buffer): { pixels: number; png: Buffer } {
  const img1 = PNG.sync.read(a);
  const img2 = PNG.sync.read(b);
  const { width, height } = img1;
  const out = new PNG({ width, height });
  const pixels = pixelmatch(img1.data, img2.data, out.data, width, height, { threshold: 0.1 });
  return { pixels, png: PNG.sync.write(out) };
}

async function viewportShot(page: Page, path: string): Promise<Buffer> {
  await page.goto(path, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // Viewport-clipped (not fullPage) so every capture has identical dimensions —
  // pixelmatch requires matching sizes even when the content reflows.
  return page.screenshot();
}

test.describe('Regression detection', () => {
  test('catches a regressed deployment and ignores an identical one', async ({
    page,
  }, testInfo) => {
    const baseline = await viewportShot(page, '/');
    const identical = await viewportShot(page, '/');
    const regressed = await viewportShot(page, '/?variant=v2');

    const vsIdentical = pixelDiff(baseline, identical);
    const vsRegressed = pixelDiff(baseline, regressed);

    await testInfo.attach('baseline.png', { body: baseline, contentType: 'image/png' });
    await testInfo.attach('regressed.png', { body: regressed, contentType: 'image/png' });
    await testInfo.attach('diff-baseline-vs-regressed.png', {
      body: vsRegressed.png,
      contentType: 'image/png',
    });

    // An identical redeploy must not raise a false positive.
    expect(vsIdentical.pixels, 'two identical builds should be visually identical').toBeLessThan(
      50,
    );

    // A regressed deploy must produce a clear, unmistakable diff.
    expect(
      vsRegressed.pixels,
      'the regressed build should differ substantially from the baseline',
    ).toBeGreaterThan(1000);
  });
});

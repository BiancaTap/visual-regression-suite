import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 4173);
const isCI = !!process.env.CI;

/**
 * Visual-regression configuration. The priorities are determinism (so a diff
 * means a real UI change, not rendering noise) and platform-locked baselines.
 *
 * Screenshots are OS-specific — font rasterisation differs between platforms —
 * so baselines are tagged by platform and CI runs on the SAME OS they were
 * generated on (see .github/workflows/ci.yml → windows-latest). The
 * production-scale alternative is to generate and run inside the Playwright
 * Docker image so Linux baselines match Linux CI; that's noted in the README.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  workers: isCI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],

  // Baselines live in one tidy tree, scoped by project and platform.
  snapshotPathTemplate: 'snapshots/{projectName}/{platform}/{arg}{ext}',

  expect: {
    toHaveScreenshot: {
      // Disable animations and hide the text caret so nothing moves between
      // runs. A small pixel-ratio tolerance absorbs sub-pixel anti-aliasing
      // differences between the local machine and the CI runner without hiding
      // real regressions (which change far more than 2% of the pixels).
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      maxDiffPixelRatio: 0.02,
    },
  },

  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
  },

  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
  ],

  webServer: {
    command: 'node app/server.mjs',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 30_000,
    env: { PORT: String(PORT) },
  },

  outputDir: 'test-results',
});

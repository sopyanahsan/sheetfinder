import { defineConfig } from '@playwright/test';

// End-to-end tests run against a real Express + Postgres (PGlite) instance with a freshly
// seeded throwaway database (tests/.tmp-e2e/pglite/) served on 127.0.0.1:3210.
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './tests/.tmp-e2e/results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3210',
    viewport: { width: 1360, height: 910 },
    locale: 'id-ID',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: 'http://127.0.0.1:3210/api/health',
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/update',
  timeout: 90000,
  expect: { timeout: 12000 },
  workers: 1,
  use: {
    viewport: { width: 390, height: 844 },
    channel: process.env.GYM_TEST_BROWSER_CHANNEL || undefined,
    serviceWorkers: 'allow',
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] },
  },
});

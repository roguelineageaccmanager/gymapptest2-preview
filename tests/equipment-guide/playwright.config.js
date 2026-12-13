import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.js',
  workers: 1,
  timeout: 30000,
  expect: { timeout: 8000 },
  use: {
    channel: process.env.GYM_TEST_BROWSER_CHANNEL || undefined,
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  },
});

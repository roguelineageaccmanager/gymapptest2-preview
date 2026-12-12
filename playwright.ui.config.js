import { defineConfig, devices } from '@playwright/test';

const local = 'http://127.0.0.1:4177';
const baseURL = process.env.PREVIEW_UI_URL || local;

export default defineConfig({
  testDir: './tests/ui',
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    ...devices['Pixel 7'],
    baseURL,
    channel: process.env.GYM_TEST_BROWSER_CHANNEL || undefined,
    serviceWorkers: 'block',
  },
  webServer: process.env.PREVIEW_UI_URL ? undefined : {
    command: 'node tools/serve.mjs',
    url: local,
    reuseExistingServer: false,
    env: { PORT: '4177' },
  },
});

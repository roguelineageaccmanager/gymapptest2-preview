import { test, expect } from '@playwright/test';
import { build, server, workerReady } from './fixture.js';

test('installed Preview opens Training insights offline and can switch weeks and muscles', async ({page,context}) => {
  const site = await server(build('A'));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();

    // Visit Analytics for the first time after the offline reload.
    await context.setOffline(true);
    const response = await page.reload();
    expect(response.fromServiceWorker()).toBe(true);
    await page.locator('.nav-btn[data-page=stats]').click();
    await page.locator('[data-stats-tab=analytics]').click();
    const panel = page.locator('[data-training-insights]');
    for (const weeks of [4, 8, 12]) {
      const option = panel.locator(`[data-insight-weeks="${weeks}"]`);
      await option.click();
      await expect(option).toHaveAttribute('aria-pressed','true');
      await expect(panel.locator('[data-insight-chart]')).toBeVisible();
    }

    const other = panel.locator('button[data-insight-muscle][aria-pressed=false]:enabled').first();
    const muscle = await other.getAttribute('data-insight-muscle');
    await other.click();
    await expect(panel.locator('button[data-insight-muscle][aria-pressed=true]')).toHaveAttribute('data-insight-muscle',muscle);
    await expect(panel.locator('[data-insight-exercises]')).toContainText(/\S/);
    await expect(panel.locator('[data-insight-chart]')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false);
    await site.close();
  }
});

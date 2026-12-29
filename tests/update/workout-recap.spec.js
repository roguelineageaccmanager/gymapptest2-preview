import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { build, server, workerReady } from './fixture.js';

test('workout recap opens a saved log and exports both PNG layouts after an offline restart', async ({page,context}) => {
  const site = await server(build('A'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    const previous = await page.evaluate(async () => {
      const {state} = await import('./js/state.js');
      return Object.keys(state.logs).sort().at(-1);
    });
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await page.evaluate(async date => { (await import('./js/ui/calendar.js')).openDay(date); }, previous);
    const day = page.locator('.day-sheet');
    await day.locator('[data-recap]').first().click();
    const recap = page.locator('.workout-recap');
    await expect(recap.locator('.recap-totals')).toBeVisible();
    await recap.locator('[data-recap-share]').click();
    const share = page.locator('.recap-share');
    const images = [];
    for (const style of ['summary','performance']) {
      await share.locator('[data-card-style=' + style + ']').click();
      const pending = page.waitForEvent('download');
      await share.locator('[data-recap-download]').click();
      const file = await pending;
      expect(file.suggestedFilename()).toBe('workout-' + previous + '-' + style + '.png');
      const bytes = await readFile(await file.path());
      expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080,1920]);
      images.push(bytes);
    }
    expect(images[0].equals(images[1])).toBe(false);
    await page.goBack();
    await expect(share).toHaveCount(0);
    await page.goBack();
    await expect(recap).toHaveCount(0);
    await day.locator('[data-log-options]').first().click();
    await expect(page.locator('.workout-options [data-option=edit]')).toBeEnabled();
    await expect(page.locator('.workout-options [data-option=del]')).toBeEnabled();
  } finally { await site.close(); }
});

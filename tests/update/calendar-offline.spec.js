import {test,expect} from '@playwright/test';
import {build,server,workerReady} from './fixture.js';

test('installed Preview can open the calendar story and make a PNG offline',async ({page,context})=>{
  const site=await server(build('A'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await page.evaluate(async()=>{
      const {state,saveSettings}=await import('./js/state.js');
      state.settings.calendarView='years';
      saveSettings();
    });
    await context.setOffline(true);
    await page.reload();
    await page.locator('.nav-btn[data-page=stats]').click();
    await page.locator('[data-stats-tab=calendar]').click();
    await page.locator('[data-calendar-recap]').first().click();
    await expect(page.locator('.story-hero')).toBeVisible();
    await page.locator('[data-story-share]').click();
    await expect(page.locator('.stats-share canvas')).toHaveAttribute('width','1080');
    await expect(page.locator('[data-recap-download]')).toBeEnabled();
  } finally { await site.close(); }
});

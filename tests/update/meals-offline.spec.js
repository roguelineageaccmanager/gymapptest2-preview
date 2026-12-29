import {test, expect} from '@playwright/test';
import {build, server, workerReady} from './fixture.js';

test('first food search and score use the installed catalogue offline', async ({page,context})=>{
  const site=await server(build('meals'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await context.setOffline(true);
    await page.locator('.nav-btn[data-page=diet]').click();
    // Keep the new food separate from any sample diary entries.
    await page.locator('[data-diet-action=next]').click();
    await page.locator('[data-meal=Breakfast] [data-diet-action=add]').click();
    await page.locator('[data-food-method=search]').click();
    await page.locator('[data-food-query]').fill('oats');
    await page.locator('[data-food-hit="0"]').click();
    await expect(page.locator('.food-sheet [name=fiber]')).toHaveValue('10.983');
    await page.locator('.food-sheet [type=submit]').click();
    await page.locator('[data-meal=Breakfast] [data-meal-score]').click();
    await expect(page.locator('.quality-table [data-quality]')).toHaveCount(3);
    await expect(page.locator('[data-quality=fiber]')).toContainText('10.98 g');
  } finally {
    await context.setOffline(false);
    await site.close();
  }
});

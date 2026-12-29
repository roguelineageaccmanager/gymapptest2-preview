import {test, expect} from '@playwright/test';
import {build, server, workerReady} from './fixture.js';

test('manual food entry and nutrition scores work offline on the installed app', async ({page,context})=>{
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
    await expect(page.locator('[data-food-method=search]')).toHaveCount(0);
    await page.locator('[data-food-method=manual]').click();
    const food=page.locator('.food-sheet');
    await food.locator('[name=food]').fill('Offline oats');
    await food.locator('[name=foodBasis]').selectOption('g');
    await expect(food.locator('[name=portions]')).toHaveValue('100');
    await food.locator('.nutrition-details summary').click();
    const nutrients={kcal:348,protein:13.22,carbs:53.3,fat:6.65,fiber:10.983,saturatedFat:1.34,saltGrams:0.00495};
    for(const [key,value] of Object.entries(nutrients)) await food.locator(`[name=${key}]`).fill(String(value));
    await food.locator('[type=submit]').click();
    await expect(page.locator('[data-meal=Breakfast]')).toContainText('348 kcal');
    await page.locator('[data-meal=Breakfast] [data-meal-score]').click();
    await expect(page.locator('.quality-table [data-quality]')).toHaveCount(3);
    await expect(page.locator('[data-quality=fiber]')).toContainText('10.98 g');
  } finally {
    await context.setOffline(false);
    await site.close();
  }
});

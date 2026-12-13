import { test, expect } from '@playwright/test';
import { build, server, workerReady } from './fixture.js';

test('preview guide works offline from Training, search and read-only exercise details', async ({page,context}) => {
  const site = await server(build('guide'));
  try {
    await page.setViewportSize({width:320,height:740});
    await page.goto(site.url);
    await workerReady(page);
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();

    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-settings-section=training]').click();
    await page.locator('[data-guide-library]').click();
    const library=page.locator('.guide-library');
    await expect(library.locator('[data-guide-visual] img').first()).toHaveJSProperty('complete', true);
    await expect(library.locator('[data-photo-ready]').first()).toBeVisible();
    await library.getByRole('tab',{name:'Exercises'}).click();
    await expect(library.locator('.guide-list-thumb').first()).toBeVisible();
    await library.locator('[data-guide-search=exercises]').fill('leg extension');
    await library.locator('[data-guide-exercise="leg extension"]').click();
    const detail=page.locator('.exercise-guide-sheet');
    await expect(detail).toBeVisible();
    await expect(detail.getByRole('button',{name:'Add exercise'})).toHaveCount(0);
    const picture = detail.locator('[data-guide-pictures] img').first();
    await expect(picture).toHaveJSProperty('naturalWidth',360);
    await context.setOffline(true);
    await detail.getByRole('tab',{name:'Equipment'}).click();
    await detail.locator('[data-guide-gear]').first().click();
    await expect(page.locator('.guide-detail')).toBeVisible();
    await page.goBack();
    await expect(detail).toBeVisible();
    await page.goBack();
    await expect(library.locator('[data-guide-search=exercises]')).toHaveValue('leg extension');
    await library.locator('[data-guide-exercise="leg extension"]').click();
    await expect(picture).toHaveJSProperty('naturalWidth',360);
    await page.goBack();
    await context.setOffline(false);
    await library.locator('[data-guide-search=exercises]').fill('upright cable row');
    await library.locator('[data-guide-exercise="upright cable row"]').click();
    await detail.locator('[data-guide-attachment]').selectOption('rope');
    await expect(picture).toHaveAttribute('src',/held\/upright-row--rope-1.webp/);
    await expect(picture).toHaveJSProperty('naturalWidth',320);
    await expect(detail.locator('.exercise-guide-content').evaluate(el=>el.scrollWidth <= el.clientWidth)).resolves.toBeTruthy();
  } finally { await site.close(); }
});

import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { updateArtifacts } from '../../tools/sw-hash.mjs';
import { build, server, workerReady, manualCheck, openOffer, applyOffer } from './fixture.js';

test('new workout icons survive an offline reload after viewing both sizes', async ({page,context}) => {
  const site = await server(build('base-icons'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    for (const offline of [false,true]) {
      if (offline) {
        await context.setOffline(true);
        expect((await page.reload()).fromServiceWorker()).toBe(true);
      }
      await page.locator('.nav-btn[data-page=plan]').click();
      await page.locator('[data-edit="Logging sampler"]').click();
      const row = page.locator('[data-ex="Barbell Bench Press"]');
      const checkIcon = async (target,role) => {
        const img = target.locator('.exercise-guide-thumb');
        await expect(img).toHaveAttribute('src',new RegExp('/icons/agent2/barbell-bench-press-'+role+'\\.webp$'));
        await expect(img).toHaveAttribute('data-cutout','ready');
      };
      await checkIcon(row,'thumb');
      await row.locator('[data-open-exercise]').click();
      await checkIcon(page.locator('.plan-target-summary'),'large');
    }
  } finally {
    await context.setOffline(false);
    await site.close();
  }
});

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
    await expect(picture).toHaveAttribute('src', /positions\/leg-extension-1\.webp$/);
    await expect(picture).toHaveJSProperty('naturalWidth',480);
    await context.setOffline(true);
    await detail.getByRole('tab',{name:'Equipment'}).click();
    await detail.locator('[data-guide-gear]').first().click();
    await expect(page.locator('.guide-detail')).toBeVisible();
    await page.goBack();
    await expect(detail).toBeVisible();
    await page.goBack();
    await expect(library.locator('[data-guide-search=exercises]')).toHaveValue('leg extension');
    await library.locator('[data-guide-exercise="leg extension"]').click();
    await expect(picture).toHaveAttribute('src', /positions\/leg-extension-1\.webp$/);
    await expect(picture).toHaveJSProperty('naturalWidth',480);
    await page.goBack();
    await context.setOffline(false);
    await library.locator('[data-guide-search=exercises]').fill('upright cable row');
    await library.locator('[data-guide-exercise="upright cable row"]').click();
    await detail.locator('[data-guide-attachment]').selectOption('rope');
    await expect(picture).toHaveAttribute('src',/agent3-cable\/upright-cable-row--rope-start\.webp$/);
    await expect(picture).toHaveJSProperty('naturalWidth',480);
    await expect(detail.locator('.exercise-guide-content').evaluate(el=>el.scrollWidth <= el.clientWidth)).resolves.toBeTruthy();
  } finally { await site.close(); }
});
test('a position-only update replaces cached bytes at the same URL and stays offline', async ({page,context}) => {
  const first = build('positions');
  const path = 'assets/guide/positions/grips/t-bar-row--close-1.webp';
  const replacement = first.file('assets/guide/positions/grips/t-bar-row--wide-1.webp');
  const file = name => name === path ? replacement : first.file(name);
  const updated = updateArtifacts(first.file('sw.js').toString(), file);
  const next = JSON.parse(updated.manifest);
  expect(next.version).toBe(first.identity.version);
  expect(next.build).not.toBe(first.identity.build);
  const site = await server(first);
  const hash = data => createHash('sha256').update(data).digest('hex');
  const fetched = () => page.evaluate(async path => {
    const bytes = await (await fetch(path)).arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
  },path);
  try {
    await page.goto(site.url);
    await workerReady(page);
    expect(await fetched()).toBe(hash(first.file(path)));
    site.publish({file:name=>name==='sw.js' ? updated.worker : name==='Version' ? updated.manifest : file(name)});
    await manualCheck(page);
    await openOffer(page);
    await Promise.all([page.waitForEvent('load'), applyOffer(page)]);
    await workerReady(page);
    expect(await fetched()).toBe(hash(replacement));
    await context.setOffline(true);
    expect(await fetched()).toBe(hash(replacement));
  } finally { await site.close(); }
});

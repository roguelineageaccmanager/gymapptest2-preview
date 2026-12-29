import { test, expect } from '@playwright/test';
import { build, server, workerReady, manualCheck, openOffer, applyOffer, expectRevision } from './fixture.js';

test.use({ viewport: { width: 1000, height: 900 } });

const appFrame = async page => (await page.locator('iframe').first().elementHandle()).contentFrame();

test('one signed-out phone updates without closing a different Preview window', async ({page,context}) => {
  const site = await server(build('A'));
  try {
    await page.setViewportSize({width:410,height:904});
    await page.goto(site.url + 'phone.html');
    const app = await appFrame(page);
    await workerReady(app);
    await expect(app.locator('#accountGateTitle')).toBeVisible();
    expect(await app.evaluate(() => innerWidth)).toBe(390);
    const other = await context.newPage();
    await other.goto(site.url + 'phone.html');
    const peer = await appFrame(other);
    await workerReady(peer);
    await peer.evaluate(() => {
      const field = document.createElement('input');
      field.id = 'unsaved-test';
      field.value = 'unfinished set';
      document.body.append(field);
    });
    await page.bringToFront();
    site.publish(build('B'));
    await page.locator('#checkPreview').click();
    await openOffer(app);
    await applyOffer(app);
    await expect(page.locator('meta[name=test-revision]')).toHaveAttribute('content','B');
    await expectRevision(await appFrame(page),'B');
    await expectRevision(peer,'A');
    await expect(peer.locator('#unsaved-test')).toHaveValue('unfinished set');
  } finally { await site.close(); }
});

test('phone wrapper upgrades both documents and preserves the preview account and checked workout', async ({ page }) => {
  const site = await server(build('A'));
  try {
    await page.goto(site.url + 'phone.html');
    let app = await appFrame(page);
    await workerReady(app);
    await expect(app.getByRole('button',{name:'Update Preview',exact:true})).toHaveCount(0);
    await app.getByRole('button', {name:'Try a demo account'}).click();
    await app.locator('[data-create-demo="lab"]').click();
    await expect.poll(() => new URL(app.url()).searchParams.has('demo-account')).toBe(true);
    const demo = new URL(app.url()).searchParams.get('demo-account');
    await expect(app.locator('#bottomNav')).toBeVisible();
    await app.evaluate(async () => {
      const { state, savePlan, saveSettings } = await import('./js/state.js');
      state.workouts.UpdateTest = [{name:'Leg Press',sets:3,target:'8–12',rest:90,warmupSets:1}];
      state.schedule[(new Date().getDay()+6)%7] = 'UpdateTest';
      Object.assign(state.settings,{weightPicker:false,rotation:{on:false}});
      saveSettings();
      savePlan();
    });
    await app.locator('[data-start-now="UpdateTest"]').click();
    await app.locator('[data-skip-warmup]').click();
    await expect(app.locator('#sessionMain')).toHaveText('Finish workout');
    const row = app.locator('.set-row:not([data-warmup])').first();
    await row.locator('.w').fill('50');
    await row.locator('.r').fill('13');
    await row.locator('.d').check();
    const unfinished = app.locator('.set-row:not([data-warmup])').nth(1);
    await unfinished.locator('.r').fill('7');
    const recoveryOpened = page.context().waitForEvent('page');
    await page.getByRole('link', {name:'Refresh preview'}).click();
    const recovery = await recoveryOpened;
    await expect(recovery.getByRole('heading', {name:'Refresh Gym Tracker Preview'})).toBeVisible();
    expect(new URL(recovery.url()).searchParams.get('demo-account')).toBe(demo);
    await expect(app.locator('#sessionMain')).toHaveText('Finish workout');
    await recovery.close();
    site.publish(build('B'));
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href','icon-192.png');
    await page.locator('#checkPreview').click();
    await expect.poll(() => app.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting))).toBe(true);
    await expect(app.locator('#updateBanner')).toBeHidden();
    await app.evaluate(async () => (await import('./js/native.js')).installLatestUpdate());
    await expect(app.getByText('Finish and save your workout before updating.')).toBeVisible();
    await expect(row.locator('.d')).toBeChecked();
    await expect(row.locator('.r')).toHaveValue('13');
    await expect(unfinished.locator('.r')).toHaveValue('7');
    await expectRevision(app, 'A');

    await app.locator('#sessionMain').click();
    await app.getByRole('button', {name:'Save workout', exact:true}).click();
    await expect(app.locator('#session')).toBeHidden();
    await app.locator('.workout-recap').getByRole('button',{name:'Done',exact:true}).click();
    await expect(app.getByRole('button',{name:'Update Preview',exact:true})).toHaveCount(0);
    await manualCheck(app);
    await openOffer(app);
    await applyOffer(app);
    await expect(page.locator('meta[name=test-revision]')).toHaveAttribute('content', 'B');
    app = await appFrame(page);
    await expectRevision(app, 'B');
    expect(new URL(app.url()).searchParams.get('demo-account')).toBe(demo);
    await expect(app.locator('#bottomNav')).toBeVisible();
    expect(await app.evaluate(async () => {
      const { state } = await import('./js/state.js');
      return Object.values(state.logs).flat().some(log => log.exercises.some(exercise =>
        exercise.sets.some(set => +set.r === 13 && set.done)));
    })).toBe(true);
    await expect(app.locator('#updateBanner')).toBeHidden();
    await app.locator('[data-saved-options]').click();
    await app.locator('.workout-options [data-option=edit]').click();
    const saved = app.locator('.work-sets .set-row').first();
    await expect(saved.locator('.d')).toBeChecked();
    await expect(saved.locator('.r')).toHaveValue('13');
  } finally { await site.close(); }
});

test('switching phone layouts keeps each demo separate and updates the recovery link', async ({page}) => {
  const site = await server(build('A'));
  try {
    await page.goto(site.url + 'phone.html');
    const startDemo = async frame => {
      await frame.locator('#previewEntryDemo').click();
      await frame.locator('[data-create-demo="lab"]').click();
      await expect(frame.locator('#page-today')).toBeVisible();
      return new URL(frame.url()).searchParams.get('demo-account');
    };
    const first = await startDemo(await appFrame(page));
    const two = page.getByRole('link', {name:'Two phones'});
    await expect(two).toHaveAttribute('href',new RegExp('demo-account=' + first));
    await two.click();
    await expect(page.locator('iframe')).toHaveCount(2);
    const [,a,b] = page.frames();
    await expect(a.locator('#page-today')).toBeVisible();
    expect(new URL(a.url()).searchParams.get('demo-account')).toBe(first);
    expect(new URL(b.url()).searchParams.has('demo-account')).toBe(false);
    const second = await startDemo(b);
    expect(second).not.toBe(first);
    const recovery = page.getByRole('link',{name:'Refresh preview'});
    await expect(recovery).toHaveAttribute('href',new RegExp('secondDemo=' + second));
    const target = new URL(await recovery.getAttribute('href'),site.url);
    expect(target.searchParams.get('demo-account')).toBe(first);
    expect(target.searchParams.get('phones')).toBe('2');
    await page.getByRole('link',{name:'One phone'}).click();
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(page.frameLocator('iframe').locator('#page-today')).toBeVisible();
    expect(new URL((await appFrame(page)).url()).searchParams.get('demo-account')).toBe(first);
  } finally { await site.close(); }
});

test('Two phones blocks activation while the second preview frame is present', async ({ page }) => {
  const site = await server(build('A'));
  try {
    await page.goto(site.url + 'phone.html?phones=2');
    const app = await appFrame(page);
    const second = await (await page.locator('iframe').nth(1).elementHandle()).contentFrame();
    await Promise.all([workerReady(app), workerReady(second)]);
    site.publish(build('B'));
    await manualCheck(app);
    await openOffer(app);
    await applyOffer(app);
    await expect(app.getByText('Finish in other Gym Tracker windows, close them, then try again.')).toBeVisible();
    await expectRevision(app, 'A');
    await expectRevision(second, 'A');
    await page.getByRole('link', {name:'One phone'}).click();
    const single = await appFrame(page);
    await manualCheck(single);
    await openOffer(single);
    await applyOffer(single);
    await expect(page.locator('meta[name=test-revision]')).toHaveAttribute('content', 'B');
  } finally { await site.close(); }
});

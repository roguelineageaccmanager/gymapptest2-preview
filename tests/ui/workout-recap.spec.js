import { test, expect } from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const origin = new URL(baseURL).origin;
  await page.context().route('**/*', route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.context().routeWebSocket(/.*/, socket => socket.close());
  page.on('pageerror', error => { throw error; });
});

async function demo(page, theme) {
  await page.goto('/');
  await page.getByRole('button',{name:theme, exact:true}).click();
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
}

async function fits(sheet) {
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate(form => {
    const rect = form.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth + 1 &&
      [form,...form.querySelectorAll('.sheet-body,button,table')].every(el => el.scrollWidth <= el.clientWidth + 1);
  })).toBe(true);
}

for (const [width,height,theme] of [[320,568,'Gray'],[390,844,'White'],[430,932,'Lime']]) {
  test('workout recap compares equivalent sessions and isolates same-day records at ' + width, async ({page}) => {
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:width === 320 ? 'reduce' : 'no-preference'});
    await demo(page,theme);
    const original = await page.evaluate(async () => {
      const {state,saveLogs} = await import('./js/state.js');
      const {ymd} = await import('./js/core/dates.js');
      const date = ymd();
      const session = (hour, kg) => ({
        id:crypto.randomUUID(), time:date + 'T' + hour + ':00:00', duration:1200,
        day:'Push and pull', exercises:[{name:'Barbell Bench Press',target:'10',
          sets:[{w:String(kg),r:'10',done:true}],warmups:[{w:'110',r:'1',done:true}]}],
      });
      state.logs[date] = [session(10,80),session(12,90)];
      saveLogs();
      return JSON.stringify(state.logs);
    });
    const hero = page.locator('#page-today .hero-card.done');
    await expect(hero.locator('[data-recap]')).toHaveCount(2);
    await expect(hero).toHaveCSS('background-color',await page.locator('#page-today .week').evaluate(el => getComputedStyle(el).backgroundColor));
    await expect(hero.locator('.hero-rank')).toHaveCSS('color',await hero.locator('.hero-title').evaluate(el => getComputedStyle(el).color));
    await hero.locator('[data-recap]').last().click();
    const sheet = page.locator('.workout-recap');
    await expect(sheet.locator('.recap-records')).toContainText('90 kg');
    await expect(sheet.locator('.recap-records')).toContainText('was 80 kg');
    await expect(sheet.locator('.recap-muscles')).toContainText('Chest');
    await sheet.locator('.recap-compare summary').click();
    await expect(sheet.locator('tbody tr').filter({hasText:'Volume'}).locator('td')).toHaveText(['800','900','+100']);
    await sheet.locator('.recap-lifts summary').click();
    await expect(sheet.locator('.recap-lifts li')).toContainText('+200');
    await fits(sheet);
    await page.evaluate(() => {
      Object.defineProperties(navigator, {
        canShare:{value:({files}) => files.length === 1 && files[0].type === 'image/png'},
        share:{value:async ({files}) => { window.sharedFile = files[0].name; }},
      });
    });
    await sheet.locator('[data-recap-share]').click();
    const share = page.locator('.recap-share');
    await share.locator('[data-card-style=performance]').click();
    await expect(share.locator('canvas')).toHaveAttribute('aria-label',/performance/);
    await expect(share.locator('[data-recap-download]')).toBeEnabled();
    await fits(share);
    expect(await page.evaluate(() => window.sharedFile)).toBeUndefined();
    await share.getByRole('button',{name:'Share',exact:true}).click();
    expect(await page.evaluate(() => window.sharedFile)).toMatch(/-performance\.png$/);
    await share.locator('[data-sheet-close]').click();
    await sheet.getByRole('button',{name:'Done'}).click();
    await expect(sheet).toHaveCount(0);
    await hero.locator('[data-recap]').first().click();
    await expect(sheet.locator('.recap-records')).toContainText('80 kg');
    await expect(sheet.locator('.recap-compare')).toHaveCount(0);
    expect(await page.evaluate(async () => JSON.stringify((await import('./js/state.js')).state.logs))).toEqual(original);
  });
}

test('saving a workout opens one recap and editing the log does not replay it', async ({page}) => {
  await demo(page,'White');
  await page.evaluate(async () => {
    const {state,saveSettings} = await import('./js/state.js');
    Object.assign(state.settings,{weightPicker:false,restTimers:false,autoWarmup:false});
    saveSettings();
  });
  await page.locator('[data-start-now="Logging sampler"]').click();
  await page.locator('.ex-card').first().locator('[data-skip-warmup]').click();
  const first = page.locator('.work-sets tbody tr').first();
  await first.locator('.w').fill('95');
  await first.locator('.r').fill('10');
  await first.locator('.d').check();
  const finish = async () => {
    await page.locator('#sessionMain').click();
    await page.getByRole('button',{name:'Save workout',exact:true}).click();
    await expect(page.locator('#session')).toBeHidden();
  };
  await finish();
  const recap = page.locator('.workout-recap');
  await expect(recap).toHaveAccessibleName('Workout saved');
  await expect(recap.locator('.recap-records')).toContainText('95 kg');
  await recap.getByRole('button',{name:'Done'}).click();
  const options = page.locator('.hero-card.done [data-saved-options]');
  await expect(options).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await options.click();
  await page.locator('.workout-options [data-option=view]').click();
  await expect(page.locator('.day-sheet .log-session')).toContainText('95 kg');
  await page.locator('.day-sheet [data-sheet-close]').click();
  await options.click();
  await page.locator('.workout-options [data-option=edit]').click();
  await expect(first.locator('.d')).toBeChecked();
  await first.locator('.r').fill('9');
  await finish();
  await expect(page.locator('#toast')).toContainText('Workout saved');
  await expect(recap).toHaveCount(0);
  await page.reload();
  await page.locator('.hero-card.done [data-recap]').click();
  await expect(recap.locator('.recap-totals')).toContainText('855');
});

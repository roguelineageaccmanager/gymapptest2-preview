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

test('Calendar opens the current month and keeps same-day workout details and actions separate', async ({page}) => {
  await page.setViewportSize({width:320,height:640});
  await page.clock.setFixedTime(new Date(2026,0,10,12));
  await demo(page,'Gray');
  await page.evaluate(async () => {
    const {state,saveLogs} = await import('./js/state.js');
    const workout = (hour, kg) => ({
      id:crypto.randomUUID(), time:'2025-12-30T'+hour+':00:00', duration:1200,
      day:'Full body strength and conditioning', exercises:[{
        name:'Barbell Bench Press',target:'8',
        warmups:[{w:'20',r:'10',done:true}],
        sets:[{w:kg,r:'8',done:true},{w:kg,r:'8',done:true},
          {w:kg,r:'8',done:true,note:'Pause at the bottom'},{w:kg,r:'6',done:false}],
      }],
    });
    state.logs = {'2025-12-30':[workout(10,'55'),workout(16,'65')]};
    saveLogs();
  });
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.locator('[data-stats-tab=calendar]').click();
  const month = page.locator('[data-pick-month]').first();
  await expect(month).toHaveText('January 2026');
  await month.click();
  await page.getByRole('option',{name:'December 2025'}).click();
  await expect(month).toHaveText('December 2025');
  await page.locator('.cal-month [data-day="2025-12-30"]').click();
  const day = page.locator('.day-sheet');
  await fits(day);
  await expect(day.locator('h2').first()).toContainText('2025');
  const logs = day.locator('.log-session');
  await expect(logs).toHaveCount(2);
  await expect(logs.first().locator('.setup-art')).toBeVisible();
  await expect(logs.first().locator('.log-warmups')).toContainText('20 kg');
  await expect(logs.first()).toContainText('2 × 8 reps · 55 kg');
  await expect(logs.first()).toContainText('Pause at the bottom');
  await expect(logs.first()).toContainText('Unfinished');
  const more = logs.last().locator('[data-log-options]');
  await expect(more).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await more.click();
  await page.goBack();
  await expect(page.locator('.workout-options')).toHaveCount(0);
  await more.click();
  await page.locator('.workout-options [data-option=del]').click();
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  const loads = () => page.evaluate(async () => (await import('./js/state.js')).state.logs['2025-12-30'].map(s=>s.exercises[0].sets[0].w));
  await expect.poll(loads).toEqual(['55']);
  await page.locator('#toast .toast-action').click();
  await expect.poll(loads).toEqual(['55','65']);
  await page.locator('.cal-month [data-day="2025-12-30"]').click();
  await more.click();
  await page.locator('.workout-options [data-option=edit]').click();
  await expect(page.locator('.work-sets tbody tr .w').first()).toHaveValue('65');
});

test('Analytics compares the selected weigh-in against its own history and restores recent exercises', async ({page}) => {
  await page.clock.setFixedTime(new Date(2026,0,10,12));
  await demo(page,'White');
  await page.evaluate(async () => {
    const {state,saveWeights} = await import('./js/state.js');
    state.weights = [{date:'2025-12-05',weight:75},{date:'2025-12-20',weight:74},{date:'2026-01-10',weight:76}];
    saveWeights();
  });
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.locator('[data-stats-tab=analytics]').click();
  const chart = page.locator('#weightCard'), points = chart.locator('[data-chart-point]');
  await expect(chart.locator('[data-weight-change]')).toHaveText('+2 kg since 20 Dec 2025');
  await points.nth(1).focus();
  await expect(chart.locator('[data-chart-date]')).toHaveText('20 Dec 2025');
  await expect(chart.locator('[data-weight-change]')).toHaveText('-1 kg since 5 Dec 2025');
  await points.first().focus();
  await expect(chart.locator('[data-weight-change]')).toBeEmpty();
  await chart.locator('[data-toggle-entries]').click();
  await expect(chart.getByRole('button',{name:'Delete weigh-in from 5 Dec 2025'})).toBeVisible();
  await page.locator('[data-find-lift]').click();
  const results = page.locator('#strengthExerciseResults');
  await expect(results.locator('[data-strength-lift]')).toHaveCount(5);
  await page.locator('#strengthSearch').fill('missing exercise');
  await expect(results).toContainText('No matching exercises');
  await page.locator('#strengthSearch').clear();
  await expect(results).toContainText('Recent exercises');
});

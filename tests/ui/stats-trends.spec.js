import { test, expect } from '@playwright/test';

test.beforeEach(async({page, baseURL})=>{
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.setViewportSize({width:320,height:700});
  await page.clock.setFixedTime(new Date(2026,11,28,12));
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('.nav-btn[data-page=stats]').click();
});

test('Calendar prioritizes date and training status, keeps day details and keyboard selection',async({page})=>{
  await page.evaluate(async()=>{
    const {state} = await import('/js/state.js');
    state.bypass['2026-12-10']=true;
    state.scheduleHistory={'0000-00-00':{schedule:{0:'Monday',1:'Tuesday'}}};
  });
  await page.locator('[data-stats-tab=calendar]').click();
  const panel = page.locator('[data-calendar-panel]');
  const day = date=>panel.locator('[data-day="2026-12-'+date+'"]');
  await expect(panel.locator('.cal-day-rank,.cal-time,.cal-workout-badge,.cal-tag')).toHaveCount(0);
  await expect(day(28)).toHaveAttribute('aria-current','date');
  await expect(day(27)).toHaveAccessibleName(/trained.*rank.*30/);
  await expect(day(27).locator('.cal-status .icon')).toBeVisible();
  await expect(day(10)).toHaveClass(/bypass/);
  await expect(day(11)).toHaveClass(/rest/);
  await expect(day('08').locator('.cal-plan-mark')).toBeVisible();
  await day(28).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(day(27)).toBeFocused();
  await page.keyboard.press('Enter');
  const sheet = page.locator('.day-sheet');
  await expect(sheet.locator('.day-rank')).toContainText('Rank after this day');
  await expect(sheet.locator('.log-head')).toContainText('30:00');
  await page.keyboard.press('Escape');
  await expect(day(27)).toBeFocused();
  await expect(panel.locator('[data-visited]')).toHaveCount(1);
});

test('Analytics ranges, same-load reps, units, setup switch, day log and long histories',async({page})=>{
  await page.evaluate(async()=>{
    const {state} = await import('/js/state.js');
    const {ymd,addDays} = await import('/js/core/dates.js');
    const day = (w,r) => [{day:'Push',exercises:[
      {name:'Barbell Bench Press',target:'8',sets:[{w,r,done:true}]},
      {name:'Plank',target:'45 s',sets:[{w:0,r:r*5,done:true}]},
    ]}];
    state.logs={'2025-11-12':day(40,6),'2026-10-25':day(45,5),'2026-12-05':day(50,6),'2026-12-26':day(50,9)};
    state.weights=Array.from({length:1100},(_,i)=>({date:ymd(addDays(new Date(),i-1099)),weight:75+i/1000}));
    state.settings.weightUnit='lb';
  });
  await page.locator('[data-stats-tab=analytics]').click();
  const trend = page.locator('[data-exercise-trend]');
  const points = trend.locator('[data-chart-point]');
  await expect(points).toHaveCount(3);
  await expect(trend.locator('[data-chart-value]')).toHaveText('110.23');
  await expect(trend.locator('[data-chart-reps]')).toContainText('9');
  await page.locator('[data-stats-period="30"]').click();
  await expect(points).toHaveCount(2);
  await expect(trend.locator('[data-exercise-change]')).toContainText('+3 reps');
  await points.last().press('ArrowLeft');
  await expect(trend.locator('[data-chart-reps]')).toContainText('6');
  await expect(trend.locator('[data-chart-date]')).toContainText('5 Dec');
  await page.locator('[data-stats-period="0"]').click();
  await expect(points).toHaveCount(4);
  expect(await page.locator('#weightCard [data-chart-point]').count()).toBeLessThanOrEqual(66);
  await page.locator('[data-choose-series]').click();
  await page.getByRole('option',{name:/Plank/}).click();
  await expect(trend.locator('.big-num')).toContainText('45 s');
  await expect(trend.locator('[data-exercise-change]')).toContainText('+15 s');
  await trend.locator('[data-strength-lift]').click();
  await expect(page.locator('.strength-detail [data-lift-timeline]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trend.locator('[data-strength-lift]')).toBeFocused();
  await page.locator('#weightInput').fill('176.4');
  await page.locator('#weightForm button').click();
  await expect.poll(()=>page.evaluate(async()=>(await import('/js/state.js')).state.weights.at(-1).weight)).toBe(80);
});

test('Empty, hidden and sparse histories never show a made-up trend',async({page})=>{
  await page.evaluate(async()=>{
    const {state} = await import('/js/state.js');
    state.weights=[]; state.logs={};
  });
  await page.locator('[data-stats-tab=analytics]').click();
  const panel=page.locator('[data-stats-panel=analytics]');
  await expect(panel.locator('.chart')).toHaveCount(0);
  await expect(panel.locator('#weightInput')).toBeVisible();
  await page.evaluate(async()=>{
    const {state} = await import('/js/state.js');
    state.settings.hiddenStatsExercises=['Barbell Bench Press'];
    state.logs={'2025-10-01':[{day:'Early',exercises:[
      {name:'Barbell Bench Press',sets:[{w:56,r:6,done:true}]},
      {name:'Barbell Row',sets:[{w:42,r:6,done:true}]},
    ]}]};
    (await import('/js/ui/stats.js')).renderStats();
  });
  await expect(panel.locator('[data-exercise-trend]')).toContainText('No sets in this range');
  await page.locator('[data-stats-period="0"]').click();
  await expect(panel.locator('[data-exercise-trend]')).toContainText('One entry');
  await expect(panel.locator('[data-exercise-trend] svg.chart')).toHaveCount(0);
  await panel.locator('[data-choose-series]').click();
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText('Barbell Row');
});

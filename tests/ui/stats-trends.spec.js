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


test('Calendar keeps ranks and workout details readable at phone width',async({page})=>{
  await page.evaluate(async()=>{
    const {currentStrengthStats} = await import('/js/state.js');
    const stats = currentStrengthStats();
    // Cover the tier names using only the ephemeral demo snapshot.
    stats.history = stats.history.map((point,i)=>({...point,w:(i%10)*100}));
  });
  await page.locator('[data-stats-tab=calendar]').click();
  await expect(page.locator('[data-calendar-panel] .legend')).toHaveCount(0);
  await expect(page.locator('[data-day="2026-12-29"] .cal-food')).toHaveCount(0);
  const cells = page.locator('[data-calendar-panel] .cal-cell.logged.ranked');
  await expect(cells.locator('.cal-rank')).toContainText(['Iron 4','Bronze 4','Silver 4','Gold 4','Plat 4','Emrld 4','Dia 4','Master','GM','Chall']);
  const fits = await cells.evaluateAll(days=>days.every(day=>{
    const rank = day.querySelector('.cal-rank'), icon = day.querySelector('.rank-emblem.cal');
    return rank.offsetWidth > 0 && rank.scrollWidth <= rank.clientWidth &&
      icon.getBoundingClientRect().bottom <= rank.getBoundingClientRect().top &&
      day.querySelector('.cal-workout-badge')?.textContent && day.querySelector('.cal-time')?.textContent;
  }));
  expect(fits).toBe(true);
  const today = page.locator('[data-calendar-panel] .cal-cell.today');
  await today.press('ArrowLeft');
  const yesterday = page.locator('[data-calendar-panel] [data-day="2026-12-27"]');
  await expect(yesterday).toBeFocused();
  await expect(yesterday).toHaveAccessibleName(/food logged/);
  await expect(yesterday.locator('.cal-food svg')).toBeVisible();
  await yesterday.press('Enter');
  await expect(page.getByRole('button',{name:'Log another workout'}).locator('.icon')).toBeVisible();
  await expect(page.locator('.day-sheet .day-rank b')).toHaveText(await yesterday.locator('.cal-rank').innerText());
  await page.locator('.day-sheet [data-seg=day] [data-seg-tab="1"]').click();
  await expect(page.locator('.day-sheet .day-meals')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(yesterday).toBeFocused();
});

test('Analytics taps and drags snap to real dates across the plot',async({page})=>{
  await page.locator('[data-stats-tab=analytics]').click();
  for (const selector of ['[data-exercise-trend]', '#weightCard']) {
    const card = page.locator(selector), chart = card.locator('svg.chart');
    await chart.scrollIntoViewIfNeeded();
    const points = chart.locator('[data-chart-point]');
    const first = points.first(), middle = points.nth(Math.floor((await points.count() - 1) / 2));
    const box = await chart.boundingBox(), y = box.y + box.height * .16;
    const mid = await middle.boundingBox();
    await page.touchscreen.tap(mid.x + mid.width / 2 + 1, y);
    await expect(middle).toHaveAttribute('aria-pressed','true');
    await expect(card.locator('[data-chart-value]')).toHaveText(Number(await middle.getAttribute('data-value')).toLocaleString());
    await page.mouse.move(box.x + box.width - 4, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 2, y, {steps:5});
    await expect(first).toHaveAttribute('aria-pressed','true');
    await page.mouse.up();
    await expect(first).toBeFocused();
    await page.keyboard.press('End');
    await expect(points.last()).toHaveAttribute('aria-pressed','true');
    await expect(chart.locator('[tabindex="0"]')).toHaveCount(1);
  }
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

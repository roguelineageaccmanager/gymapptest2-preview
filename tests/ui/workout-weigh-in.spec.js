import {expect, test} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/, s => s.close());
  await page.setViewportSize({width:320,height:690});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
});

async function start(page, items, prior=null) {
  await page.evaluate(async ({items,prior}) => {
    const {state,savePlan,saveSettings,saveWeights} = await import('/js/state.js');
    const {ymd,addDays} = await import('/js/core/dates.js');
    Object.assign(state.settings,{weightPicker:false,weightUnit:'kg',restTimers:true,autoWarmup:false,weighInReminder:true});
    state.weights = prior ? [{date:ymd(addDays(new Date(),-1)),weight:prior}] : [];
    state.workouts['Test workout']=items;
    saveWeights(); savePlan(); saveSettings();
    (await import('/js/ui/session.js')).openSession('Test workout',undefined,{autoStart:true,fresh:true});
  }, {items,prior});
  return page.locator('#session .ex-card');
}

const weights = page => page.evaluate(async ()=>(await import('/js/state.js')).state.weights.map(x=>x.weight));

test('missing body weight prompts once, records in Stats and stays distinct from extra weight and assistance', async ({page}) => {
  const cards = await start(page,[{name:'Pull-Up',sets:1,target:'8',rest:60},{name:'Assisted Pull-Up',grip:'overhand',sets:1,target:'8',rest:90}]);
  const first = cards.first(), next = cards.last();
  await expect(first.locator('[data-log-body]')).toContainText('Add weight');
  await expect(next.locator('[data-session-position]')).toHaveCount(0);
  await expect(next.locator('.ex-target-line')).not.toContainText('Overhand');
  await first.locator('.work-sets .w').fill('5');
  await first.locator('.work-sets .r').fill('7');
  const check = first.locator('.work-sets .d');
  await check.click();
  const sheet = page.locator('.sheet-backdrop:not(.closing) .session-weight-sheet');
  await expect(sheet).toBeVisible();
  await expect(check).not.toBeChecked();
  await sheet.locator('input').fill('5');
  await sheet.locator('[type=submit]').click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button',{name:'Cancel'}).click();
  expect(await weights(page)).toEqual([]);
  await expect(page.locator('#restBar')).toBeHidden();
  await check.click();
  await sheet.locator('[name=weighIn]').fill('76.5');
  await sheet.locator('[type=submit]').click();
  await expect(check).toBeChecked();
  await expect(next.locator('[data-log-body]')).toContainText('76.5 kg');
  expect(await weights(page)).toEqual([76.5]);
  await page.reload();
  await expect(check).toBeChecked();
  await expect(next.locator('[data-log-body]')).toContainText('76.5 kg');
  await next.locator('.work-sets .w').fill('20');
  await next.locator('.work-sets .r').fill('8');
  await next.locator('.work-sets .d').check();
  await page.locator('#sessionMain').click();
  const save = page.locator('.sheet-backdrop:not(.closing) .workout-save-sheet');
  await expect(save.locator('summary')).toContainText('76.5 kg');
  await save.locator('summary').click();
  await save.locator('[name=weighIn]').fill('77');
  await save.locator('summary').click();
  await expect(save.locator('summary')).toContainText('77 kg');
  expect(await weights(page)).toEqual([76.5]);
  await save.getByRole('button',{name:'Save workout'}).click();
  await page.locator('.workout-recap').getByRole('button',{name:'Done'}).click();
  expect(await weights(page)).toEqual([77]);
  const lifts = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {ymd} = await import('/js/core/dates.js');
    return state.logs[ymd()].find(log=>log.day==='Test workout').exercises.map(e=>[e.bodyWeightKg,e.sets[0].w]);
  });
  expect(lifts).toEqual([[77,'5'],[77,'20']]);
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.locator('[data-stats-tab=analytics]').click();
  await expect(page.locator('#weightCard [data-chart-value]')).toHaveText('77');
});

test('previous weigh-in is reused and cancelling Finish leaves it intact', async ({page}) => {
  const cards = await start(page,[{name:'Pull-Up',sets:1,target:'8'}],82);
  await expect(cards.locator('[data-log-body]')).toContainText('82 kg');
  await cards.locator('.work-sets .w').fill('');
  await cards.locator('.work-sets .r').fill('8');
  await cards.locator('.work-sets .d').check();
  await page.locator('#sessionMain').click();
  const save = page.locator('.sheet-backdrop:not(.closing) .workout-save-sheet');
  await expect(save.locator('[name=weighIn]')).toBeVisible();
  await save.locator('[name=weighIn]').fill('80');
  await save.getByRole('button',{name:'Cancel'}).click();
  expect(await weights(page)).toEqual([82]);
  await expect(cards.locator('.work-sets .d')).toBeChecked();
  await page.locator('#sessionMain').click();
  await save.getByRole('button',{name:'Save workout'}).click();
  await expect(page.locator('.workout-recap')).toBeVisible();
  expect(await weights(page)).toEqual([82]);
});

test('left and right share a vertically centered number and the upcoming round stays editable', async ({page}) => {
  const cards = await start(page,[{name:'Incline Dumbbell Press',sets:2,target:'8'}]);
  const rows = cards.locator('.work-sets tbody tr');
  await expect(rows).toHaveCount(4);
  // Measure all three labels in one frame during the workout entrance animation.
  const offset = await rows.evaluateAll(([left,right])=>{
    const mid = el => {
      const box = el.getBoundingClientRect();
      return box.y + box.height/2;
    };
    const number = mid(left.querySelector('.set-round-number'));
    const sides = [left,right].map(tr=>mid(tr.querySelector('.set-label')));
    return Math.abs(number-(sides[0]+sides[1])/2);
  });
  expect(offset).toBeLessThan(1.5);
  const ink = index => rows.nth(index).locator('.w').evaluate(el=>getComputedStyle(el).color);
  expect(await ink(1)).toBe(await ink(0));
  expect(await ink(2)).not.toBe(await ink(0));
  await rows.nth(2).locator('.w').fill('24');
  await expect(rows.nth(2)).toHaveAttribute('aria-current','step');
  expect(await ink(2)).toBe(await ink(3));
  expect(await ink(2)).not.toBe(await ink(0));
});

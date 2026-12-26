import { test, expect } from '@playwright/test';

test.beforeEach(async ({page, baseURL}) => {
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.goto(new URL('index.html', baseURL).href);
});

async function enterDemo(page) {
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await expect(page.locator('[data-create-demo]')).toHaveCount(1);
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
}

test('one local demo resumes the same workouts and keeps older profiles separate', async ({page}) => {
  const entry = page.url();
  const old = await page.evaluate(() => {
    const id = crypto.randomUUID();
    localStorage.setItem('gymTrackerDemoIndex:A', JSON.stringify([{id, template:'timed', name:'Earlier timers'}]));
    localStorage.setItem('gymTrackerDemoA:' + id + ':gymCustomWorkouts', JSON.stringify({Saved:[]}));
    return id;
  });
  await enterDemo(page);
  const demo = page.url();
  const seeded = await page.evaluate(async () => {
    const {state, setWeight} = await import('./js/state.js');
    const {ymd, mondayIndex} = await import('./js/core/dates.js');
    const {CATALOG} = await import('./js/domain/catalog.js');
    const {needsSetup} = await import('./js/domain/attachments.js');
    const {bodyLoadMode, bodyWeightOn} = await import('./js/domain/exercise-logging.js');
    const names = new Set(CATALOG.map(item => item.name));
    const validHistory = Object.entries(state.logs).every(([date, sessions]) => sessions.every(({exercises}) =>
      exercises.every(ex => !bodyLoadMode(ex.name) || ex.bodyWeightKg === bodyWeightOn(state.weights, date))));
    setWeight(ymd(), 82);
    return {
      today:state.schedule[mondayIndex(new Date().getDay())],
      weekly:new Set(Object.values(state.schedule)).size,
      catalogue:Object.values(state.workouts).flat().every(ex => names.has(ex.name)),
      pending:Object.values(state.workouts).flat().filter(needsSetup).map(ex => ex.name),
      history:Object.keys(state.logs).length, validHistory,
    };
  });
  expect(seeded).toEqual({today:'Logging sampler',weekly:7,catalogue:true,pending:['Cable Curl','Plate-Loaded Leg Press','Leg Press'],history:14,validHistory:true});
  await page.goto(entry);
  await enterDemo(page);
  expect(page.url()).toBe(demo);
  const resumed = await page.evaluate(async id => ({
    accounts:JSON.parse(localStorage.getItem('gymTrackerDemoIndex:A')).length,
    previous:JSON.parse(localStorage.getItem('gymTrackerDemoA:' + id + ':gymCustomWorkouts')),
    weight:(await import('./js/state.js')).state.weights.at(-1).weight,
  }), old);
  expect(resumed).toEqual({accounts:2, previous:{Saved:[]}, weight:82});
  await page.goto(entry);
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await page.getByText('Earlier demos').click();
  await page.getByRole('button',{name:'Earlier timers'}).click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  expect(await page.evaluate(async () => (await import('./js/state.js')).state.workouts)).toEqual({Saved:[]});
});

test('the demo sampler saves bodyweight, assistance, added load, timed holds and both dumbbells', async ({page}) => {
  await page.setViewportSize({width:320,height:710});
  await enterDemo(page);
  await page.locator('.ready-start').click();
  for (const name of ['Pull-up','Plank','Incline Dumbbell Press','Assisted Pull-Up','Weighted Pull-Up']) {
    const title = page.getByRole('button',{name, exact:true});
    const card = page.locator('.ex-card').filter({has:title});
    if (await title.getAttribute('aria-expanded') === 'false') await title.click();
    if (name === 'Plank') {
      await expect(card.locator('.hold-clock')).toHaveAttribute('data-goal','30');
      await expect(card.locator('.work-sets [data-pick-reps]')).toHaveCount(0);
    }
    const checks = card.locator('.work-sets .check');
    await checks.first().click();
    if (name === 'Incline Dumbbell Press' && !await checks.last().locator('input').isChecked()) await checks.last().click();
  }
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const saved = await page.evaluate(async () => {
    const {state} = await import('./js/state.js');
    const {ymd} = await import('./js/core/dates.js');
    const {workingRowVolume} = await import('./js/domain/exercise-logging.js');
    return Object.fromEntries(state.logs[ymd()][0].exercises.filter(ex => ex.sets.some(row => row.done)).map(ex =>
      [ex.name,[ex.bodyWeightKg ?? null, ex.sets[0].r, ex.sets.reduce((sum,row) => sum + workingRowVolume(ex,row), 0)]]));
  });
  expect(saved).toEqual({
    'Pull-up':[80,'6',480],
    'Plank':[80,'30',0],
    'Incline Dumbbell Press':[null,'8',352],
    'Assisted Pull-Up':[80,'8',480],
    'Weighted Pull-Up':[80,'4',360],
  });
});

import {devices, test, expect} from '@playwright/test';

// The Next field dock appears on iOS when the numeric keyboard is open.
test.use({userAgent:devices['iPhone 13'].userAgent, reducedMotion:'reduce'});

async function startDemo(page, baseURL, exercises, width = 320) {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/, socket => socket.close());
  await page.setViewportSize({width,height:680});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async items => {
    const {state,savePlan,saveSettings} = await import('/js/state.js');
    Object.assign(state.settings,{weightPicker:false,restTimers:true,autoWarmup:false});
    state.workouts.TestWorkout = items;
    saveSettings();
    savePlan();
    (await import('/js/ui/session.js')).openSession('TestWorkout',undefined,{autoStart:true,fresh:true});
  }, exercises);
  return page.locator('#session .ex-card');
}

function rest(page) {
  return page.evaluate(async () => {
    const a = (await import('/js/ui/session.js')).getActive();
    return {due:a.status.restUntil, id:a.rest.rounds.at(-1)?.id};
  });
}

test('Review unfinished sets reopens the collapsed exercise and focuses the right row without moving rest', async ({page,baseURL}) => {
  const cards = await startDemo(page,baseURL,[
    {name:'Barbell Bench Press',sets:2,target:'8',rest:90,supersetNext:true},
    {name:'Single-Arm Lat Pulldown',attachment:'handle',unilateral:true,sets:2,target:'10'},
  ]);
  const rows = cards.first().locator('.work-sets tbody tr');
  await rows.first().locator('.w').fill('50');
  await rows.first().locator('.r').fill('8');
  await rows.first().locator('.d').check();
  const prior = await rest(page);
  await cards.first().locator('.exercise-title-link').click();
  await expect(rows.last()).toBeHidden();
  await page.locator('#sessionMain').click();
  await page.locator('[data-show-gap]').click();
  await expect(rows.last()).toBeInViewport({ratio:0.95});
  await expect(rows.last()).toHaveAttribute('aria-current','step');
  await expect(rows.last().locator('[data-adjust-set]')).toBeFocused();
  await expect(rows.first().locator('.d')).toBeChecked();
  expect(await rest(page)).toEqual(prior);
});

test('rapid Enter and keyboard Next skip folded cards and release focus at the end', async ({page,baseURL}) => {
  const cards = await startDemo(page,baseURL,[
    {name:'Barbell Bench Press',sets:1,target:'8',rest:90},
    {name:'Single-Arm Lat Pulldown',attachment:'handle',unilateral:true,sets:2,target:'10'},
    {name:'Barbell Row',sets:1,target:'6'},
  ]);
  const first = cards.first().locator('.work-sets .r');
  const last = cards.last().locator('.work-sets .w');
  await first.fill('9');
  await first.press('Enter');
  await expect(first).not.toBeFocused();
  await cards.last().locator('.exercise-title-link').click();
  await first.press('Enter');
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  await expect(cards.nth(1)).toHaveClass(/folded/);
  await expect(first).toHaveValue('9');
  await page.setViewportSize({width:320,height:370});
  await page.locator('[data-set-keyboard="next"]').tap({timeout:8000});
  await expect(cards.last().locator('.work-sets .r')).toBeFocused();
  await expect(page.locator('#session .d:checked')).toHaveCount(0);
});

async function removeSet(page, number) {
  await page.locator('#session [data-remove-set]').click();
  await page.getByRole('option',{name:new RegExp('^Set ' + number)}).click();
  return page.getByRole('button',{name:'Undo',exact:true});
}

test('Undo restores a logged hold and its adjusted deadline through reload, with the clock locked until unchecked', async ({page,baseURL}) => {
  const cards = await startDemo(page,baseURL,[{name:'Plank',target:'30 s',sets:2,rest:90}],390);
  const row = cards.locator('.work-sets tbody tr').first();
  const toggle = row.locator('[data-clock-toggle]');
  const reset = row.locator('[data-clock-reset]');
  await toggle.click();
  await expect(row.locator('.hold-clock output')).not.toHaveText('0:00');
  await row.locator('.d').check();
  await expect(toggle).toBeDisabled();
  await expect(reset).toBeDisabled();
  const before = await rest(page);
  await page.locator('[data-rest-delta="15"]').click();
  const adjusted = await rest(page);
  expect(adjusted.due).toBe(before.due + 15000);
  const undo = await removeSet(page,1);
  await expect(page.locator('#restBar')).toBeHidden();
  await undo.click();
  await expect(row.locator('.d')).toBeChecked();
  expect(await rest(page)).toEqual(adjusted);
  await page.reload();
  await expect(row.locator('.d')).toBeChecked();
  await expect(page.locator('#restBar')).toBeVisible();
  expect(await rest(page)).toEqual(adjusted);
  await expect(toggle).toBeDisabled();
  await expect(reset).toBeDisabled();
  await row.locator('.d').uncheck();
  await expect(toggle).toBeEnabled();
  await expect(reset).toBeEnabled();
  await expect(page.locator('#restBar')).toBeHidden();
});

test('Undo respects a rest adjustment or Skip made after removing a set', async ({page,baseURL}) => {
  const cards = await startDemo(page,baseURL,[{name:'Plank',target:'30 s',sets:3,rest:90}],390);
  const checks = cards.locator('.work-sets .d');
  const extend = page.locator('[data-rest-delta="15"]');
  await checks.first().check();
  await extend.click();
  const first = await rest(page);
  await checks.nth(1).check();
  const undo = await removeSet(page,2);
  await extend.click();
  await undo.click();
  await expect(checks.nth(1)).toBeChecked();
  expect(await rest(page)).toEqual({...first,due:first.due + 15000});
  await removeSet(page,2);
  await page.locator('#restSkip').click();
  await undo.click();
  await expect(checks.nth(1)).toBeChecked();
  await expect(page.locator('#restBar')).toBeHidden();
  expect((await rest(page)).due).toBe(0);
});

import {test, expect} from '@playwright/test';

test('workout progress counts checked working sets across warm-ups, edits, resume and save', async ({page,baseURL}) => {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.setViewportSize({width:320,height:640});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings} = await import('/js/state.js');
    Object.assign(state.settings,{weightPicker:false,restTimers:true,autoWarmup:true});
    state.workouts['Logging sampler'] = [
      {name:'Barbell Bench Press',sets:2,warmupSets:2,target:'8',rest:120},
      {name:'Barbell Row',sets:1,warmupSets:1,target:'10',rest:60},
    ];
    saveSettings();
    savePlan();
  });
  await page.locator('[data-start-now="Logging sampler"]').click();
  const progress = async done => {
    await expect(page.locator('#sessionSets')).toContainText(done + '/3');
    await expect(page.locator('#session [role=progressbar]')).toHaveAttribute('aria-valuenow',String(Math.round(done / 3 * 100)));
  };
  const bench = page.locator('#session .ex-card').first();
  const warm = bench.locator('.warmup-sets .d');
  const sets = bench.locator('.work-sets tbody tr');
  const first = sets.first();
  await progress(0);
  await expect(bench.locator('.warmup-count')).toHaveText('0/2');
  await warm.first().check();
  await expect(bench.locator('.warmup-count')).toHaveText('1/2');
  await expect(first.locator('.d')).toBeDisabled();
  await warm.last().check();
  await expect(bench.locator('.warmup-count')).toHaveText('2/2');
  await progress(0);
  await expect(bench.locator('.ex-count')).toContainText('0/2');
  await first.locator('.w').fill('65');
  await first.locator('.r').fill('9');
  await first.locator('.d').check();
  await progress(1);
  await expect(bench.locator('.ex-count')).toContainText('1/2');
  await expect(page.locator('#session [role=progressbar]')).toHaveAttribute('aria-valuetext','1 of 3 working sets complete');
  await sets.last().locator('.w').fill('62.5');
  await sets.last().locator('.r').fill('8');
  await sets.last().locator('.r').blur();
  const deadline = () => page.evaluate(async () => (await import('/js/ui/session.js')).getActive().status.restUntil);
  const due = await deadline();
  expect(due).toBeGreaterThan(0);

  await page.reload();
  await progress(1);
  await expect(page.locator('#restBar')).toBeVisible();
  expect(await deadline()).toBe(due);
  await expect(bench.locator('.warmup-sets .d:checked')).toHaveCount(2);
  await expect(first.locator('.d')).toBeChecked();
  await expect(sets.last().locator('.w')).toHaveValue('62.5');
  await expect(sets.last().locator('.d')).not.toBeChecked();
  await first.locator('.d').uncheck();
  await progress(0);
  await first.locator('.d').check();
  await sets.last().locator('.d').check();
  await progress(2);
  await expect(bench).toHaveClass(/complete/);
  const row = page.locator('#session .ex-card').last();
  await row.locator('[data-skip-warmup]').click();
  await progress(2);
  await row.locator('.work-sets .w').fill('45');
  await row.locator('.work-sets .r').fill('10');
  await row.locator('.work-sets .d').check();
  await progress(3);
  await page.locator('#sessionMain').click();
  await expect(page.locator('.workout-save-sheet')).toContainText('3 of 3 working sets complete');
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await page.locator('.workout-recap').getByRole('button',{name:'Done'}).click();

  await page.reload();
  await page.locator('.hero-card.done [data-saved-options]').click();
  await page.locator('.workout-options [data-option=view]').click();
  const history = page.locator('.day-sheet .log-session');
  await expect(history.locator('.log-warmups li')).toHaveCount(2);
  await expect(history).toContainText('9 reps · 65 kg');
  await expect(history).toContainText('8 reps · 62.5 kg');
  await expect(history).toContainText('10 reps · 45 kg');
  await expect(history).not.toContainText('Unfinished');
});

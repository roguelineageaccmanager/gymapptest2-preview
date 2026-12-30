import {test, expect} from '@playwright/test';

async function openDemo(page,baseURL,width,height) {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.setViewportSize({width,height});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
}

test('workout progress counts checked working sets across warm-ups, edits, resume and save', async ({page,baseURL}) => {
  await openDemo(page,baseURL,320,640);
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
  const arc = page.locator('#sessionProgress');
  await expect(arc).toHaveCSS('stroke-opacity','0');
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
  await expect(arc).toHaveCSS('stroke-linecap','round');
  await expect(arc).not.toHaveCSS('stroke-opacity','0');
  await expect.poll(() => arc.evaluate(path => {
    const length = path.getTotalLength(), middle = path.getPointAtLength(length/2);
    return [0,length].every(at => path.getPointAtLength(at).y < middle.y - 15);
  })).toBe(true);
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

test('a superset counts finished rounds after skipping a warm-up and leaves partial sides unfinished',async ({page,baseURL})=>{
  await openDemo(page,baseURL,390,815);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    Object.assign(state.settings,{weightPicker:false,restTimers:false,autoWarmup:false});
    state.workouts.Pair = [
      {name:'Barbell Bench Press',sets:2,warmupSets:2,target:'8',supersetNext:true},
      {name:'Single-Arm Lat Pulldown',attachment:'handle',unilateral:true,sets:2,target:'10'},
    ];
    (await import('/js/ui/session.js')).openSession('Pair',undefined,{autoStart:true,fresh:true});
  });
  const cards = page.locator('#session .ex-card');
  const bench = cards.first(), pull = cards.last();
  const meter = page.locator('#session [role=progressbar]');
  const log = async (row,weight) => {
    await row.locator('.w').fill(weight);
    await row.locator('.r').fill('8');
    await row.locator('.d').check();
  };
  await log(bench.locator('.warmup-sets tbody tr').first(),'30');
  await bench.locator('[data-skip-warmup]').click();
  await expect(bench.locator('.warmup-count')).toContainText('1 done');
  await expect(bench.locator('.ex-load-hint').filter({hasText:'Superset'})).toBeVisible();
  await expect(meter).toHaveAttribute('aria-valuenow','0');
  await log(bench.locator('.work-sets tbody tr').first(),'60');
  if (await pull.locator('.ex-count').getAttribute('aria-expanded') === 'false') await pull.locator('.ex-count').click();
  await log(pull.locator('.work-sets tbody tr').first(),'25');
  await expect(meter).toHaveAttribute('aria-valuenow','33');
  await expect(meter).toHaveAttribute('aria-valuetext','1 of 3 working sets complete · 1 incomplete pair');
  await expect(pull.locator('.ex-count')).toContainText('0/1');
  await page.locator('#sessionMain').click();
  await expect(page.locator('.workout-save-sheet')).toContainText('1 of 3 working sets complete · 1 incomplete pair · 1 unchecked');
  await expect(page.locator('[data-show-gap]')).toBeVisible();
});

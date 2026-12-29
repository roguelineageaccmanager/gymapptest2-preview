import {test, expect} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.goto('/');
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
});

const legPress = {name:'Linear Leg Press',grip:'feetStandard'};
const mixed = {plates:[5,10,20,25],counts:{5:6,10:4,20:8,25:4}};

async function start(page,exercise,weights,equipment,settings={}) {
  await page.evaluate(async ({exercise,weights,equipment,settings}) => {
    const {state} = await import('/js/state.js');
    const gym = state.settings.locationId || 'other';
    Object.assign(state.settings,{weightPicker:false,weightUnit:'kg',autoWarmup:true,
      loadEquipment:{[gym]:{unit:'kg',...equipment}},...settings});
    state.workouts.Push=[{sets:2,warmupSets:2,target:'8',rest:60,...exercise}];
    const sets = weights.map(w=>({w:String(w),r:'8',done:true}));
    state.logs = sets.length ? {'2025-11-18':[{day:'Push',exercises:[{...exercise,sets}]}]} : {};
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  },{exercise,weights,equipment,settings});
}

async function expectWarmups(page,weights) {
  const inputs = page.locator('.warmup-sets .w');
  await expect(inputs).toHaveCount(weights.length);
  for (const [i,w] of weights.entries()) await expect(inputs.nth(i)).toHaveValue(String(w));
}

test('Logging sampler prefills both bench warm-ups and dims every working cell until Skip',async({page})=>{
  await page.setViewportSize({width:390,height:790});
  await page.locator('#startToday').click();
  const bench = page.locator('#session .ex-card').first();
  await bench.locator('.exercise-title-link').click();
  const warm=bench.locator('.warmup-sets');
  await expect(warm).toBeVisible();
  await expect(warm.locator('[data-pick-weight] [data-weight-value]')).toHaveText(['30','40']);
  await expect(warm.locator('.wu-load:visible')).toHaveCount(0);
  await expect(bench.locator('.set-previous')).toHaveCount(0);
  const work=bench.locator('.work-sets');
  const load=work.locator('[data-pick-weight]').first();
  await expect(load).toBeEnabled();
  await expect(load.locator('[data-weight-value]')).toHaveText('60');
  await expect(work.locator('.d').first()).toBeDisabled();
  const opacity=async()=>work.locator('tbody td').evaluateAll(cells=>[...new Set(cells.map(cell=>getComputedStyle(cell).opacity))]);
  expect(await opacity()).toEqual(['0.64']);
  await bench.locator('[data-skip-warmup]').click();
  await expect.poll(opacity).toEqual(['1']);
});

test('two leg press warm-ups build to the first working weight and keep recorded rounds on resume',async ({page})=>{
  await start(page,legPress,[160],mixed);
  const first = page.locator('.work-sets .w').first();
  const details = page.locator('.warmup-sets .wu-load');
  const done = page.locator('.warmup-sets .d');
  await expect(first).toHaveValue('160');
  await expectWarmups(page,[80,120]);
  await expect(details).toHaveText(['2×20/side','3×20/side']);
  await first.fill('120');
  await expectWarmups(page,[40,80]);
  await expect(details).toHaveText(['20/side','2×20/side']);
  await expect(first).toBeFocused();
  await done.first().check();
  await first.fill('160');
  await expectWarmups(page,[40,120]);
  await page.locator('.warmup-sets .w').last().fill('100');
  await first.fill('120');
  await first.blur();
  await page.locator('#sessionBack').click();
  await page.locator('#activeBar button').click();
  await expectWarmups(page,[40,100]);
  await expect(done.first()).toBeChecked();
  await expect(done.last()).not.toBeChecked();
  await expect(first).toHaveValue('120');
  await expect(page.locator('.work-sets .d').first()).toBeDisabled();
  await done.last().check();
  await expect(page.locator('.work-sets .d').first()).toBeEnabled();
});

test('a saved warm-up keeps the original grip after changing attachments mid-workout',async ({page})=>{
  await page.setViewportSize({width:390,height:790});
  const pull = {name:'Lat Pulldown',attachment:'latbar',grip:'wide',sets:1,warmupSets:1};
  await start(page,pull,[],mixed,{autoWarmup:false,restTimers:false});
  const warm = page.locator('.warmup-sets');
  await warm.locator('.w').fill('20');
  await warm.locator('.r').fill('5');
  await warm.locator('.d').check();
  await page.locator('#session [data-session-setup]').click();
  const sheet = page.locator('.setup-sheet');
  await sheet.locator('[name=attachment][value=vbar]').check();
  await sheet.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(warm.locator('.d')).toBeChecked();
  const work = page.locator('.work-sets');
  await work.locator('.w').fill('40');
  await work.locator('.r').fill('8');
  await work.locator('.d').check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  const logged = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    return Object.values(state.logs).flat().find(s => s.day === 'Push')?.exercises[0];
  });
  expect(logged).toMatchObject({
    attachment:'vbar',sets:[{w:'40',r:'8',done:true}],
    warmups:[{w:'20',r:'5',done:true,setup:{attachment:'latbar',grip:'wide',unilateral:false}}],
  });
});

test('the first typed load uses the counted plates even with a different legacy selection',async ({page})=>{
  // Only one 20 is available. The two sides can use eight 10s each.
  await start(page,legPress,[],{plates:[10,20],counts:{10:16,20:1}},{gymPlates:[20,25]});
  const first = page.locator('.work-sets .w').first();
  await expect(first).toBeEnabled();
  await first.fill('160');
  await first.blur();
  await expectWarmups(page,[80,120]);
  await expect(page.locator('.warmup-sets .wu-load')).toHaveText(['4×10/side','6×10/side']);
});

test('two dumbbell rounds use only this gym’s per-hand weights and calculate each side separately',async ({page})=>{
  const exercise = {name:'Single Arm Dumbbell Row',unilateral:true,sets:4,warmupSets:4};
  await start(page,exercise,[20,40],{...mixed,dumbbellRack:[9,14,20,28,40]},{weightPicker:true});
  const warm = page.locator('.warmup-sets');
  await expect(warm.locator('thead')).toContainText('kg each');
  await expect(warm.locator('.set-label')).toHaveText(['L1','R1','L2','R2']);
  await expectWarmups(page,[9,20,14,28]);
  await expect(warm.locator('.wu-load:visible')).toHaveCount(0);
  await page.locator('.work-sets [data-pick-weight]').nth(1).click();
  const picker = page.getByRole('dialog',{name:'Pick weight'});
  await expect(picker.getByRole('option')).toHaveText(['9','14','20','28','40']);
  await picker.getByRole('option',{name:'20',exact:true}).click();
  await picker.getByRole('button',{name:'Apply'}).click();
  await expectWarmups(page,[9,9,14,14]);
});

test('disabling automatic warm-ups leaves both programmed sets for manual entry',async ({page})=>{
  await start(page,legPress,[160],mixed,{autoWarmup:false});
  await expectWarmups(page,['','']);
  await expect(page.locator('.warmup-sets .wu-load:visible')).toHaveCount(0);
  await page.locator('.warmup-sets .w').first().fill('60');
  await page.locator('.warmup-sets .w').last().fill('90');
  await expectWarmups(page,[60,90]);
});

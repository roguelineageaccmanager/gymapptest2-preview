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
  await expect(bench.locator('.warmup-count')).toHaveText('0/2');
  await expect(bench.locator('.warmup-lock-hint')).toContainText('Start to log sets');
  await bench.getByRole('button',{name:'Skip warm-up',exact:true}).click();
  await expect.poll(opacity).toEqual(['1']);
  await expect(warm).toBeHidden();
});

test('skipping the remaining warm-up keeps the completed set and unlocks working sets', async ({page})=>{
  await page.setViewportSize({width:320,height:680});
  await start(page,legPress,[160],mixed);
  const card = page.locator('#session .ex-card').first();
  const warm = card.locator('.warmup-sets');
  await warm.locator('.d').first().check();
  await expect(card.locator('.warmup-count')).toHaveText('1/2');
  await expect(card.locator('.work-sets .d').first()).toBeDisabled();
  await card.getByRole('button',{name:'Skip warm-up',exact:true}).click();
  await expect(warm.locator('.d')).toHaveCount(1);
  await expect(warm.locator('.d')).toBeChecked();
  await expect(warm.locator('.w')).toHaveValue('80');
  await expect(card.locator('.warmup-count')).toContainText('remaining skipped');
  await expect(card.locator('.warmup-lock-hint')).toBeHidden();
  await expect(card.locator('.work-sets .d').first()).toBeEnabled();
});

test('working sets can be removed and undone during warm-up without unlocking logging',async ({page})=>{
  await page.setViewportSize({width:320,height:710});
  await start(page,legPress,[160,120],mixed);
  const card = page.locator('#session .ex-card').first();
  const add = card.locator('[data-add]'), remove = card.locator('[data-remove-set]');
  const rows = card.locator('.work-sets tbody tr');
  const warm = card.locator('.warmup-sets .d');
  const drop = async n => {
    await remove.click();
    await page.getByRole('dialog',{name:'Remove a set'}).getByRole('option',{name:new RegExp('^Set '+n)}).click();
  };
  await expectWarmups(page,[80,120]);
  await expect(remove).toBeEnabled();
  const [a,b] = await Promise.all([add.boundingBox(),remove.boundingBox()]);
  expect(a.y).toBe(b.y);
  expect(a.x+a.width).toBeLessThanOrEqual(b.x);
  expect(b.x+b.width).toBeLessThanOrEqual(320);
  await drop(1);
  await expectWarmups(page,[40,80]);
  await expect(remove).toBeDisabled();
  await expect(rows.locator('.w')).toHaveValue('120');
  await expect(rows.locator('.d')).toBeDisabled();
  await expect(page.locator('#sessionSets')).toContainText('0/1');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expectWarmups(page,[80,120]);
  await expect(rows.first().locator('.w')).toHaveValue('160');
  await warm.first().check();
  await card.locator('.warmup-sets .w').last().fill('100');
  await drop(2);
  await page.locator('#sessionBack').click();
  await page.locator('#activeBar button').click();
  await expect(rows).toHaveCount(1);
  await expectWarmups(page,[80,100]);
  await expect(warm.first()).toBeChecked();
  await expect(rows.first().locator('.d')).toBeDisabled();
  await add.click();
  await expect(rows).toHaveCount(2);
  await expect(remove).toBeEnabled();
  await expect(rows.last().locator('.d')).toBeDisabled();
  await warm.last().check();
  await expect(rows.last().locator('.d')).toBeEnabled();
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
  await expect(page.locator('.warmup-complete')).toBeVisible();
  await expect(page.locator('[data-skip-warmup]')).toBeHidden();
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

test('changing a routine count after a workout-only attachment change keeps checks and applies the new count',async ({page})=>{
  const pull = {name:'Lat Pulldown',attachment:'latbar',grip:'wide',sets:3,warmupSets:1};
  await start(page,pull,[],mixed,{autoWarmup:false,restTimers:false});
  await page.locator('[data-skip-warmup]').click();
  const rows=page.locator('.work-sets tbody tr');
  await rows.first().locator('.w').fill('40');
  await rows.first().locator('.r').fill('8');
  await rows.first().locator('.d').check();
  await page.locator('#session [data-session-setup]').click();
  const sheet = page.locator('.setup-sheet');
  await sheet.getByRole('checkbox',{name:'Save as routine default'}).uncheck();
  await sheet.locator('[name=attachment][value=vbar]').check();
  await sheet.getByRole('button',{name:'Apply',exact:true}).click();
  const edit = count => page.evaluate(async count=>{
    const {state,savePlan}=await import('/js/state.js');
    Object.assign(state.workouts.Push[0],{sets:count,warmupSets:2});
    savePlan();
  },count);
  await edit(4);
  expect(await rows.count()).toBe(4);
  await expect(rows.locator('.d:checked')).toHaveCount(1);
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  await rows.nth(1).locator('.w').fill('45');
  await rows.nth(1).locator('.r').fill('7');
  await rows.nth(1).locator('.d').check();
  await edit(1);
  await page.locator('#sessionBack').click();
  await page.locator('#activeBar button').click();
  await expect(rows).toHaveCount(2);
  await expect(rows.locator('.d:checked')).toHaveCount(2);
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  await expect(page.locator('[data-session-attachment] img')).toHaveAttribute('src',/vbar-t\.webp$/);
  const setups = await rows.evaluateAll(items=>items.map(row=>JSON.parse(row.dataset.setup).attachment));
  expect(setups).toEqual(['latbar','vbar']);
  await rows.last().locator('.d').uncheck();
  await edit(3);
  await expect(rows).toHaveCount(3);
  await expect(rows.locator('.d:checked')).toHaveCount(1);
  await expect(rows.nth(1).locator('.w')).toHaveValue('45');
  await expect(rows.last().locator('.d')).not.toBeChecked();
});

test('assisted pull-up setup preserves the saved ID and grip but only offers version changes',async ({page})=>{
  await page.setViewportSize({width:320,height:568});
  const name='Assisted Pull-Ups';
  await start(page,{name,grip:'overhand',warmupSets:0},[],mixed,{autoWarmup:false});
  const open=async () => {
    await page.locator('#session [data-exercise-options]').click();
    await page.getByRole('button',{name:'Change setup',exact:true}).click();
  };
  const sheet=page.locator('.setup-sheet');
  const routine=sheet.getByRole('checkbox',{name:'Save as routine default'});
  const apply=sheet.getByRole('button',{name:'Apply',exact:true});
  const plan=()=>page.evaluate(async ()=>(await import('/js/state.js')).state.workouts.Push[0]);
  await open();
  await expect(routine).toBeChecked();
  await expect(routine).toBeInViewport({ratio:1});
  await expect(sheet.locator('.setup-grip,[name=grip]')).toHaveCount(0);
  await expect(sheet).not.toContainText('Overhand');
  await expect(apply).toBeEnabled();
  const versions=sheet.locator('summary').filter({hasText:'Change version'});
  await expect(versions).toContainText(name);
  await expect(sheet.getByRole('button',{name:'Exercise guide for '+name})).toBeVisible();
  await versions.click();
  await expect(sheet.locator('[name=version][value^="Assisted Pull-Up"]')).toHaveCount(1);
  await expect(sheet.locator('[name=version]:checked')).toHaveValue(name);
  await expect(sheet.locator('[name=version][value="Band Assisted Pull-Up"]')).toBeVisible();
  await versions.click();
  await apply.click();
  await expect(sheet).toHaveCount(0);
  expect(await plan()).toMatchObject({name,grip:'overhand'});
  await open();
  await expect(routine).toBeChecked();
  await routine.uncheck();
  await versions.click();
  await sheet.locator('[name=version][value="Weighted Pull-Up"]').check();
  await expect(sheet.locator('[name=grip]')).toHaveCount(0);
  await apply.click();
  await expect(sheet).toHaveCount(0);
  expect(await plan()).toMatchObject({name,grip:'overhand'});
  await expect(page.locator('#session .ex-card')).toHaveAttribute('data-exercise-name','Weighted Pull-Up');
});

test('switching machines and saving the routine default never transfers a completed set to the new machine',async ({page})=>{
  const press={name:'Machine Shoulder Press',grip:'neutral',sets:2,warmupSets:0};
  await start(page,press,[],mixed,{autoWarmup:false,restTimers:false});
  const original=page.locator('.ex-card[data-exercise-name="Machine Shoulder Press"]');
  const replacement=page.locator('.ex-card[data-exercise-name="Plate-Loaded Shoulder Press"]');
  await original.locator('.work-sets .w').first().fill('35');
  await original.locator('.work-sets .r').first().fill('8');
  await original.locator('.work-sets .d').first().check();
  await original.locator('[data-session-setup]').click();
  const sheet=page.locator('.setup-sheet');
  await sheet.locator('summary').filter({hasText:'Change version'}).click();
  await sheet.locator('[name=version][value="Plate-Loaded Shoulder Press"]').check();
  await sheet.locator('[name=grip][value=overhand]').check();
  await expect(sheet.getByRole('checkbox',{name:'Save as routine default'})).toBeChecked();
  await sheet.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(replacement).toHaveCount(1);
  await expect(replacement.locator('.work-sets .w').first()).toBeVisible();
  await expect(replacement.locator('.d:checked')).toHaveCount(0);
  await expect(original.locator('.d:checked')).toHaveCount(1);
  await page.locator('#sessionBack').click();
  await page.locator('#activeBar button').click();
  await expect(page.locator('.ex-card')).toHaveCount(2);
  await expect(original.locator('.work-sets .w').first()).toHaveValue('35');
  await expect(original.locator('.d:checked')).toHaveCount(1);
  await expect(replacement.locator('.d:checked')).toHaveCount(0);
  await expect(replacement.locator('[data-session-setup]')).toContainText('Overhand');
  expect(await page.evaluate(async ()=>(await import('/js/state.js')).state.workouts.Push))
    .toMatchObject([{name:'Plate-Loaded Shoulder Press',grip:'overhand'}]);
});

test('two workout-only machine changes resume on the last choice without duplicating a newly planned lift',async ({page})=>{
  const press={name:'Machine Shoulder Press',grip:'neutral',sets:2,warmupSets:0};
  await start(page,press,[],mixed,{autoWarmup:false,restTimers:false});
  const cards=page.locator('#session .ex-card');
  for (const name of ['Plate-Loaded Shoulder Press','Smith Machine Shoulder Press']) {
    await cards.locator('[data-exercise-options]').click();
    await page.getByRole('button',{name:'Change setup',exact:true}).click();
    const sheet=page.locator('.setup-sheet');
    const routine=sheet.getByRole('checkbox',{name:'Save as routine default'});
    if (name==='Plate-Loaded Shoulder Press') await routine.uncheck();
    else await expect(routine).toHaveCount(0);
    await sheet.locator('summary').filter({hasText:'Change version'}).click();
    await sheet.locator('[name=version][value="'+name+'"]').check();
    await sheet.getByRole('button',{name:'Apply',exact:true}).click();
    await expect(cards).toHaveAttribute('data-exercise-name',name);
  }
  await page.locator('#sessionBack').click();
  await page.locator('#activeBar button').click();
  expect(await cards.getAttribute('data-exercise-name')).toBe('Smith Machine Shoulder Press');
  await page.evaluate(async () => {
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push.push({name:'Smith Machine Shoulder Press',sets:2,target:'8'});
    savePlan();
  });
  expect(await cards.count()).toBe(1);
  await expect(cards).toHaveAttribute('data-exercise-name','Smith Machine Shoulder Press');
});

test('cutting the plan to one round still lets the lifter finish the right side they started',async ({page})=>{
  const pull={name:'Single-Arm Lat Pulldown',attachment:'handle',unilateral:true,sets:6,warmupSets:0};
  await start(page,pull,[],mixed,{autoWarmup:false,restTimers:false});
  const rows=page.locator('.work-sets tbody tr');
  for (const i of [0,1,2]) {
    await rows.nth(i).locator('.w').fill('25');
    await rows.nth(i).locator('.r').fill('8');
    await rows.nth(i).locator('.d').check();
  }
  await page.evaluate(async () => {
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push[0].sets=2;
    savePlan();
  });
  expect(await rows.count()).toBe(4);
  await expect(rows.locator('.d:checked')).toHaveCount(3);
  await expect(rows.last().locator('.d')).not.toBeChecked();
  await expect(rows.last().locator('.d')).toHaveAccessibleName(/R2 done/);
  await rows.last().locator('.w').fill('25');
  await rows.last().locator('.r').fill('8');
  await rows.last().locator('.d').check();
  await expect(page.locator('#sessionDate')).toHaveText('2/2 sets');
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

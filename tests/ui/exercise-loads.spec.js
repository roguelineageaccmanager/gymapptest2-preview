import {test, expect} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Track workouts. Get stronger.'})).toBeVisible();
});

async function demo(page) {
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
}

for (const [theme,width] of [['Graphite',320],['Midnight',390],['Ultra White',430]]) {
  test(`Training inventory drives the picker and automatic warm-up at ${width}px`,async ({page},testInfo)=>{
    await page.setViewportSize({width,height:780});
    await page.getByRole('button',{name:theme,exact:true}).click();
    if (width === 430) await page.locator('[data-entry-glass]').check();
    await demo(page);
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-search-settings]').fill('picker');
    await page.locator('[data-settings-jump]').first().click();
    const panel = page.locator('#plan-pane-training');
    await panel.getByText('Weight units and equipment',{exact:true}).click();
    const gear = panel.locator('[data-load-equipment]');
    await gear.locator('[name=display]').selectOption('lb');
    await gear.locator('[name=unit]').selectOption('lb');
    await gear.locator('[name=bar]').fill('45');
    await gear.locator('[name=dumbbellRack]').fill('10, 15, 20, 25, 30');
    await gear.locator('[name=plates]').fill('5, 10, 25');
    await gear.locator('[name=counts]').fill('2, 4, 2');
    await gear.getByRole('button',{name:'Save equipment'}).click();
    await expect.poll(()=>page.evaluate(async()=>(await import('/js/state.js')).state.settings.weightUnit)).toBe('lb');
    await gear.scrollIntoViewIfNeeded();
    expect(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('equipment.png'),scale:'css'});
    const plateTab = panel.getByRole('tab',{name:'Gym weight plates',exact:true});
    await plateTab.click();
    await expect(panel.locator('.gym-stock li')).toHaveText(['5 lb× 2','10 lb× 4','25 lb× 2']);
    await expect(panel.locator('[data-gym-plates]')).toHaveCount(0);
    await panel.locator('[data-edit-gym-stock]').click();
    await expect(gear.locator('[name=plates]')).toBeFocused();
    await panel.locator('[data-plan-weight-picker]').check();
    await page.reload();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await page.evaluate(async () => {
      const {state} = await import('/js/state.js');
      const name='Flat Dumbbell Bench Press';
      state.workouts.Push=[{name,sets:2,target:'8',rest:60}];
      state.settings.autoWarmup=true;
      state.logs={'2025-11-18':[{day:'Push',exercises:[{name,unilateral:true,sets:[
        {w:'13.607771',r:'8',done:true},{w:'13.607771',r:'8',done:true}
      ]}]}]};
      (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
    });
    const first = page.locator('.warmup-sets [data-pick-weight]').first();
    await expect(first).toContainText('20');
    await expect(page.locator('.work-sets thead')).toContainText('lb each');
    await first.click();
    const sheet = page.getByRole('dialog',{name:'Pick weight'});
    await expect(sheet.getByRole('option')).toHaveText(['10','15','20','25']);
    await expect(sheet.locator('[aria-selected=true]')).toHaveText('20');
    expect(await sheet.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('wheel.png'),scale:'css',animations:'disabled'});
    await expect(sheet.getByRole('button',{name:'Cancel'})).toHaveCount(0);
    await sheet.locator('[data-sheet-close]').click();
    await page.locator('[data-skip-warmup]').click();
    const working = page.locator('.work-sets tr').nth(1);
    await working.locator('[data-pick-weight]').click();
    await sheet.getByRole('option',{name:'25',exact:true}).click();
    await sheet.getByRole('button',{name:'Apply'}).click();
    await expect(working.locator('.w')).toHaveValue('11.339809');
    await expect(working.locator('[data-pick-weight] [data-weight-value]')).toHaveText('25');
    await working.locator('[data-pick-weight]').click();
    await sheet.locator('[data-weight-exact]').click();
    await sheet.locator('[data-weight-manual] input').fill('26');
    await sheet.getByRole('button',{name:'Apply'}).click();
    await expect(working.locator('.w')).toHaveValue('11.793402');
    await expect(working.locator('[data-pick-weight] [data-weight-value]')).toHaveText('26');
    await working.locator('[data-pick-weight]').click();
    await expect(sheet.locator('[data-weight-manual] input')).toHaveValue('26');
    await sheet.locator('[data-sheet-close]').click();
  });
}

test('unknown gear starts in exact entry and never assigns a working or warm-up weight', async ({page}) => {
  await demo(page);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    state.settings.weightPicker = true;
    state.settings.autoWarmup = true;
    state.settings.loadEquipment = {};
    state.logs = {};
    state.workouts.Push=[{name:'Flat Dumbbell Bench Press',sets:2,target:'8',rest:60}];
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  });
  const first = page.locator('.work-sets [data-pick-weight]').first();
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  await expect(first).toBeEnabled();
  await first.click();
  const sheet = page.locator('.weight-picker-sheet');
  await expect(sheet.getByRole('option')).toHaveCount(0);
  const field = sheet.locator('[data-weight-manual] input');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('');
  await field.fill('12.7');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(page.locator('.work-sets .w').first()).toHaveValue('12.7');
});

test('a saved wide row pin list only applies to that grip at this gym',async ({page})=>{
  await page.setViewportSize({width:360,height:800});
  await demo(page);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-search-settings]').fill('picker');
  await page.locator('[data-settings-jump]').first().click();
  const panel = page.locator('#plan-pane-training');
  await panel.getByText('Exercise-specific weights',{exact:true}).click();
  const machine = panel.locator('[data-machine-load]');
  await machine.locator('select[name=exercise]').selectOption('machine low row');
  await machine.locator('input[name=stack]').fill('10, 20, 40, 60');
  await machine.getByRole('button',{name:'Save loading'}).click();
  const scope = machine.locator('select[name=loadSetup]');
  await scope.selectOption({label:'Wide'});
  await machine.locator('input[name=stack]').fill('7, 14, 21, 28');
  await machine.getByRole('button',{name:'Save loading'}).click();
  await scope.selectOption({label:'Close'});
  await expect(machine.locator('input[name=stack]')).toHaveValue('');
  await scope.selectOption({label:'Wide'});
  await expect(machine.locator('input[name=stack]')).toHaveValue('7, 14, 21, 28');
  await page.reload();
  await expect(page.locator('#bottomNav')).toBeVisible();
  const result = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {switchLocation} = await import('/js/domain/locations.js');
    const {weightPickerOptions} = await import('/js/domain/weight-picker.js');
    const plan = grip=>weightPickerOptions({name:'Machine Low Row',grip},state.settings,{workingKg:28});
    const saved = [plan('close').values,plan('wide').values,plan('wide').warmups];
    switchLocation(state.settings,'mcfit-center-west');
    return [...saved,plan('wide').values].map(rows=>rows.map(v=>v.value));
  });
  expect(result).toEqual([[10,20,40,60],[7,14,21,28],[21],[]]);
});

test('adding lb to a pull-up keeps old kg intact and distinguishes assistance, bands and plank time',async ({page})=>{
  await page.setViewportSize({width:320,height:780});
  await demo(page);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const gym = state.settings.locationId || 'other';
    Object.assign(state.settings,{weightPicker:true,autoWarmup:true,weightUnit:'lb',
      loadEquipment:{[gym]:{unit:'lb',plates:[5],counts:{5:2},overrides:{'assisted pull up':{stack:[15,30,45]}}}}});
    state.logs={'2025-01-10':[{day:'Push',exercises:[{name:'Pull-Up',sets:[{w:'6.25',r:'8',done:true}]}]}]};
    state.weights=[];
    state.workouts.Push=[{name:'Pull-Up'},{name:'Assisted Pull-Up',grip:'neutral'},
      {name:'Band Assisted Pull-Up'},{name:'Plank'}].map(e=>({...e,sets:1,target:'8',rest:0}));
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  });
  const cards = page.locator('#session .ex-card');
  await expect(cards).toHaveCount(4);
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  await expect(cards.nth(1).locator('thead')).toContainText('Assist lb');
  await expect(cards.nth(2).locator('[data-pick-weight]')).toHaveCount(0);
  await expect(cards.nth(3).locator('thead')).toContainText('Seconds');
  await cards.nth(1).locator('.exercise-title-link').click();
  await cards.nth(1).locator('[data-pick-weight]').click();
  const sheet = page.getByRole('dialog',{name:'Pick weight'});
  await expect(sheet.getByRole('option')).toHaveText(['15','30','45']);
  await sheet.locator('[data-sheet-close]').click();
  const pull = cards.first();
  await expect(pull.locator('thead')).toContainText('Added lb');
  await expect(pull.locator('.w')).toHaveValue('');
  if (await pull.locator('.exercise-title-link').getAttribute('aria-expanded') === 'false') await pull.locator('.exercise-title-link').click();
  await pull.locator('[data-pick-weight]').click();
  await expect(sheet.getByRole('option')).toHaveText(['Bodyweight only','5','10']);
  await sheet.getByRole('option',{name:'10',exact:true}).click();
  await sheet.getByRole('button',{name:'Apply'}).click();
  await pull.locator('[data-pick-reps]').click();
  await page.getByRole('option',{name:'8',exact:true}).click();
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  await pull.locator('.d').check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const logged = await page.evaluate(async () => {
    const {state}=await import('/js/state.js');
    return Object.keys(state.logs).sort().map(date=>state.logs[date][0].exercises[0].sets[0].w);
  });
  expect(logged).toEqual(['6.25','4.535924']);
});

test('saving the first plate sizes immediately adds a reachable warm-up',async ({page})=>{
  await demo(page);
  await page.evaluate(async () => {
    const {state,savePlan}=await import('/js/state.js');
    const lift={name:'T-Bar Row',grip:'close',target:'8',sets:2,rest:60};
    state.workouts.Push=[lift];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    state.settings.autoWarmup=true;
    state.settings.machineLoads={'t bar row':{bar:10}};
    state.logs={'2025-11-18':[{day:'Push',exercises:[{...lift,sets:[{w:'40',r:'8',done:true}]}]}]};
    savePlan();
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  });
  const dialog=page.getByRole('dialog',{name:'Which plates does your gym have?'});
  await dialog.getByRole('checkbox',{name:'5 kg',exact:true}).check();
  await dialog.getByRole('button',{name:'Save plates'}).click();
  const weight=page.locator('#session .warmup-sets .w').first();
  await expect(weight).toHaveValue(/^(15|20|25|30|35)$/);
});

test('Plan suggests the next stocked weight in the display unit using only this gym',async ({page})=>{
  await demo(page);
  await page.evaluate(async () => {
    const {state}=await import('/js/state.js');
    const lift=state.workouts['Free weights'][0];
    const site=state.settings.locationId || 'other';
    Object.assign(state.settings,{weightUnit:'lb',progressSuggestions:true,progressIncreaseKg:2.5,
      loadEquipment:{[site]:{unit:'lb',bar:45,plates:[5],counts:{5:10}}}});
    const sets = kg => Array.from({length:3},()=>({w:String(kg),r:'12',done:true}));
    state.logs={
      '2025-11-18':[{exercises:[{...lift,sets:sets(29.483504)}]}],
      '2025-11-19':[{locationId:'different-gym',exercises:[{...lift,sets:sets(34.019428)}]}],
    };
  });
  await page.locator('#bottomNav [data-page=plan]').click();
  await page.locator('[data-edit="Free weights"]').click();
  const first=page.locator('[data-open-exercise]').first();
  await expect(first).toContainText('next 75 lb');
  await first.click();
  await expect(page.locator('.plan-progress strong')).toHaveText('Try 75 lb');
});

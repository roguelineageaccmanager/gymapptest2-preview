import {test, expect} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.goto('/');
  await expect(page.locator('#accountGateTitle')).toBeVisible();
});

async function demo(page) {
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
}

async function openEquipment(page) {
  await page.locator('.page.active [data-open-settings]').first().click();
  await page.locator('[data-settings-section=training]').click();
  await page.locator('[data-advanced-equipment]').click();
  return page.locator('.equipment-settings');
}

async function leaveEquipment(page) {
  const back=page.locator('#page-settings [data-settings-back]');
  await back.click();
  await back.click();
  await expect(page.locator('#page-settings')).toBeHidden();
}

for (const [theme,width] of [['Gray',320],['Purple',390],['White',430]]) {
  test(`Training inventory drives the picker and automatic warm-up at ${width}px`,async ({page},testInfo)=>{
    await page.setViewportSize({width,height:780});
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').setChecked(width === 430);
    await demo(page);
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-search-settings]').fill('picker');
    await page.locator('[data-settings-jump]').first().click();
    const panel = page.locator('#plan-pane-training');
    await panel.getByRole('tab',{name:/Weights/}).click();
    await expect(panel.locator('.weight-tools,[data-load-equipment],[data-dumbbell-rack],[data-open-machine-load]')).toHaveCount(0);
    await panel.locator('[data-workout-unit=lb]').click();
    const tools = await openEquipment(page);
    await tools.getByText('Plates and bars',{exact:true}).click();
    const gear = tools.locator('[data-load-equipment]');
    await gear.locator('[name=unit]').selectOption('lb');
    await gear.locator('[name=bar]').fill('45');
    await gear.locator('[name=plates]').fill('5, 10, 25');
    await gear.locator('[name=counts]').fill('2, 4, 2');
    await gear.getByRole('button',{name:'Save equipment'}).click();
    await expect.poll(()=>page.evaluate(async()=>(await import('/js/state.js')).state.settings.weightUnit)).toBe('lb');
    await gear.scrollIntoViewIfNeeded();
    expect(await tools.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('equipment.png'),scale:'css'});
    await tools.getByText('Dumbbells',{exact:true}).click();
    const rack = tools.locator('[data-dumbbell-rack]');
    for (const size of [10,15,20,25,30]) await rack.getByRole('checkbox',{name:size+' lb',exact:true}).check();
    await expect(rack.locator('[data-rack-summary]')).toHaveText('5 selected');
    await rack.getByRole('button',{name:'Save dumbbells'}).click();
    await leaveEquipment(page);
    await panel.getByRole('tab',{name:'Defaults'}).click();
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
    await expect(sheet.locator('.sheet-actions button')).toHaveText(['Apply']);
    await sheet.getByRole('button',{name:'Close',exact:true}).click();
    await expect(first).toContainText('20');
    await page.locator('[data-skip-warmup]').click();
    const working = page.locator('.work-sets tr').nth(1);
    await working.locator('[data-pick-reps]').click();
    const reps = page.getByRole('dialog',{name:'Pick reps'});
    await expect(reps.locator('.sheet-actions button')).toHaveText(['Apply']);
    await reps.getByRole('button',{name:'Close',exact:true}).click();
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
    await expect(sheet.getByRole('option',{selected:true})).toHaveText('26');
    await expect(sheet.locator('[data-weight-detail]')).toHaveText('Entered manually');
    await sheet.locator('[data-weight-exact]').click();
    await expect(sheet.locator('[data-weight-manual] input')).toHaveValue('26');
    await sheet.getByRole('button',{name:'Close',exact:true}).click();
  });
}

test('gym plates show the counted equipment and restore the kg selector when cleared', async ({page},testInfo) => {
  await page.setViewportSize({width:320,height:740});
  await page.getByRole('button',{name:'Gray',exact:true}).click();
  await demo(page);
  await page.locator('#bottomNav [data-page=plan]').click();
  await page.locator('[data-plan-pane=training]').click();
  const panel = page.locator('#plan-pane-training');
  const gear = page.locator('#page-settings [data-load-equipment]');
  const tab = panel.getByRole('tab',{name:/Weights/});
  await tab.click();
  const hint = tab.locator('.seg-hint');
  await expect(hint).toBeVisible();
  const tools=await openEquipment(page);
  await tools.getByText('Plates and bars',{exact:true}).click();
  await gear.locator('[name=unit]').selectOption('lb');
  await gear.locator('[name=plates]').fill('25, 5');
  await gear.locator('[name=counts]').fill('2, 4');
  await gear.getByRole('button',{name:'Save equipment'}).click();
  await leaveEquipment(page);
  await expect(hint).toHaveCount(0);
  await tab.click();
  await expect(panel.locator('[data-gym-plates] input')).toHaveCount(0);
  await expect(panel.locator('.saved-plates li')).toHaveText(['4 × 5 lb','2 × 25 lb']);
  await expect(panel.locator('[data-plate-summary]')).toHaveText('2 selected');
  expect(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('counted-plates.png'),scale:'css',animations:'disabled'});
  await panel.getByRole('button',{name:'Edit plates'}).click();
  await expect(gear.locator('[name=plates]')).toBeFocused();
  // The saved inventory is sorted without separating plate sizes from counts.
  await gear.locator('[name=unit]').selectOption('kg');
  await gear.getByRole('button',{name:'Save equipment'}).click();
  await expect(page.locator('#toast')).toContainText('Change only the display unit');
  await expect(panel.locator('.saved-plates li')).toHaveText(['4 × 5 lb','2 × 25 lb']);
  await gear.locator('[name=unit]').selectOption('lb');
  await gear.locator('[name=plates]').fill('');
  await gear.locator('[name=counts]').fill('');
  await gear.getByRole('button',{name:'Save equipment'}).click();
  await page.locator('#page-settings [data-settings-back]').click();
  await expect(hint).toBeVisible();
  await tab.click();
  await panel.getByRole('checkbox',{name:'10 kg',exact:true}).check();
  await panel.getByRole('button',{name:'Save plates'}).click();
  await expect(hint).toHaveCount(0);
  expect(await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {gymPlateInventory} = await import('/js/domain/load-equipment.js');
    return gymPlateInventory(state.settings);
  })).toEqual({unit:'kg',plates:[10],fromEquipment:false});
});

test('the first plate save adds an eligible warm-up to the running workout immediately', async ({page}) => {
  await demo(page);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const setup = {name:'Linear Leg Press',grip:'feetStandard'};
    Object.assign(state.settings,{weightPicker:true,autoWarmup:true,loadEquipment:{},plateInventories:{}});
    delete state.settings.gymPlates;
    state.workouts.Push=[{...setup,sets:2,target:'8',rest:60}];
    state.logs={'2025-11-18':[{day:'Push',exercises:[{...setup,sets:[{w:'60',r:'8',done:true}]}]}]};
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  });
  const prompt = page.getByRole('dialog',{name:'Which plates does your gym have?'});
  await expect(prompt).toBeVisible();
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  const working = page.locator('.work-sets .w').first();
  await expect(working).toHaveValue('60');
  await prompt.getByRole('checkbox',{name:'5 kg',exact:true}).check();
  await prompt.getByRole('button',{name:'Save plates'}).click();
  await expect(prompt).toBeHidden();
  await expect(page.locator('.warmup-sets .w')).toHaveValue('40');
  await expect(working).toHaveValue('60');
  await expect(page.locator('.work-sets .d:checked')).toHaveCount(0);
});

for (const [name,picker] of [['Leg Press',false],['Linear Leg Press',true]]) {
  test(`${name} updates the pending warm-up when set 1 changes via ${picker ? 'picker' : 'keyboard'}`,async ({page}) => {
    await page.setViewportSize({width:picker ? 390 : 320,height:780});
    await demo(page);
    await page.evaluate(async ({name,picker}) => {
      const {state} = await import('/js/state.js');
      const gym = state.settings.locationId || 'other';
      const setup = {name,grip:'feetStandard'};
      const equipment = picker
        ? {unit:'kg',plates:[5,10,20],counts:{5:8,10:8,20:10}}
        : {unit:'kg',overrides:{'leg press':{stack:[40,80,120,160,200]}}};
      Object.assign(state.settings,{weightPicker:picker,weightUnit:'kg',autoWarmup:true,loadEquipment:{[gym]:equipment}});
      state.workouts.Push=[{...setup,sets:2,target:'8',rest:60}];
      state.logs={'2025-11-18':[{day:'Push',exercises:[{...setup,sets:[
        {w:'120',r:'8',done:true},{w:'80',r:'10',done:true}
      ]}]}]};
      (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
    },{name,picker});

    const warm = page.locator('.warmup-sets tbody tr');
    const work = page.locator('.work-sets tbody tr');
    const first = work.first();
    const weightControl = picker ? '[data-pick-weight]' : '.w';
    const weight = first.locator(weightControl);
    const reps = first.locator(picker ? '[data-pick-reps]' : '.r');
    const changeWeight = async value => {
      if (!picker) {
        await weight.selectText();
        return weight.pressSequentially(value);
      }
      await weight.click();
      const sheet = page.getByRole('dialog',{name:'Pick weight'});
      const plates = sheet.locator('[data-weight-detail]');
      if (value === '160') await expect(plates).toContainText('3×20/side');
      await sheet.getByRole('option',{name:value,exact:true}).click();
      if (value === '160') await expect(plates).toContainText('4×20/side');
      await sheet.getByRole('button',{name:'Apply'}).click();
    };
    await expect(first.locator('.w')).toHaveValue('120');
    // At 90 kg the extra 5s would have to come off to load three 20s per side.
    if (picker) await expect(warm.locator('.wu-load')).toHaveText('2×20/side');
    await expect(warm.locator('.w')).toHaveValue('80');
    await expect(weight).toBeEnabled();
    await changeWeight('160');
    await expect(warm.locator('.w')).toHaveValue('120');
    if (picker) {
      await expect(warm.locator('[data-pick-weight] [data-weight-value]')).toHaveText('120');
      await expect(warm.locator('.wu-load')).toHaveText('3×20/side');
    } else await expect(weight).toBeFocused();
    await expect(warm).toHaveAttribute('aria-current','step');
    await expect(reps).toBeDisabled();
    await expect(first.locator('.d')).toBeDisabled();
    await expect(work.nth(1).locator(weightControl)).toBeDisabled();
    await expect(first.locator('.w')).toHaveValue('160');
    await expect(first.locator('.r')).toHaveValue('8');
    await expect(work.locator('.set-previous')).toHaveCount(0);
    await expect(work.nth(1).locator('.w')).toHaveValue('80');
    await expect(work.nth(1).locator('.r')).toHaveValue('10');
    await expect(work.locator('.d:checked')).toHaveCount(0);

    // Neither a completed round nor an exact manual correction follows later edits.
    if (picker) {
      await warm.locator('.d').check();
      await expect(reps).toBeEnabled();
    } else await warm.locator('.w').fill('70');
    await changeWeight('200');
    await expect(first.locator('.w')).toHaveValue('200');
    await expect(warm.locator('.w')).toHaveValue(picker ? '120' : '70');
    await page.locator('#sessionBack').click();
    await page.locator('#activeBar button').click();
    await expect(warm.locator('.w')).toHaveValue(picker ? '120' : '70');
    await expect(warm.locator('.d')).toBeChecked({checked:picker});
    await expect(first.locator('.w')).toHaveValue('200');
  });
}

test('unknown gear has a blank number wheel, exact entry and no invented working or warm-up weight', async ({page}) => {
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
  const wheel = sheet.getByRole('listbox');
  const selected = wheel.getByRole('option',{selected:true});
  await expect(wheel).toBeFocused();
  await expect(selected).toHaveAccessibleName('No weight entered');
  await expect(sheet.locator('[data-weight-detail]')).toBeHidden();
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.locator('.work-sets .w').first()).toHaveValue('');
  await first.click();
  await sheet.locator('[data-weight-exact]').click();
  const field = sheet.locator('[data-weight-manual] input');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('');
  await field.fill('12.7');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(page.locator('.work-sets .w').first()).toHaveValue('12.7');
  await first.click();
  await expect(selected).toHaveText('12.7');
  await wheel.hover();
  await page.mouse.wheel(0,100);
  await expect(selected).toHaveText('13');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(page.locator('.work-sets .w').first()).toHaveValue('13');
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  expect(await page.evaluate(async ()=>(await import('/js/state.js')).state.settings.loadEquipment)).toEqual({});
});

test('a saved wide row pin list only applies to that grip at this gym',async ({page})=>{
  await page.setViewportSize({width:360,height:800});
  await demo(page);
  const panel = await openEquipment(page);
  await panel.getByText('Machines',{exact:true}).click();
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
    return [...saved,plan('wide').values.slice(0,5)].map(rows=>rows.map(v=>v.value));
  });
  expect(result).toEqual([[10,20,40,60],[7,14,21,28],[21],[5,10,15,20,25]]);
});

test('Equipment settings keep a custom dumbbell rack separate from optional machine add-ons after reload',async ({page},testInfo)=>{
  await page.setViewportSize({width:320,height:780});
  await page.getByRole('button',{name:'Lime',exact:true}).click();
  await page.locator('[data-entry-glass]').check();
  await demo(page);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-search-settings]').fill('dumbbells');
  await page.locator('[data-settings-jump]').first().click();
  const weights = page.locator('.equipment-settings');
  await expect(weights).toBeVisible();
  await weights.getByText('Dumbbells',{exact:true}).click();
  const rack = weights.locator('[data-dumbbell-rack]');
  await rack.locator('[data-rack-add=light]').click();
  await expect(rack.locator('[data-rack-summary]')).toHaveText('10 selected');
  await rack.locator('[data-rack-add=clear]').click();
  for (const n of [1,6,12]) await rack.getByRole('checkbox',{name:n+' kg',exact:true}).check();
  await rack.locator('[name=customRack]').fill('3.5, 6, 8.25');
  await expect(rack.locator('[data-rack-summary]')).toHaveText('5 selected');
  expect(await weights.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('dumbbells.png'),scale:'css',animations:'disabled'});
  await rack.getByRole('button',{name:'Save dumbbells'}).click();
  await weights.getByText('Machines',{exact:true}).click();
  const pins = weights.locator('[data-machine-load]');
  await pins.locator('[name=exercise]').selectOption('cable lateral raise');
  await pins.locator('[name=stack]').fill('5, 10, 15, 20, 21');
  await pins.locator('[name=addons]').fill('1');
  await expect(pins.locator('[data-stack-preview]')).toHaveText('5 + 1 = 6 kg');
  await pins.getByRole('button',{name:'Save loading'}).click();
  expect(await weights.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('stack.png'),scale:'css',animations:'disabled'});
  await page.reload();
  await expect(page.locator('#bottomNav')).toBeVisible();
  expect(await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {weightPickerOptions} = await import('/js/domain/weight-picker.js');
    const rack = weightPickerOptions({name:'Dumbbell Lateral Raise'},state.settings);
    state.workouts.Push=[{name:'Cable Lateral Raise',attachment:'handle',unilateral:true,sets:2,target:'8',rest:60}];
    Object.assign(state.settings,{weightPicker:true,autoWarmup:true});
    state.logs={};
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
    return rack.values.map(item=>item.value);
  })).toEqual([1,3.5,6,8.25,12]);
  const sheet = page.getByRole('dialog',{name:'Pick weight'});
  for (const button of await page.locator('.work-sets [data-pick-weight]').all()) {
    await button.click();
    await expect(sheet.getByRole('option')).toHaveText(['5','6','10','11','15','16','20','21','22']);
    await sheet.getByRole('option',{name:'22',exact:true}).click();
    await expect(sheet.locator('[data-weight-detail]')).toContainText('21 + 1');
    await sheet.getByRole('button',{name:'Apply'}).click();
  }
  await expect(page.locator('.warmup-sets .wu-load')).toHaveText(['10 + 1','10 + 1']);
  await expect(page.locator('.warmup-sets .w').first()).toHaveValue('11');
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
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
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
  await pull.locator('.d').click();
  const weigh = page.locator('.session-weight-sheet');
  await expect(weigh).toBeVisible();
  await expect(weigh.locator('[name=weighIn]')).toHaveAttribute('data-unit','lb');
  await weigh.locator('[name=weighIn]').fill('176.4');
  await weigh.locator('[type=submit]').click();
  await expect(pull.locator('.d')).toBeChecked();
  expect(await page.evaluate(async ()=>(await import('/js/state.js')).state.weights.at(-1)?.weight)).toBe(80);
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const logged = await page.evaluate(async () => {
    const {state}=await import('/js/state.js');
    return Object.keys(state.logs).sort().map(date=>state.logs[date][0].exercises[0].sets[0].w);
  });
  expect(logged).toEqual(['6.25','4.535924']);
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

test('Quick units, plate presets and individual counts survive reload at 320px',async ({page})=>{
  await page.setViewportSize({width:320,height:710});
  await demo(page);
  const weights = page.locator('.gym-weights');
  const gear = page.locator('#page-settings [data-load-equipment]');
  async function openWeights() {
    await page.locator('#bottomNav [data-page=plan]').click();
    await page.locator('[data-plan-pane=training]').click();
    await page.locator('#plan-pane-training').getByRole('tab',{name:/Weights/}).click();
  }
  await openWeights();
  const plates = weights.locator('[data-gym-plates]');
  const unit = weights.locator('[data-workout-unit=lb]');
  await expect(plates.getByRole('button',{name:'Save plates'})).toBeInViewport({ratio:1});
  await plates.getByRole('button',{name:'Select all'}).click();
  await expect(plates.locator(':checked')).toHaveCount(9);
  await plates.getByRole('button',{name:'Clear'}).click();
  await expect(plates.locator(':checked')).toHaveCount(0);
  // Plate art must never intercept the middle of a small number's tap target.
  const five = plates.getByRole('checkbox',{name:'5 kg',exact:true});
  await five.check();
  await five.uncheck();
  await plates.getByRole('checkbox',{name:'20 kg',exact:true}).check();
  await plates.locator('[name=custom]').fill('2.25');
  await unit.click();
  await expect(unit).toHaveAttribute('aria-pressed','true');
  await expect(plates.locator('[data-plate-summary]')).toHaveText('2 selected');
  await plates.getByRole('button',{name:'Save plates'}).click();
  const tools=await openEquipment(page);
  await tools.locator('[data-key=load-equipment] summary').click();
  await expect(gear.locator('[name=unit]')).toHaveValue('kg');
  await gear.locator('[name=bar]').fill('20');
  await gear.getByRole('button',{name:'Save equipment'}).click();
  await gear.locator('[data-stock-fill]').click();
  await expect(gear.locator('[name=plates]')).toHaveValue('2.25, 20');
  await gear.locator('[data-stock-pairs]').click();
  const plus = gear.getByRole('button',{name:'Add one 20 kg plate'});
  await plus.click();
  await plus.click();
  const minus = gear.getByRole('button',{name:'Remove one 2.25 kg plate'});
  await minus.click();
  await minus.click();
  await expect(minus).toBeDisabled();
  await expect(gear.locator('[name=counts]')).toHaveValue('0, 4');
  await gear.getByRole('button',{name:'Save equipment'}).click();
  await leaveEquipment(page);
  await expect(plates.locator('.saved-plates li')).toHaveText(['0 × 2.25 kg','4 × 20 kg']);
  await page.reload();
  await openWeights();
  await expect(unit).toHaveAttribute('aria-pressed','true');
  await expect(plates.locator('.saved-plates li')).toHaveText(['0 × 2.25 kg','4 × 20 kg']);
  expect(await weights.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
});

import { test, expect } from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*', route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  page.on('pageerror',error=>{throw error;});
  await page.goto('/index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const row = {name:'Machine Low Row',cat:'back',grip:'wide',sets:4,target:'10',rest:75,note:'Source note'};
    state.workouts['Pull A'] = [row];
    state.workouts['Pull B'] = [{...row,grip:'close',sets:2,target:'8',rest:120,note:'My seat'}];
    state.workouts['Other station'] = [{...row,name:'Plate-Loaded Low Row'}];
    state.workouts['Single arm'] = [{...row,name:'Single-Arm Machine Low Row',unilateral:true}];
    state.workouts['Incomplete'] = [{...row,grip:undefined}];
    state.workouts['Old handle'] = [{...row,grip:'neutral'}];
  });
});
const copy = 'Copy setup from another day';
const plans = page=>page.evaluate(async ()=> (await import('/js/state.js')).state.workouts);
const source = page=>page.getByRole('option',{name:/Pull A.*Wide/i});
async function startEmpty(page) {
  await page.locator('[data-today-options]').click();
  await page.getByRole('button',{name:'Start empty workout'}).click();
  await expect(page.locator('#quickExerciseSearch')).toBeVisible();
}
async function capture(page,info,name) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath(name+'.png'),scale:'css',animations:'disabled'});
}

test('Plan copies only the grip from the same station and rejects a stale choice',async ({page},info)=>{
  await page.setViewportSize({width:320,height:710});
  const before=await plans(page);
  await page.locator('#bottomNav [data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
  await page.locator('[data-edit="Pull B"]').click();
  await page.locator('[data-ex="Machine Low Row"] [data-open-exercise]').click();
  const button = page.getByRole('button',{name:copy});
  await button.click();
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(source(page)).toBeVisible();
  await capture(page,info,'copy');
  await page.goBack();
  await expect(button).toBeFocused();
  expect(await plans(page)).toEqual(before);
  await button.click();
  await source(page).click();
  await expect(page.locator('.plan-exercise-detail [data-choice=grip]')).toContainText('Wide');
  await expect(button).toBeFocused();
  expect(await plans(page)).toEqual({...before,'Pull B':[{...before['Pull B'][0],grip:'wide'}]});
  await capture(page,info,'row');
  await button.click();
  await page.evaluate(async ()=>{delete (await import('/js/state.js')).state.workouts['Pull A'];});
  await source(page).click();
  await expect(page.locator('#toast')).toContainText('Setup changed');
  expect((await plans(page))['Pull B'][0].grip).toBe('wide');
});

test('quick add and active workout copy reuse the setup editor and preserve completed work',async ({page},info)=>{
  await page.setViewportSize({width:390,height:812});
  const before=await plans(page);
  await startEmpty(page);
  await page.locator('#quickExerciseSearch').fill('Machine Low Row');
  await page.locator('[data-quick-pick]').first().click();
  const setup=page.locator('.exercise-setup-sheet');
  await setup.locator('[data-setup-version]').filter({hasText:'Both arms'}).first().click();
  await setup.getByRole('button',{name:copy}).click();
  await source(page).click();
  await expect(setup.locator('[name=setup-grip]:checked')).toHaveValue('wide');
  await capture(page,info,'picker');
  await setup.getByRole('button',{name:'Confirm exercise'}).click();
  const first=page.locator('#session .work-sets tbody tr').first();
  await first.locator('[data-adjust-set]').click();
  const adjust = page.locator('.adjust-set-sheet');
  await adjust.locator('[data-adjust-exact]').click();
  await adjust.getByRole('textbox',{name:/Exact weight/}).fill('50');
  await adjust.getByRole('textbox',{name:'Exact reps'}).fill('8');
  await adjust.getByRole('button',{name:'Apply'}).click();
  await page.getByRole('button',{name:'Skip warm-up',exact:true}).click();
  await first.locator('.d').check();
  const options=page.locator('[data-exercise-options]').first();
  await options.click();
  await page.getByRole('button',{name:copy}).click();
  await page.getByRole('option',{name:/Pull B.*Close/i}).click();
  const editor=page.locator('.setup-sheet');
  await expect(editor.locator('[name=grip]:checked')).toHaveValue('close');
  await editor.getByRole('button',{name:'Cancel'}).click();
  await options.click();
  await page.getByRole('button',{name:'Change setup',exact:true}).click();
  await expect(editor.locator('[name=grip]:checked')).toHaveValue('wide');
  await editor.getByRole('button',{name:'Cancel'}).click();
  await options.click();
  await page.getByRole('button',{name:copy}).click();
  await page.getByRole('option',{name:/Pull B.*Close/i}).click();
  await editor.getByRole('button',{name:'Apply'}).click();
  await expect(first.locator('.d')).toBeChecked();
  await expect(first.locator('.w')).toHaveValue('50');
  await expect(first.locator('.r')).toHaveValue('8');
  await options.click();
  await page.getByRole('button',{name:'Change setup',exact:true}).click();
  await expect(editor.locator('[name=grip]:checked')).toHaveValue('close');
  expect(await plans(page)).toEqual(before);
});

for (const [query,name,width] of [['cuff pushdown','Single-Arm Tricep Pushdowns',430],
  ['triceps extension with a cuff','Single-Arm Overhead Cable Extension',320]]) {
  test(query+' preselects the wrist cuff with matching artwork',async ({page},info)=>{
    await page.setViewportSize({width,height:width===320 ? 710 : 900});
    await startEmpty(page);
    await page.locator('#quickExerciseSearch').fill(query);
    const result=page.locator('[data-quick-pick]').first();
    await expect(result).toBeVisible();
    await result.click();
    const sheet=page.locator('.exercise-setup-sheet');
    await expect(sheet).toBeVisible();
    if(await sheet.locator('[data-setup-version]').count()) {
      await sheet.locator('[data-setup-version]').filter({hasText:name}).first().click();
    }
    await expect(sheet.locator('[name=setup-attachment]:checked')).toHaveValue('cuff');
    await expect(sheet.locator('[data-setup-picture] img')).toHaveAttribute('src',/--cuff-/);
    await expect(sheet.locator('[data-setup-picture] canvas')).toBeVisible();
    await capture(page,info,'cuff-'+width);
    await sheet.getByRole('button',{name:'Confirm exercise'}).click();
    await expect(page.locator('#session .ex-card')).toHaveCount(1);
    await page.locator('[data-exercise-options]').first().click();
    await page.getByRole('button',{name:'Change setup',exact:true}).click();
    await expect(page.locator('.setup-sheet [name=attachment]:checked')).toHaveValue('cuff');
  });
}

test('copying a cable setup changes both controls and only saves the routine when requested',async ({page})=>{
  await page.setViewportSize({width:390,height:812});
  await page.evaluate(async ()=>{
    const {state} = await import('/js/state.js');
    const base={name:'Lat Pulldown',cat:'back',attachment:'vbar',sets:2,target:'8',rest:60,note:'Seat 2'};
    state.workouts['Cable source']=[{...base,attachment:'latbar',grip:'underhand',target:'12',note:'Seat 5'}];
    state.workouts['Cable target']=[base];
    (await import('/js/ui/session.js')).openSession('Cable target',undefined,{autoStart:true,fresh:true});
  });
  const before=await plans(page);
  const editor=page.locator('.setup-sheet');
  for(const save of [false,true]) {
    await page.locator('#session [data-exercise-options]').first().click();
    await page.getByRole('button',{name:copy}).click();
    await page.getByRole('option',{name:/Cable source.*Underhand/i}).click();
    await expect(editor.locator('[name=attachment]:checked')).toHaveValue('latbar');
    await expect(editor.locator('[name=grip]:checked')).toHaveValue('underhand');
    await editor.getByRole('checkbox',{name:'Save as routine default'}).setChecked(save);
    await editor.getByRole('button',{name:'Apply'}).click();
    await expect(editor).toHaveCount(0);
    if(!save) expect(await plans(page)).toEqual(before);
  }
  expect(await plans(page)).toEqual({...before,'Cable target':[{...before['Cable target'][0],attachment:'latbar',grip:'underhand'}]});
});

test('copy keeps an unfinished typed set on its original handles',async ({page})=>{
  await page.evaluate(async ()=>{
    const {state} = await import('/js/state.js');
    Object.assign(state.settings,{weightPicker:false,autoWarmup:false,suggestNextWeight:false});
    (await import('/js/ui/session.js')).openSession('Pull B',undefined,{autoStart:true,fresh:true});
  });
  const first=page.locator('#session .work-sets tbody tr').first();
  await first.locator('.w').fill('37');
  await first.locator('.r').fill('7');
  await page.locator('#session [data-exercise-options]').first().click();
  await page.getByRole('button',{name:copy}).click();
  await source(page).click();
  await page.locator('.setup-sheet').getByRole('button',{name:'Apply'}).click();
  await expect(page.locator('.setup-sheet')).toHaveCount(0);
  await expect(first.locator('.w')).toHaveValue('37');
  await expect(first.locator('.r')).toHaveValue('7');
  await expect(first.locator('.d')).not.toBeChecked();
  const grips=await page.locator('#session .work-sets tbody tr').evaluateAll(rows=>rows.map(row=>JSON.parse(row.dataset.setup).grip));
  expect(grips).toEqual(['close','wide']);
});

import {test, expect} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const id = '00000000-0000-4000-8000-000000000076';
  await page.addInitScript(id => {
    localStorage.setItem('gymTrackerDemoIndex:A', JSON.stringify([{id,name:'Empty diary'}]));
  },id);
  await page.goto('/index.html?demo-account=' + id);
  await expect(page.locator('#page-today')).toBeVisible();
});

async function openManualFood(page,meal) {
  await page.locator(`[data-meal="${meal}"] [data-diet-action=add]`).click();
  await page.locator('[data-food-method=manual]').click();
  return page.locator('.food-editor');
}

test('Preview demo explains unavailable tools on tap and keeps Create food manual',async({page})=>{
  const calls=[];
  const origin=new URL(page.url()).origin;
  page.on('request',request=>{
    const url=new URL(request.url());
    if (!/^https?:$/.test(url.protocol)) return;
    if (url.origin!==origin || /^\/(functions|auth|rest)\/v1\//.test(url.pathname)) calls.push(url.href);
  });
  const diary=()=>page.evaluate(async()=> (await import('/js/core/store.js')).read('dietDiary:guest',[]));
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.locator('[data-meal=Breakfast] [data-diet-action=add]').click();
  const picker=page.locator('.food-add-sheet');
  const manual=picker.locator('[data-food-method=manual]');
  const checkTools=async offline=>{
    await expect(picker.locator('[data-gemini-state=demo]')).toBeVisible();
    for (const method of ['chat','barcode','label','meal']) {
      const tool=picker.locator(`[data-food-method="${method}"]`);
      await expect(tool).toBeVisible();
      await tool.click();
      await expect(picker.locator('[data-food-toast]')).toHaveText(offline?'No internet connection':'This is unavailable right now');
      await expect(picker.locator('[data-food-toast]')).toBeInViewport();
      await expect(page.locator('.food-sheet')).toHaveCount(0);
    }
    await expect(manual).toBeEnabled();
  };
  await checkTools();
  await page.context().setOffline(true);
  await checkTools(true);
  await manual.click();
  const editor=page.locator('.food-editor');
  await expect(editor.locator('[data-sheet-close]')).toBeVisible();
  await expect(editor.getByRole('button',{name:'Cancel'})).toHaveCount(0);
  await editor.locator('[name=food]').fill('Oats with milk');
  await editor.locator('[name=portions]').fill('1.25');
  await editor.locator('[name=kcal]').fill('152');
  expect(await diary()).toHaveLength(0);
  await editor.locator('[type=submit]').click();
  await expect(editor).toBeHidden();
  expect(await diary()).toMatchObject([{name:'Oats with milk',meal:'Breakfast',portions:1.25,kcal:152}]);
  await page.locator('[data-meal=Lunch] [data-diet-action=add]').click();
  await expect(picker.locator('[data-review-food]')).toContainText('Oats with milk');
  await page.context().setOffline(false);
  await checkTools();
  expect(calls).toEqual([]);
});

test('Meals shows partial totals and fits long quick-add names at 320px', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  const name = 'Wholegrain'.repeat(10);
  await page.evaluate(async name => {
    const {write} = await import('/js/core/store.js');
    const {ymd} = await import('/js/core/dates.js');
    const {validateDiary} = await import('/js/domain/food-diary.js');
    const date = ymd(), meal = 'Breakfast';
    write('dietDiary:guest',validateDiary([
      {id:'known',date,meal,name,portions:2,kcal:180,protein:7},
      {id:'unknown',date,meal,name:'Extra serving',portions:1},
    ]));
    write('dietDiary:guest:goals',{kcal:2000,protein:100});
  },name);
  await page.locator('.nav-btn[data-page=diet]').click();
  const panel = page.locator('#diet-panel');
  await expect(panel.locator('.meal-row')).toHaveCount(2);
  await expect(panel.locator('.meal-row[data-edit-food=unknown]')).toContainText('–');
  await expect(panel.locator('[data-macro=protein]')).toContainText(/≥\s*14\s*g/);
  await expect(panel.locator('[data-macro=carbs]')).toContainText('–');
  await expect(panel).toContainText(/≥\s*360/);
  await expect(panel).not.toContainText(/NaN|(?:1\D?640|2\D?000)\s*kcal\s*(?:left|remaining)/i);

  const add = page.getByRole('button',{name:'Add food to Breakfast'});
  await add.press('Enter');
  const sheet = page.getByRole('dialog',{name:'Add food'});
  const row = sheet.locator('[data-pantry-row]').filter({hasText:name});
  await expect(row.locator('button[data-quick-food]')).toBeVisible();
  for (const element of [sheet.locator('.sheet-body'),row]) {
    expect(await element.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(add).toBeFocused();
  await expect(panel.locator('.meal-row')).toHaveCount(2);
});

test('Recent foods can repeat a portion or review a new amount without editing the original',async({page})=>{
  await page.setViewportSize({width:390,height:780});
  const original=await page.evaluate(async()=>{
    const {write}=await import('/js/core/store.js');
    const {ymd}=await import('/js/core/dates.js');
    const row={schemaVersion:2,id:'breakfast-oats',date:ymd(),meal:'Breakfast',name:'Oat flakes',gramsPerServing:100,
      portions:0.5,kcal:348,protein:13.22,carbs:53.3,fat:6.65,fiber:10.983};
    write('dietDiary:guest',[row]);
    return row;
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  const lunch=page.locator('[data-meal=Lunch]');
  const add=lunch.locator('[data-diet-action=add]');
  const sheet=page.locator('.food-add-sheet');
  const row=sheet.locator('[data-pantry-row]').filter({hasText:original.name});
  const food=page.locator('.food-sheet');
  await add.click();
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-pantry-tab=recent]')).toHaveAttribute('aria-selected','true');
  await expect(sheet.locator('[data-food-method=search]')).toHaveCount(0);
  await row.locator('button[data-quick-food]').click();
  await expect(lunch.locator('[data-edit-food]')).toContainText('50 g');
  await expect(lunch).toContainText('174 kcal');

  await add.click();
  await row.locator('button[data-review-food]').click();
  await expect(food.locator('[name=portions]')).toHaveValue('50');
  await food.locator('[name=portions]').fill('90');
  await food.locator('[data-sheet-close]').click();
  await expect(row).toBeVisible();
  await expect(lunch.locator('[data-edit-food]')).toHaveCount(1);
  await row.locator('button[data-review-food]').click();
  await expect(food.locator('[name=portions]')).toHaveValue('50');
  await food.locator('[name=portions]').fill('75');
  await food.locator('[data-save-favorite]').check();
  await food.locator('[type=submit]').click();
  await expect(lunch.locator('[data-edit-food]')).toHaveCount(2);
  await expect(lunch).toContainText('435 kcal');
  const rows=await page.evaluate(async()=> (await import('/js/core/store.js')).read('dietDiary:guest',[]));
  expect(new Set(rows.map(r=>r.id)).size).toBe(3);
  expect(rows.find(r=>r.id===original.id)).toEqual(original);
  expect(rows.filter(r=>r.meal==='Lunch')).toMatchObject([
    {name:original.name,gramsPerServing:100,portions:0.5,fiber:10.983},
    {name:original.name,gramsPerServing:100,portions:0.75,fiber:10.983},
  ]);
  await add.click();
  await sheet.locator('[data-pantry-tab=favorites]').click();
  await row.locator('[data-remove-favorite]').click();
  await expect(row).toHaveCount(0);
  await sheet.locator('[data-undo-favorite]').click();
  await expect(row).toContainText('75 g');
  await expect(sheet.locator('[data-undo-favorite]')).toBeHidden();
});

async function failNextWrite(page,suffix) {
  await page.evaluate(suffix => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (key.endsWith(suffix)) {
        Storage.prototype.setItem = original;
        throw new DOMException('Synthetic quota failure','QuotaExceededError');
      }
      return original.call(this,key,value);
    };
  },suffix);
}

test('Meals keeps water shortcuts, custom amounts and undo on the selected day', async ({page}) => {
  await page.setViewportSize({width:390,height:760});
  await page.locator('.nav-btn[data-page=diet]').click();
  await expect(page.locator('.water-total')).toHaveCount(0);
  await page.getByRole('tab',{name:'Daily Goals'}).click();
  const total = page.locator('.water-total');
  const undo = page.locator('[data-remove-water]');
  const custom = page.getByRole('dialog',{name:'Add water'});
  await page.locator('[data-water-add="250"]').click();
  await expect(total).toContainText('250');
  await expect(undo).toBeVisible();
  await page.locator('[data-diet-action=prev]').click();
  await expect(undo).toBeHidden();
  await page.locator('[data-water-add="500"]').click();
  await expect(custom).toBeHidden();
  await page.locator('[data-custom-water]').click();
  await custom.locator('[name=water]').fill('135');
  await failNextWrite(page,':water');
  await custom.locator('[type=submit]').click();
  await expect(custom.locator('[name=water]')).toHaveValue('135');
  await expect(total).toContainText('500');
  await custom.locator('[type=submit]').click();
  await expect(total).toContainText('635');
  await undo.click();
  await expect(total).toContainText('500');
  await undo.click();
  await expect(undo).toBeHidden();
  await page.locator('[data-diet-action=next]').click();
  await expect(total).toContainText('250');
  await expect(undo).toBeVisible();
});

test('Daily Goals tracks each day and rolls back an unsaved check', async ({page}) => {
  await page.setViewportSize({width:430,height:840});
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.getByRole('tab',{name:'Daily Goals'}).click();
  await page.locator('[data-diet-action=prev]').click();
  await page.locator('[data-new-goal]').click();
  const sheet = page.getByRole('dialog',{name:'Add goal'});
  await sheet.locator('[name=label]').fill('Pack lunch');
  await sheet.locator('[type=submit]').click();
  const item = page.getByRole('checkbox',{name:'Pack lunch'});
  await item.check();
  await page.locator('[data-diet-action=next]').click();
  await expect(item).not.toBeChecked();
  await failNextWrite(page,':checklist');
  await item.click();
  await expect(item).not.toBeChecked();
  await page.locator('[data-diet-action=prev]').click();
  await expect(item).toBeChecked();
});

test('Meals calendar jumps to logged dates and returns to a live Today', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  const [today,previous] = await page.evaluate(async () => {
    const {write} = await import('/js/core/store.js');
    const {ymd,addDays} = await import('/js/core/dates.js');
    const today = ymd(), previous = ymd(addDays(new Date(),-1));
    write('dietDiary:guest:water',[{id:'one',date:previous,ml:375}]);
    return [today,previous];
  });
  await page.locator('#todayFuelWater').click();
  await expect(page.locator('.meals-water')).toBeInViewport({ratio:1});
  await expect(page.locator('#water-title')).toBeFocused();
  const calendar = page.locator('[data-diet-action=date]');
  await calendar.press('Enter');
  const current = page.locator(`[data-diary-day="${today}"]`);
  await expect(current).toHaveAttribute('aria-pressed','true');
  await current.press('ArrowLeft');
  const day = page.locator(`[data-diary-day="${previous}"]`);
  await expect(day).toHaveAttribute('data-logged','');
  await expect(day).toBeFocused();
  await day.press('Enter');
  await expect(page.locator('.water-total')).toContainText('375');
  await expect(calendar).toBeFocused();
  await expect(page.locator('[data-water-target]')).toHaveCount(0);
  await calendar.click();
  // The previous calendar can still be fading out behind the active dialog.
  await page.getByRole('dialog').locator('[data-diary-today]').click();
  await expect(calendar.locator('time')).toHaveAttribute('datetime',today);
  await expect(page.locator('[data-water-target]')).toBeVisible();
  await page.getByRole('tab',{name:'Overview'}).click();
  await expect(page.locator('[data-diet-goals]')).toBeVisible();
});

test('Meals totals keep repeat, undo and recipe actions available', async ({page}) => {
  await page.setViewportSize({width:390,height:760});
  await page.evaluate(async () => {
    const {write} = await import('/js/core/store.js');
    const {ymd,addDays} = await import('/js/core/dates.js');
    const meal = 'Breakfast', portions = 1;
    write('dietDiary:guest',[
      {id:'a',date:ymd(),meal,portions,kcal:150,name:'Toast'},
      {id:'b',date:ymd(addDays(new Date(),-1)),meal,portions,kcal:80,name:'Apple'},
    ]);
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  const meal = page.locator('[data-meal=Breakfast]');
  const menu = meal.locator('[data-diet-action=options]');
  await page.getByRole('button',{name:'Totals only'}).click();
  await expect(meal.locator('.meal-row')).toHaveCount(0);
  await menu.click();
  await page.locator('[data-option=repeat]').click();
  await page.locator('[data-from]').click();
  await expect(meal).toContainText('230 kcal');
  await page.locator('#toast .toast-action').click();
  await expect(meal).toContainText('150 kcal');
  await page.getByRole('button',{name:'Show foods'}).click();
  await expect(meal.locator('.meal-row')).toHaveText(/Toast/);
  await menu.click();
  await page.locator('[data-option=recipe]').click();
  const sheet = page.getByRole('dialog',{name:'Save recipe'});
  await sheet.locator('[name=name]').fill('My breakfast');
  await sheet.locator('[type=submit]').click();
  await expect(sheet).toBeHidden();
  const recipes = await page.evaluate(async ()=>(await import('/js/core/store.js')).read('dietDiary:guest:recipes',[]));
  expect(recipes).toMatchObject([{name:'My breakfast',ingredients:[{id:'a'}]}]);
});

const scoreOf = (page,meal) => page.locator(`[data-meal="${meal}"] [data-meal-score]`);

test('nutrition details change the live and saved score even when macros match',async ({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(async ()=>{
    const {write}=await import('/js/core/store.js');
    write('dietDiary:guest:goals',{protein:90,carbs:225,fat:60,kcal:1800});
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  const food=await openManualFood(page,'Breakfast');
  await food.locator('[name=food]').fill('Granola with yogurt');
  await food.locator('.nutrition-details summary').click();
  const fill=async values=>{
    for (const [k,v] of Object.entries(values)) await food.locator(`[name=${k}]`).fill(String(v));
  };
  await fill({kcal:360,protein:18,carbs:45,fat:12});
  const preview=food.locator('[data-score-preview]');
  await expect(preview).toContainText('100/100');
  await fill({fiber:3,saturatedFat:4,saltGrams:0.6,addedSugar:13});
  await expect(preview).toContainText('88/100');
  await expect(food.locator('.sheet-actions [data-score-preview]')).toBeVisible();
  // WebKit can retain the original IntersectionObserver root after resizing
  // the emulated phone. Check the actual scroll area and visual viewport.
  await expect.poll(()=>food.evaluate(sheet=>{
    const bounds=selector=>sheet.querySelector(selector).getBoundingClientRect();
    const field=bounds('[name=addedSugar]'), body=bounds('.sheet-body');
    const score=bounds('[data-score-preview]'), viewport=window.visualViewport;
    return field.top>=body.top && field.bottom<=body.bottom && body.bottom<=score.top &&
      score.bottom<=viewport.offsetTop+viewport.height && field.top>=viewport.offsetTop;
  })).toBe(true);
  await page.screenshot({path:info.outputPath('manual-quality.png'),animations:'disabled',scale:'css'});
  await fill({saturatedFat:13});
  await expect(preview).toBeHidden();
  await food.locator('[type=submit]').click();
  await expect(food.locator('.form-error')).toContainText('total fat');
  await fill({saturatedFat:4});
  await food.locator('[type=submit]').click();
  const score=scoreOf(page,'Breakfast');
  await expect(score).toContainText('88/100');
  await score.click();
  const sheet=page.locator('.meal-score-sheet');
  await expect(sheet.locator('.score-parts')).toContainText(/Food quality\s*76\s*Macro match\s*100/);
  await expect(sheet.locator('.score-weight')).toContainText('50%');
  await expect(sheet.locator('[data-quality=addedSugar]')).toContainText('13 g');
  await expect(sheet.locator('[data-quality=fiber]')).toContainText('Below');
  await page.screenshot({path:info.outputPath('nutrition.png'),animations:'disabled',scale:'css'});
  await sheet.locator('[data-sheet-close]').click();
  await page.locator('[data-edit-food]').click();
  await food.locator('.nutrition-details summary').click();
  await food.locator('[name=addedSugar]').clear();
  await food.locator('[type=submit]').click();
  await expect(score).toContainText('94/100');
  await score.click();
  await expect(sheet.locator('.score-weight')).toContainText('37.5%');
  await sheet.locator('[data-quality-food]').click();
  await expect(food.locator('[name=addedSugar]')).toBeVisible();
  await food.locator('[name=addedSugar]').fill('13');
  await food.locator('[type=submit]').click();
  await page.reload();
  await page.locator('.nav-btn[data-page=diet]').click();
  await expect(score).toContainText('88/100');
});

for (const [width,theme,language] of [[320,'midnight','de'],[430,'ultra-white-glass','en']]) {
  test('manual food entry gives a quality score without goals at '+width,async ({page},info)=>{
    await page.setViewportSize({width,height:750});
    await page.evaluate(async ({theme,language})=>{
      const {state}=await import('/js/state.js');
      const {applyAppearance,THEME_SETS}=await import('/js/domain/appearance.js');
      applyAppearance(state.settings,THEME_SETS.find(t=>t.id===theme).appearance);
      Object.assign(state.settings,{language,clearBackgrounds:language==='en',keepOutlines:language==='de'});
      (await import('/js/ui/theme.js')).applyTheme();
    },{theme,language});
    await page.locator('.nav-btn[data-page=diet]').click();
    await page.locator('[data-meal=Breakfast] [data-diet-action=add]').click();
    await expect(page.locator('[data-food-method=search]')).toHaveCount(0);
    await page.locator('[data-food-method=manual]').click();
    const food=page.locator('.food-sheet'), de=language==='de';
    const name=de?'Haferflocken':'Oat flakes';
    await food.locator('[name=food]').fill(name);
    await food.locator('[name=foodBasis]').selectOption('g');
    const nutrients={kcal:348,protein:13.22,carbs:53.3,fat:6.65,fiber:10.983,saturatedFat:1.34,saltGrams:0.00495};
    await food.locator('.nutrition-details summary').click();
    for (const [k,v] of Object.entries(nutrients)) await food.locator(`[name=${k}]`).fill(String(v));
    await expect(food.locator('[name=addedSugar]')).toHaveValue('');
    await food.locator('[name=portions]').fill('50');
    await page.screenshot({path:info.outputPath('food.png'),animations:'disabled',scale:'css'});
    await food.locator('[type=submit]').click();
    const score=scoreOf(page,'Breakfast');
    await expect(score).toContainText(de?'Qualität':'Quality');
    await expect(score).toContainText('100/100');
    await expect(page.locator('[data-meal=Breakfast]')).toContainText('174 kcal');
    const entries=await page.evaluate(async()=> (await import('/js/core/store.js')).read('dietDiary:guest',[]));
    expect(entries).toMatchObject([{name,gramsPerServing:100,portions:0.5,...nutrients}]);
    expect(entries[0].addedSugar).toBeUndefined();
    await score.click();
    const details=page.locator('.meal-score-sheet');
    await expect(details.locator('[data-quality]')).toHaveCount(3);
    await expect(details.locator('[data-quality=fiber]')).toContainText(de?'5,49 g':'5.49 g');
    await expect(details.locator('.score-total')).toContainText(de?'Nur Nährwertqualität':'Food quality only');
    expect(await details.locator('.sheet-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath('quality-only.png'),animations:'disabled',scale:'css'});
  });
}

test('meal score compares whole portions to dated targets, including in totals only',async ({page},info)=>{
  await page.setViewportSize({width:390,height:810});
  await page.evaluate(async ()=>{
    const {write}=await import('/js/core/store.js');
    const {ymd,addDays}=await import('/js/core/dates.js');
    const today=ymd(), yesterday=ymd(addDays(new Date(),-1));
    const goals={protein:90,carbs:225,fat:60,kcal:1800};
    write('dietDiary:guest:goals',goals);
    write('dietDiary:guest:goals:history',{'0000-00-00':{protein:18,carbs:9,fat:4},[today]:goals});
    const rows=[
      {id:'a',date:today,meal:'Breakfast',name:'Yogurt',portions:2,kcal:36,protein:9,carbs:0,fat:0},
      {id:'b',date:today,meal:'Breakfast',name:'Granola',portions:0.5,kcal:144,protein:0,carbs:18,fat:8,source:'AI estimate'},
      {id:'c',date:yesterday,meal:'Breakfast',name:'Yogurt with granola',portions:1,kcal:144,protein:18,carbs:9,fat:4},
    ];
    write('dietDiary:guest',rows);
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  const score=scoreOf(page,'Breakfast');
  await expect(score).toContainText('70/100');
  await expect(page.locator('[data-meal-score]')).toHaveCount(1);
  await page.locator('[data-show-foods]').click();
  await expect(page.locator('.meal-row')).toHaveCount(0);
  await score.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Meal score'});
  await expect(dialog.locator('tbody tr').first()).toContainText(/Protein\s*18 g\s*50%\s*20%/);
  await expect(dialog).toContainText('Includes AI estimates');
  await dialog.locator('.score-help summary').click();
  await expect(dialog).toContainText('Doubling');
  await page.screenshot({path:info.outputPath('explanation.png'),animations:'disabled',scale:'css'});
  await page.goBack();
  await expect(score).toBeFocused();
  await page.locator('[data-diet-action=prev]').click();
  await expect(score).toContainText('100/100');
  await page.locator('[data-diet-action=next]').click();
  await expect(score).toContainText('70/100');
  await page.locator('[data-edit-food=b]').click();
  await page.getByRole('button',{name:'Remove',exact:true}).click();
  await expect(score).toContainText('20/100');
  await page.locator('#toast .toast-action').click();
  await expect(score).toContainText('70/100');
  const saved=await page.evaluate(async()=>(await import('/js/core/store.js')).read('dietDiary:guest',[]));
  expect(saved.every(row=>!('score' in row))).toBe(true);
});

test('missing food data and absent goals have direct fixes without invented scores',async ({page},info)=>{
  await page.setViewportSize({width:320,height:630});
  await page.evaluate(async ()=>{
    const {write}=await import('/js/core/store.js');
    const {ymd}=await import('/js/core/dates.js');
    write('dietDiary:guest',[{id:'fruit',date:ymd(),name:'Fruit and yogurt',meal:'Lunch',kcal:144,portions:1,protein:18,carbs:null,fat:4}]);
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  const score=scoreOf(page,'Lunch');
  await expect(score).toContainText('–');
  await score.click();
  const details=page.locator('.meal-score-sheet');
  await expect(details.locator('[data-complete-food]')).toContainText('Carbs');
  await page.screenshot({path:info.outputPath('missing.png'),animations:'disabled',scale:'css'});
  await details.getByRole('button',{name:'Set goals'}).click();
  const goals=page.locator('.diary-goal-sheet');
  for(const [name,value] of [['protein','90'],['carbs','225'],['fat','60']]){
    await goals.locator(`[name=${name}]`).fill(value);
  }
  await goals.locator('[type=submit]').click();
  await expect(score).toContainText('–');
  await score.click();
  await expect(details.getByRole('button',{name:'Set goals'})).toHaveCount(0);
  await details.locator('[data-complete-food]').click();
  const food=page.locator('.food-sheet');
  await food.locator('[name=carbs]').fill('9');
  await food.locator('[type=submit]').click();
  await expect(score).toContainText('70/100');
  await page.reload();
  await page.locator('.nav-btn[data-page=diet]').click();
  await expect(score).toContainText('70/100');
});

test('Manual entry previews the whole meal, follows carb cycling and clears incomplete inputs',async ({page},info)=>{
  await page.setViewportSize({width:390,height:760});
  await page.evaluate(async ()=>{
    const {write}=await import('/js/core/store.js');
    const {ymd}=await import('/js/core/dates.js');
    const {state}=await import('/js/state.js');
    state.schedule=Array(7).fill('sample');
    write('dietDiary:guest:goals',{protein:90,carbs:10,trainingCarbs:225,fat:60,kcal:1800});
    write('dietDiary:guest',[{id:'a',date:ymd(),name:'Yogurt',meal:'Lunch',kcal:72,portions:1,protein:18,carbs:0,fat:0}]);
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  await expect(scoreOf(page,'Lunch')).toContainText('20/100');
  const food=await openManualFood(page,'Lunch');
  const portions=food.locator('[name=portions]');
  await expect(portions).toHaveValue('1');
  await food.locator('[name=food]').fill('Granola');
  await food.locator('[name=kcal]').fill('72');
  const preview=food.locator('[data-score-preview]');
  await food.locator('[name=protein]').fill('0');
  await food.locator('[name=carbs]').fill('9');
  await expect(preview).toBeHidden();
  await food.locator('[name=fat]').fill('4');
  await expect(preview).toContainText('70/100');
  await portions.fill('2');
  await expect(preview).toContainText('83/100');
  await portions.fill('1');
  await food.locator('[name=carbs]').clear();
  await expect(preview).toBeHidden();
  await food.locator('[name=carbs]').fill('9');
  await expect(preview).toContainText('70/100');
  await page.screenshot({path:info.outputPath('manual.png'),animations:'disabled',scale:'css'});
  await food.locator('[type=submit]').click();
  await expect(scoreOf(page,'Lunch')).toContainText('70/100');
  await page.locator('#toast .toast-action').click();
  await expect(scoreOf(page,'Lunch')).toContainText('20/100');
});

for (const [width,theme,language] of [[320,'midnight','de'],[430,'ultra-white-glass','en']]) {
  test('meal scores fit long names and distinguish unknown and zero at '+width,async ({page},info)=>{
    await page.setViewportSize({width,height:780});
    await page.evaluate(async ({theme,language})=>{
      const {write}=await import('/js/core/store.js');
      const {ymd}=await import('/js/core/dates.js');
      const {state}=await import('/js/state.js');
      const {applyAppearance,THEME_SETS}=await import('/js/domain/appearance.js');
      applyAppearance(state.settings,THEME_SETS.find(t=>t.id===theme).appearance);
      Object.assign(state.settings,{language,clearBackgrounds:language==='en',keepOutlines:language==='de'});
      (await import('/js/ui/theme.js')).applyTheme();
      const date=ymd(), portions=1;
      write('dietDiary:guest:goals',{protein:90,carbs:225,fat:60,kcal:1800});
      write('dietDiary:guest',[
        {id:'a',date,meal:'Lunch',name:'Cottage cheese and fruit',portions,protein:18,carbs:9,fat:4,kcal:144},
        {id:'b',date,meal:'Dinner',name:'Filled pasta and seasonal vegetables',portions,protein:90,carbs:225,fat:60,kcal:1800},
        {id:'c',date,meal:'Snacks',name:'Tea',portions,protein:0,carbs:0,fat:0,kcal:0}
      ]);
    },{theme,language});
    await page.locator('.nav-btn[data-page=diet]').click();
    await expect(scoreOf(page,'Breakfast')).toHaveCount(0);
    await expect(scoreOf(page,'Dinner')).toContainText('100/100');
    await expect(scoreOf(page,'Snacks')).toContainText('–');
    const capture=async (locator,name)=>{
      await expect(locator).toBeVisible();
      expect(await locator.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
      await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled',scale:'css'});
    };
    const scores=await page.locator('[data-meal-score]').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().left));
    expect(new Set(scores).size).toBe(1);
    await capture(page.locator('#diet-panel'),'diary');
    await scoreOf(page,'Dinner').click();
    const sheet=page.locator('.meal-score-sheet');
    await expect(sheet.locator('h2')).toHaveText(language==='de'?'Mahlzeiten-Score':'Meal score');
    await expect(sheet.locator('.score-total strong')).toHaveText('100/100');
    await capture(sheet.locator('.sheet-body'),'score');
    await sheet.locator('[data-sheet-close]').click();
    await scoreOf(page,'Snacks').click();
    await expect(sheet.locator('.score-notice')).toContainText('0 g');
    await expect(sheet.locator('.score-total')).toHaveCount(0);
  });
}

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
  const quick = sheet.locator('[data-quick-food]').filter({hasText:name});
  await expect(quick).toBeVisible();
  for (const element of [sheet.locator('.sheet-body'),quick]) {
    expect(await element.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(add).toBeFocused();
  await expect(panel.locator('.meal-row')).toHaveCount(2);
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
  await page.locator('[data-diary-today]').click();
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

import { expect, test } from '@playwright/test';

async function openGoals(page) {
  await page.locator('#bottomNav [data-page=diet]').click();
  await expect(page.locator('#page-diet .water-total')).toHaveCount(0);
  await page.getByRole('tab',{name:'Daily Goals'}).click();
  await expect(page.locator('#diet-panel [data-new-goal]')).toBeVisible();
}

async function demo({page,baseURL}, width, checklist=[]) {
  const origin=new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  page.on('pageerror',error=>{throw error;});
  await page.setViewportSize({width,height:760});
  await page.goto('/');
  await page.getByRole('button',{name:({320:'Gray',390:'White',430:'Red'})[width],exact:true}).click();
  await page.locator('[data-entry-glass]').setChecked(width!==320);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async rows=>{
    const {write}=await import('/js/core/store.js');
    write('dietDiary:guest:checklist',rows);
    write('dietDiary:guest:water',[]);
    write('dietDiary:guest:water:goal',2000);
  },checklist);
  await openGoals(page);
}

async function fits(page) {
  await page.evaluate(()=>document.fonts.ready);
  const clipped=await page.locator('#page-diet, #diet-panel, #diet-panel .card, .goal-stat, .sheet-body, .sheet-actions')
    .evaluateAll(nodes=>nodes.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
  expect(clipped).toEqual([]);
}

async function totals(row,done,missed) {
  await expect(row).toContainText(done+' done');
  await expect(row).toContainText(missed+' missed');
  if (done+missed) await expect(row).toContainText(Math.round(100*done/(done+missed))+'%');
}

test('Daily Goals saves a long goal, keeps its history after editing and supports delete and Undo at 320px',async({page,baseURL})=>{
  await demo({page,baseURL},320);
  const sheet=page.getByRole('dialog');
  const label='Walk 20,000 steps '+ 'x'.repeat(78);
  await page.locator('[data-new-goal]').click();
  await sheet.locator('[name=label]').fill(label);
  await fits(page);
  await sheet.getByRole('button',{name:'Add goal',exact:true}).click();
  const box=page.locator('[data-meal-check]');
  await expect(box).toHaveAccessibleName(label);
  await expect(box).not.toBeChecked();
  const stat=page.locator('.goal-stat').filter({hasText:'Walk'});
  await expect(stat.locator('.goal-stat-head .icon')).toBeVisible();
  await totals(stat,0,0);
  await fits(page);
  await box.check();
  await totals(stat,1,0);
  await page.locator('[data-edit-check]').click();
  await expect(sheet.locator('[name=label]')).toHaveValue(label);
  await sheet.locator('[name=label]').fill('Walk outside');
  await sheet.getByRole('button',{name:'Save',exact:true}).click();
  await expect(stat).toContainText('Walk outside');
  await page.reload();
  await openGoals(page);
  await expect(box).toHaveAccessibleName('Walk outside');
  await expect(box).toBeChecked();
  await totals(stat,1,0);
  await page.locator('[data-edit-check]').click();
  await sheet.getByRole('button',{name:'Delete goal',exact:true}).click();
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  await expect(box).toHaveCount(0);
  await expect(stat).toHaveCount(0);
  await page.locator('#toast .toast-action').click();
  await expect(box).toBeChecked();
  await totals(stat,1,0);
  await box.uncheck();
  await totals(stat,0,0);
});

test('Daily Goals counts water automatically and undo reopens the goal at 390px',async({page,baseURL})=>{
  await demo({page,baseURL},390);
  await page.locator('[data-water-target]').click();
  const sheet=page.getByRole('dialog');
  await sheet.locator('[name=water]').fill('500');
  await sheet.getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.locator('.water-total')).toContainText('500');
  const drink=page.locator('[data-water-add="250"]');
  const stat=page.locator('[data-goal-stat=water]');
  await drink.click();
  await totals(stat,0,0);
  await drink.click();
  await totals(stat,1,0);
  await drink.click();
  await totals(stat,1,0);
  await fits(page);
  await page.locator('[data-remove-water]').click();
  await totals(stat,1,0);
  await page.locator('[data-remove-water]').click();
  await totals(stat,0,0);
  await page.reload();
  await openGoals(page);
  await expect(page.locator('.water-total')).toContainText(/250\s*\/\s*500/);
});

test('Daily Goals uses existing checklist history for calendar weeks, months and years at 430px',async({page,baseURL})=>{
  // A Thursday. The legacy row has no start date, and today is still open.
  await page.clock.setFixedTime(new Date('2026-03-19T12:00:00'));
  await demo({page,baseURL},430,[{id:'run',label:'Go running',days:['2026-02-28','2026-03-01','2026-03-18']}]);
  const stat=page.locator('.goal-stat').filter({hasText:'Go running'});
  const period=async name=>{
    const button=page.locator('[data-goal-period='+name+']');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed','true');
  };
  await period('week');
  await totals(stat,1,2);
  await period('month');
  await totals(stat,2,16);
  await page.locator('[data-goal-move="-1"]').click();
  await totals(stat,1,0);
  await expect(page.locator('.goal-range')).toContainText('February 2026');
  await page.locator('[data-goal-move="1"]').click();
  await expect(page.locator('[data-goal-move="1"]')).toBeDisabled();
  await totals(stat,2,16);
  await period('year');
  await totals(stat,3,16);
  await fits(page);
  await period('week');
  const box=page.locator('[data-meal-check="run"]');
  await expect(box).not.toBeChecked();
  await page.locator('[data-diet-action=prev]').click();
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.locator('[data-diet-action=next]').click();
  await totals(stat,0,3);
  await box.check();
  await totals(stat,1,3);
  await page.locator('[data-diet-action=prev]').click();
  await expect(box).not.toBeChecked();
});

test('Drink corrections keep the selected day, goal and IDs, with a discardable draft',async({page,baseURL})=>{
  await page.clock.setFixedTime(new Date('2026-03-19T12:00:00'));
  await demo({page,baseURL},320);
  const load=()=>page.evaluate(async()=>(await import('/js/core/store.js')).read('dietDiary:guest:water',[]));
  const today={id:'today',date:'2026-03-19',ml:500,target:2000};
  const yesterday={id:'old',date:'2026-03-18',ml:1000,target:2000};
  const initial=[yesterday,today,{id:'last',date:'2026-03-18',ml:100,target:1500}];
  await page.evaluate(async rows=>(await import('/js/core/store.js')).write('dietDiary:guest:water',rows),initial);
  await page.locator('[data-diet-action=prev]').click();
  await expect(page.locator('.goal-water-name')).toContainText('400 ml short');
  await page.locator('[data-drink-log]').click();
  const amount=page.locator('[data-drink-ml]').first(), remove=page.locator('[data-remove-drink]').last();
  await expect(page.locator('.drink-log-sheet .goal-title .icon')).toBeVisible();
  await fits(page);
  await amount.fill('1500');
  await remove.click();
  await expect(page.locator('[data-drink-total]')).toHaveText('1,500 ml');
  await remove.click();
  await expect(page.locator('[data-drink-total]')).toHaveText('1,600 ml');
  await page.locator('.drink-log-sheet [data-sheet-close]').click();
  expect(await load()).toEqual(initial);
  await page.locator('[data-drink-log]').click();
  await amount.fill('0');
  await page.locator('.drink-log-sheet [type=submit]').click();
  await expect(page.locator('.drink-log-sheet .form-error')).toContainText('10000');
  await amount.fill('1500');
  await remove.click();
  await page.locator('.drink-log-sheet [type=submit]').click();
  await expect(page.locator('.goal-water-name')).toContainText('Goal reached');
  expect(await load()).toEqual([{...yesterday,ml:1500,target:1500},today]);
  await page.locator('[data-diet-action=next]').click();
  await expect(page.locator('.goal-water-name')).toContainText('1,500 ml left');
});

test('A concurrent drink correction cannot be replaced by an older draft or Undo',async({page,baseURL})=>{
  await demo({page,baseURL},390);
  await page.locator('[data-water-add="250"]').click();
  await page.locator('[data-drink-log]').click();
  await page.locator('[data-drink-ml]').fill('750');
  await page.evaluate(async()=>{
    const {read,write}=await import('/js/core/store.js');
    const key='dietDiary:guest:water', rows=read(key,[]);
    rows[0].ml=500;
    write(key,rows);
  });
  await page.locator('.drink-log-sheet [type=submit]').click();
  await expect(page.locator('.drink-log-sheet .form-error')).toContainText('Drinks changed');
  await page.locator('.drink-log-sheet [data-sheet-close]').click();
  await page.locator('[data-remove-water]').click();
  await expect(page.locator('.water-total')).toContainText('500 /');
});

test('Goal streaks include yesterday while today is open and suggestions only fill a draft',async({page,baseURL})=>{
  await page.clock.setFixedTime(new Date('2026-03-19T12:00:00'));
  await demo({page,baseURL},430,[{id:'walk',label:'Walk outside',startedOn:'2026-03-01',days:['2026-03-17','2026-03-18']}]);
  await expect(page.locator('.goal-streak')).toContainText('2 consecutive days');
  await page.locator('[data-meal-check]').check();
  await expect(page.locator('.goal-streak')).toContainText('3 consecutive days');
  await page.locator('[data-new-goal]').click();
  await expect(page.locator('.goal-suggestions')).not.toContainText('Walk outside');
  await expect(page.locator('.goal-suggestions .icon')).toHaveCount(3);
  await fits(page);
  await page.locator('[data-goal-suggestion]').first().click();
  await expect(page.locator('.personal-goal-sheet [name=label]')).toHaveValue('Stretch');
  await page.locator('.personal-goal-sheet [data-sheet-close]').click();
  await expect(page.locator('[data-meal-check]')).toHaveCount(1);
  await page.locator('[data-goal-move="-1"]').click();
  await page.locator('[data-goal-reset]').click();
  await expect(page.locator('.goal-days [data-current=true] b')).toHaveText('19');
  await expect(page.locator('[data-goal-reset]')).toHaveCount(0);
});

test('Daily Goals follows midnight and keeps previous drink targets when today changes',async({page,baseURL})=>{
  await page.clock.setFixedTime(new Date('2026-03-18T21:00:00'));
  await demo({page,baseURL},390,[{id:'run',label:'Go running',days:[]},{id:'rest',label:'Sleep 8 hours',days:[]}]);
  const run=page.locator('[data-meal-check=run]');
  await run.check();
  await page.locator('[data-custom-water]').click();
  const sheet=page.getByRole('dialog');
  await sheet.locator('[name=water]').fill('2000');
  await sheet.getByRole('button',{name:'Add',exact:true}).click();
  const water=page.locator('[data-goal-stat=water]');
  await totals(water,1,0);
  await page.clock.setFixedTime(new Date('2026-03-19T07:00:00'));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(run).not.toBeChecked();
  await totals(page.locator('[data-goal-stat=run]'),1,0);
  await totals(page.locator('[data-goal-stat=rest]'),0,1);
  await page.locator('[data-water-target]').click();
  await sheet.locator('[name=water]').fill('2500');
  await sheet.getByRole('button',{name:'Save',exact:true}).click();
  await totals(water,1,0);
  await page.locator('[data-diet-action=prev]').click();
  await expect(page.locator('.water-total')).toContainText(/2,000\s*\/\s*2,000/);
  await expect(run).toBeChecked();
  await page.locator('#bottomNav [data-page=today]').click();
  await page.locator('#todayFuelWater').click();
  await expect(page.locator('#diet-tab-Checklist')).toHaveAttribute('aria-selected','true');
  await expect(page.locator('.water-total')).toContainText(/0\s*\/\s*2,500/);
  await expect(run).not.toBeChecked();
});

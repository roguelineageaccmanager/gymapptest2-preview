import { test, expect } from '@playwright/test';

async function demo(page, width) {
  await page.setViewportSize({width, height: 660});
  await page.goto('/index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('[data-today-options]')).toBeVisible();
}

test.beforeEach(async ({page, baseURL}) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  page.on('pageerror', error => { throw error; });
});

const menu = (page, name) => page.locator(`[data-routine-options="${name}"]`);
const dialog = page => page.getByRole('dialog');
const action = (page, key) => dialog(page).locator(`[data-option="${key}"]`);
const title = page => page.locator('.plan-routine-top h1');

test('workouts have separate compact surfaces and full-size controls', async ({page}) => {
  await demo(page,320);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    state.settings.clearBackgrounds = false;
    (await import('/js/ui/theme.js')).applyTheme();
  });
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
  const rows = page.locator('[data-routine]');
  await expect(rows).toHaveCount(7);
  await expect(page.locator('.plan-workout-list')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  for (const selector of ['.more-trigger','.more-trigger .icon']) {
    await expect(rows.first().locator(selector)).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  }
  for (const width of [320,390,430]) {
    await page.setViewportSize({width,height:760});
    const layout = await rows.evaluateAll(items => items.map((item,i) => {
      const box = item.getBoundingClientRect();
      const controls = [...item.querySelectorAll('button')].map(button=>button.getBoundingClientRect());
      const gap = i ? box.top - items[i - 1].getBoundingClientRect().bottom : 8;
      return {
        spaced:gap>=7 && parseFloat(getComputedStyle(item).borderRadius)>0,
        compact:box.height<=56,
        fits:box.right<=innerWidth && item.scrollWidth<=item.clientWidth,
        reachable:controls.every((b,j)=>b.width>=44 && b.height>=44 && (!j || controls[j-1].right<=b.left)),
      };
    }));
    for (const item of layout) expect(item, String(width)).toEqual({spaced:true,compact:true,fits:true,reachable:true});
  }
  await page.evaluate(async ()=>{
    const {state}=await import('/js/state.js');
    (await import('/js/ui/theme.js')).applyTheme({...state.settings,glassSurfaces:true,clearBackgrounds:true,keepOutlines:false});
  });
  for(const el of [rows.first(),rows.first().locator('.routine')]) {
    await expect(el).toHaveCSS('background-image','none');
    await expect(el).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(el).toHaveCSS('backdrop-filter','none');
  }
});

test('workouts follow Keep outlines without divider lines on clear backgrounds', async ({page},testInfo) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await demo(page,320);
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
  const rows = page.locator('.compact-routines [data-routine]');
  await expect(rows).toHaveCount(7);
  for (const [width,theme] of [[320,'Purple'],[390,'Gray'],[430,'White']]) {
    await page.setViewportSize({width,height:800});
    for (const keepOutlines of [true,false]) {
      await page.evaluate(async ({theme,keepOutlines}) => {
        const {THEME_SETS}=await import('/js/domain/appearance.js');
        const {applyTheme}=await import('/js/ui/theme.js');
        const palette=THEME_SETS.find(p=>p.name===theme);
        applyTheme({...palette.appearance,glassSurfaces:true,clearBackgrounds:true,keepOutlines});
      },{theme,keepOutlines});
      await page.screenshot({path:testInfo.outputPath(width+'-'+keepOutlines+'.png'),scale:'css'});
      const style = await rows.evaluateAll(items => items.map(item => ({
        frame:getComputedStyle(item).outlineStyle,
        divider:getComputedStyle(item,'::before').content,
        fill:getComputedStyle(item).backgroundColor,
      })));
      for (const row of style) expect(row,theme+' outlines '+keepOutlines).toEqual({
        frame:keepOutlines ? 'solid' : 'none',divider:'none',fill:'rgba(0, 0, 0, 0)',
      });
    }
  }
});

test('workout illustrations respect saved badges, repeated days and setup reminders', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await demo(page,320);
  await page.locator('.nav-btn[data-page=plan]').click();
  const cables = page.locator('[data-edit="Cables and sides"]');
  await expect(cables.locator('.routine-cover [data-setup-art]')).toHaveAttribute('src', /lat-pulldown--latbar--wide-thumb/);
  await expect(cables.locator('.guide-cutout')).toBeVisible();
  await expect(cables).toHaveAccessibleName(/Cables and sides.*Attachment needed/);
  const reminder = cables.locator('.routine-missing .plan-warning');
  await expect(reminder).toBeVisible();
  await expect(reminder).toHaveCSS('animation-name','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(reminder).toHaveCSS('animation-name',/attn-pulse/);
  await menu(page,'Legs and machines').click();
  await expect(action(page,'edit')).toHaveAccessibleDescription('2 incomplete setups');
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const {state,savePlan} = await import('/js/state.js');
    state.settings.workoutBadges = {'Cables and sides':'WWW'};
    state.schedule = {0:'Cables and sides',2:'Cables and sides',4:'Cables and sides'};
    savePlan();
  });
  await expect(cables.locator('.routine-mark')).toHaveText('WWW');
  await expect(cables.locator('[data-setup-art]')).toHaveCount(0);
  await expect(cables.locator('.routine-days')).toHaveText('Mon, Wed, Fri');
  await expect(cables.locator('small')).toContainText('5 exercises · 10 sets');
  expect(await cables.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.locator('[data-edit=Bodyweight] .routine-days')).toHaveCount(0);
  await cables.locator('.routine-cover').click();
  await expect(title(page)).toHaveText('Cables and sides');
});

test('upcoming icons follow the saved workout and open its read-only preview', async ({page}) => {
  await page.clock.setFixedTime(new Date(2026,11,28,12));
  await demo(page,320);
  const list = page.locator('#page-today .up-weeks');
  const covers = list.locator('.routine-cover');
  await expect(covers).toHaveCount(7);
  const cables = list.locator('[data-preview="2027-01-01"]');
  await expect(cables.locator('[data-setup-art]')).toHaveAttribute('src', /lat-pulldown--latbar--wide-thumb/);
  await cables.locator('.routine-cover').scrollIntoViewIfNeeded();
  await cables.locator('.guide-cutout').click();
  await expect(page.locator('#session.session-preview .preview-note')).toBeVisible();
  await expect(page.locator('#session')).toContainText('Cables and sides');
  await page.locator('#sessionBack').click();
  await page.locator('#page-today [data-more]').click();
  await expect(covers).toHaveCount(14);
  await expect(list.locator('[data-preview="2027-01-08"] [data-setup-art]')).toHaveAttribute('src', /lat-pulldown--latbar--wide-thumb/);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    state.settings.workoutBadges = {Bodyweight:'BW'};
    Object.assign(state.schedule,{2:null,3:null,4:null});
    (await import('/js/ui/today.js')).renderToday();
  });
  await expect(list.locator('[data-preview="2026-12-29"] .routine-mark')).toHaveText('BW');
  const rest = list.locator('.up-rest-group').first();
  await expect(rest.locator('.routine-cover .icon')).toBeVisible();
  await expect(rest.locator('.up-name')).toContainText('3 days');
  expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('Workout menu opens the intended editor, returns focus and keeps the drag target separate', async ({page}) => {
  await demo(page, 320);
  await page.locator('.nav-btn[data-page=plan]').click();
  const grip = page.locator('[data-routine="Bodyweight"] [data-drag-workout]');
  await grip.press('Alt+ArrowUp');
  await expect(page.locator('[data-routine]').first()).toHaveAttribute('data-routine','Bodyweight');
  await expect(grip).toBeFocused();
  const trigger = menu(page,'Cables and sides');
  await trigger.evaluate(el => el.scrollIntoView({block:'center'}));
  const offset = await page.evaluate(() => scrollY);
  expect(offset).toBeGreaterThan(0);
  await trigger.press('Enter');
  await expect(dialog(page)).toBeFocused();
  await expect(action(page,'start')).toHaveCount(0);
  await expect(action(page,'edit')).toHaveAccessibleDescription(/attachment/i);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await action(page,'edit').click();
  await expect(title(page)).toHaveText('Cables and sides');
  await expect(title(page)).toBeFocused();
  await expect(page.locator('#sheetRoot')).toBeEmpty();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(offset);
});

test('Rename, duplicate and delete keep the right workout and require explicit deletion', async ({page}) => {
  await demo(page, 390);
  await page.locator('.nav-btn[data-page=plan]').click();
  const original = 'Dumbbells', next = 'Long workout with dumbbells and benches';
  await menu(page,original).click();
  await action(page,'rename').click();
  const field = dialog(page).getByRole('textbox');
  await expect(field).toBeFocused();
  await field.fill('Bodyweight');
  await field.press('Enter');
  await expect(dialog(page).locator('.form-error')).toContainText('already have');
  await field.fill(next);
  await field.press('Enter');
  await expect(menu(page,next)).toBeFocused();
  await expect(menu(page,original)).toHaveCount(0);
  await menu(page,next).click();
  await action(page,'edit').click();
  await expect(title(page)).toHaveText(next);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const exercises = page.locator('.plan-summary-row');
  const before = await exercises.allTextContents();
  expect(before.length).toBeGreaterThan(0);
  await menu(page,next).click();
  await action(page,'duplicate').click();
  await field.fill('Duplicate');
  await field.press('Enter');
  await expect(title(page)).toHaveText('Duplicate');
  expect(await exercises.allTextContents()).toEqual(before);
  for (const confirm of [false, true]) {
    await menu(page,'Duplicate').click();
    await action(page,'delete').click();
    await expect(dialog(page)).toContainText('workout history stays');
    await dialog(page).getByRole('button',{name:confirm ? 'Delete' : 'Cancel', exact:true}).click();
    if (!confirm) await expect(title(page)).toHaveText('Duplicate');
  }
  await expect(menu(page,next)).toBeVisible();
  await expect(menu(page,'Duplicate')).toHaveCount(0);
  await expect(page.locator('[data-routine]')).toHaveCount(7);
});

test('closing an exercise restores its own routine position with browser and on-screen Back', async ({page}) => {
  await demo(page,320);
  await page.locator('.nav-btn[data-page=plan]').click();
  await menu(page,'Bodyweight').click();
  await action(page,'edit').click();
  await expect(title(page)).toHaveText('Bodyweight');
  const exercise = page.locator('[data-open-exercise]').last();
  for (const browserBack of [true,false]) {
    // Capture the offset at the actual click, after the entry animation and
    // browser's automatic scrolling of the target have settled.
    await exercise.evaluate(el => {
      el.scrollIntoView({block:'center'});
      el.addEventListener('click', () => { window.routineOffset = scrollY; }, {once:true, capture:true});
    });
    await exercise.click();
    const offset = await page.evaluate(() => window.routineOffset);
    expect(offset).toBeGreaterThan(0);
    const back = page.locator('[data-close-exercise]');
    await expect(back).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    if (browserBack) await page.goBack();
    else await back.click();
    await expect(exercise).toBeFocused();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(offset);
  }
});

test('Edit plan from a running workout above another exercise restores the correct header and timer', async ({page}) => {
  await demo(page, 320);
  const name = 'Logging sampler';
  await page.locator('.nav-btn[data-page=plan]').click();
  await menu(page,name).click();
  await action(page,'start').click();
  await expect(page.locator('#sessionTitle')).toHaveText(name);
  const active = () => page.evaluate(async () => (await import('/js/ui/session.js')).getActive());
  const running = await active();
  expect(running.day).toBe(name);
  await page.locator('#sessionBack').click();
  await menu(page,'Bodyweight').click();
  await expect(action(page,'start')).toHaveCount(0);
  await expect(action(page,'resume')).toHaveCount(0);
  await action(page,'edit').click();
  // Save a nonzero scroll position in the editor under the running workout.
  const exercise = page.locator('[data-open-exercise]').last();
  await exercise.evaluate(el => el.scrollIntoView({block:'center'}));
  await exercise.click();
  await expect(page.locator('[data-close-exercise]')).toBeVisible();
  await page.locator('#activeBar button').click();
  await page.locator('#sessionOptions').click();
  await action(page,'plan').click();
  await expect(title(page)).toHaveText(name);
  await expect(page.locator('#sheetRoot')).toBeEmpty();
  await expect(title(page)).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('#activeBar')).toContainText(name);
  await menu(page,name).click();
  await action(page,'resume').click();
  await expect(page.locator('#session')).toBeVisible();
  expect(await active()).toMatchObject({key:running.key, startedAt:running.startedAt});
});

test('editing a running routine offline keeps checked sets and drops only unused rows and exercises',async ({page})=>{
  await demo(page,390);
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts['Edit mid-session']=[
      {name:'Leg Press',grip:'feetStandard',sets:3,target:'8',rest:60},
      {name:'Plank',sets:1,target:'30 s',rest:60},
    ];
    state.schedule[(new Date().getDay()+6)%7]='Edit mid-session';
    Object.assign(state.settings,{weightPicker:false,autoWarmup:false});
    saveSettings();savePlan();
  });
  await page.locator('.nav-btn[data-page=plan]').click();
  await menu(page,'Edit mid-session').click();
  await action(page,'start').click();
  await expect(page.locator('#sessionClockLabel')).toHaveText('In gym');
  const active=()=>page.evaluate(async ()=>(await import('/js/ui/session.js')).getActive());
  const {key,startedAt}=await active();
  await expect(page.locator('#session [data-quick-exercise]')).toHaveCount(0);
  const leg=page.locator('#session .ex-card').filter({hasText:'Leg Press'});
  const sets=leg.locator('.work-sets tbody tr');
  for (const [i,w] of ['120','140'].entries()) {
    await sets.nth(i).locator('.w').fill(w);
    await sets.nth(i).locator('.r').fill('8');
    await sets.nth(i).locator('.d').check();
  }
  await page.context().setOffline(true);
  await page.locator('#sessionOptions').click();
  await action(page,'plan').click();
  await expect(title(page)).toHaveText('Edit mid-session');
  await page.locator('[data-ex="Leg Press"] [data-open-exercise]').click();
  const minus=page.locator('.plan-exercise-detail [data-sets="-1"]');
  await minus.click();
  await minus.click();
  await page.locator('[data-close-exercise]').click();
  await page.locator('[data-ex="Plank"] [data-open-exercise]').click();
  await page.locator('.plan-exercise-detail [data-remove]').click();
  await page.getByRole('button',{name:'Remove',exact:true}).click();
  await expect(page.locator('[data-ex="Plank"] [data-open-exercise]')).toHaveCount(0);
  await page.locator('#activeBar button').click();
  await expect(page.locator('#session .ex-card')).toHaveCount(1);
  await expect(sets).toHaveCount(2);
  await expect(sets.locator('.d:checked')).toHaveCount(2);
  await expect(sets.last().locator('.w')).toHaveValue('140');
  expect(await active()).toMatchObject({key,startedAt});
  await page.context().setOffline(false);
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const result=await page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    return {next:state.workouts['Edit mid-session'],logs:Object.values(state.logs).flat().filter(s=>s.day==='Edit mid-session')};
  });
  expect(result.next).toMatchObject([{name:'Leg Press',sets:1}]);
  expect(result.logs).toMatchObject([{exercises:[{name:'Leg Press',sets:[{w:'120',done:true},{w:'140',done:true}]}]}]);
});

test('Today and unscheduled workout menus point to the right plan without changing the current workout', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await demo(page, 430);
  const trigger = page.locator('[data-today-options]');
  await trigger.click();
  await action(page,'preview').click();
  await expect(page.locator('#sessionTitle')).toHaveText('Logging sampler');
  await page.locator('#sessionBack').click();
  await trigger.click();
  await action(page,'edit').click();
  await expect(title(page)).toHaveText('Logging sampler');
  await page.locator('[data-routine-back]').click();
  await page.locator('.nav-btn[data-page=today]').click();
  await trigger.click();
  await action(page,'choose').click();
  await dialog(page).locator('[data-launch]').filter({hasText:'Dumbbells'}).click();
  await page.locator('#sessionOptions').click();
  await expect(action(page,'add')).toBeVisible();
  await expect(action(page,'plan')).toHaveAccessibleDescription(/future workouts/);
  await action(page,'plan').click();
  await expect(title(page)).toHaveText('Dumbbells');
  await expect(page.locator('#activeBar')).toContainText('Dumbbells');
});

test('workout rows keep their touch targets separate and reorder by pointer and keyboard', async ({page}) => {
  await demo(page, 390);
  await page.locator('.nav-btn[data-page=plan]').click();
  const rows = page.locator('[data-routine]');
  for (const width of [320,390,430]) {
    await page.setViewportSize({width,height:820});
    await expect.poll(() => rows.evaluateAll(items => items.length > 1 && items.every(row => {
      const [drag,edit,more] = [...row.querySelectorAll('button')].map(button => button.getBoundingClientRect());
      return drag.width >= 44 && more.width >= 44 && drag.right <= edit.left && edit.right <= more.left
        && row.scrollWidth <= row.clientWidth && more.right <= innerWidth;
    }))).toBe(true);
  }
  const grip = rows.first().locator('[data-drag-workout]');
  await grip.dragTo(rows.nth(1),{targetPosition:{x:20,y:50}});
  await expect(rows.first()).toHaveAttribute('data-routine','Bodyweight');
  await grip.press('Alt+ArrowDown');
  await expect(rows.first()).toHaveAttribute('data-routine','Logging sampler');
  await expect(rows.nth(1).locator('[data-drag-workout]')).toBeFocused();
});

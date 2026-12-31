import {test, expect} from '@playwright/test';

const longName = 'Upper body strength and conditioning';
const examples = {
  Legs:[{name:'Leg Press',sets:3,target:'10',rest:60}],
  [longName]:[{name:'Barbell Bench Press',sets:3,target:'8',rest:60}],
};

async function schedule(page, baseURL, width, theme, workouts) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  await page.clock.setFixedTime(new Date(2026,11,30,12));
  await page.setViewportSize({width,height:width===320 ? 610 : 800});
  await page.emulateMedia({reducedMotion:width===390 ? 'no-preference' : 'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:theme,exact:true}).click();
  await page.locator('[data-entry-glass]').setChecked(width!==320);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('#page-today.active').waitFor();
  await page.evaluate(async ({width,workouts})=>{
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    const {applyTheme}=await import('/js/ui/theme.js');
    Object.assign(state.settings,{weekPlan:null,rotation:null,clearBackgrounds:width!==320,keepOutlines:width===430});
    state.schedule={0:null,1:null,2:null,3:null,4:null,5:null,6:null};
    state.workouts=workouts;
    saveSettings();
    savePlan();
    applyTheme();
  },{width,workouts});
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=schedule]').click();
  return page.locator('[data-schedule-setup]');
}

async function capture(page,info,name) {
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button',{name:'Save schedule'})).toBeInViewport({ratio:.98});
  expect(await sheet.evaluate(el=>[el,...el.querySelectorAll('.sheet-body,.quick-days,.quick-workout,.sheet-actions,.btn')]
    .every(node=>node.scrollWidth<=node.clientWidth+1))).toBe(true);
  await page.screenshot({path:info.outputPath(name+'-'+page.viewportSize().width+'.png'),scale:'css',animations:'disabled'});
}

for (const [width,theme] of [[320,'Gray'],[390,'Purple'],[430,'White']]) {
  test('Quick setup keeps keyboard focus, date and workout through Back at '+width,async ({page,baseURL},info)=>{
    const quick=await schedule(page,baseURL,width,theme,examples);
    await quick.press('Enter');
    const dialog=page.getByRole('dialog',{name:'Quick setup'});
    const pick=dialog.locator('[data-quick-workout]');
    const today=dialog.getByRole('radio',{name:'Wednesday 30 Dec'});
    await expect(today).toBeChecked();
    await expect(today).toHaveAttribute('aria-current','date');
    await pick.press('Enter');
    const chooser=page.getByRole('dialog',{name:'Choose workout'});
    const legs=chooser.getByRole('option',{name:/Legs/});
    const upper=chooser.getByRole('option',{name:/Upper body/});
    await expect(legs).toBeFocused();
    await expect(upper).toHaveCSS('outline-style',width===430 ? 'solid' : 'none');
    await page.keyboard.press('ArrowDown');
    await expect(upper).toBeFocused();
    await expect(upper).not.toHaveCSS('outline-style','none');
    await page.screenshot({path:info.outputPath('choose-'+width+'.png'),scale:'css',animations:'disabled'});
    await page.goBack();
    await expect(pick).toBeFocused();
    await expect(pick).toContainText('Legs');
    await pick.press('Space');
    await expect(legs).toBeFocused();
    await page.keyboard.press('End');
    await expect(upper).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(pick).toBeFocused();
    await expect(pick).toContainText(longName);
    await page.keyboard.press('Tab');
    await expect(today).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const friday=dialog.getByRole('radio',{name:'Friday 1 Jan'});
    await expect(friday).toBeChecked();
    await expect(friday).toBeFocused();
    await expect(dialog.locator('.quick-days')).toHaveCSS('outline-style',width===430 ? 'solid' : 'none');
    await expect(dialog.locator('.quick-repeat')).toHaveText('Every Friday');
    await capture(page,info,'quick');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button',{name:'Save schedule'})).toBeFocused();
    await page.keyboard.press('Enter');
    const day=page.locator('#plan-pane-schedule [data-day="4"]');
    await expect(day).toContainText(longName);
    await expect(day).toBeFocused();
    await page.reload();
    await expect(page.locator('#bottomNav')).toBeVisible();
    expect(await page.evaluate(async ()=>(await import('/js/state.js')).state.schedule[4])).toBe(longName);
  });

  test('Quick setup with no workouts can cancel and create from Schedule at '+width,async ({page,baseURL},info)=>{
    const quick=await schedule(page,baseURL,width,theme,{});
    await quick.click();
    const dialog=page.getByRole('dialog',{name:'Quick setup'});
    await expect(dialog.locator('.quick-starter li')).toHaveCount(3);
    await capture(page,info,'starter');
    await page.goBack();
    await expect(quick).toBeFocused();
    await page.locator('#plan-pane-schedule [data-day="1"]').click();
    await page.locator('[data-schedule-new]').click();
    const prompt=page.getByRole('dialog',{name:'New workout'});
    await expect(prompt).toBeVisible();
    await page.goBack();
    await expect(prompt).toBeHidden();
    await quick.click();
    await dialog.getByRole('button',{name:'Create a workout'}).click();
    await prompt.getByRole('textbox').fill('Push');
    await prompt.getByRole('button',{name:'Create',exact:true}).click();
    await expect(page.locator('.plan-routine-top h1')).toHaveText('Push');
    await page.locator('[data-routine-back]').click();
    await page.locator('[data-plan-pane=schedule]').click();
    await page.locator('[data-week-step="1"]').click();
    await quick.click();
    await expect(dialog.locator('.quick-workout')).toContainText('Push');
    await expect(dialog.locator('[data-quick-workout]')).toHaveCount(0);
    await dialog.getByRole('radio',{name:'Tuesday 5 Jan'}).check();
    await expect(dialog.locator('.quick-repeat')).toHaveText('Tuesday 5 Jan only');
    await dialog.getByRole('button',{name:'Save schedule'}).click();
    await expect(page.locator('#plan-pane-schedule [data-day="1"]')).toContainText('Push');
    await page.locator('[data-week-step="-1"]').click();
    await expect(page.locator('#plan-pane-schedule [data-day="1"]')).not.toContainText('Push');
  });
}

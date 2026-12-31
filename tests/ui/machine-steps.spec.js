import {test, expect} from '@playwright/test';

test('Pick weight remembers applied machine steps per exercise and discards cancelled edits at 320px', async ({page,baseURL},testInfo) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.setViewportSize({width:320,height:740});
  await page.goto('/');
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    Object.assign(state.settings,{weightPicker:true,weightUnit:'kg',autoWarmup:false,loadEquipment:{},machineLoads:{}});
    state.logs = {};
    state.workouts.Legs = ['Leg Extension','Seated Leg Curl'].map(name=>({name,sets:1,target:'8',rest:0}));
    (await import('/js/ui/session.js')).openSession('Legs',undefined,{autoStart:true,fresh:true});
  });

  const cards = page.locator('#session .ex-card');
  await expect(cards).toHaveCount(2);
  const weight = cards.first().locator('.work-sets [data-pick-weight]');
  const sheet = page.getByRole('dialog',{name:'Pick weight'});
  const step = sheet.locator('[data-machine-step]');
  const option = name => sheet.getByRole('option',{name,exact:true});
  const apply = sheet.getByRole('button',{name:'Apply',exact:true});
  const close = sheet.getByRole('button',{name:'Close',exact:true});
  await weight.click();
  await expect(step).toHaveText(/\bStep\D+5\s*kg/);
  await expect(option('15')).toHaveCount(1);
  await step.click();
  await page.locator('[data-step-value="10"]').click();
  await expect(step).toContainText('10 kg');
  await expect(option('15')).toHaveCount(0);
  await option('30').click();
  await apply.click();
  await expect(weight.locator('[data-weight-value]')).toHaveText('30');

  await weight.click();
  await expect(step).toContainText('10 kg');
  await step.click();
  await page.locator('[data-step-value="custom"]').click();
  await page.locator('[data-custom-step]').fill('0');
  await page.locator('[data-apply-step]').click();
  await expect(page.locator('.machine-step-sheet .form-status')).toContainText('Enter');
  await page.locator('[data-custom-step]').fill('7.5');
  await page.locator('[data-apply-step]').click();
  await expect(step).toContainText('7.5 kg');
  await expect(option('22.5')).toHaveCount(1);
  await expect(option('20')).toHaveCount(0);
  expect(await sheet.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('custom-machine-step.png'),scale:'css',animations:'disabled'});
  // The new step must save even if the selected weight stays the same.
  await option('30').click();
  await apply.click();
  await expect(sheet).toBeHidden();
  await weight.click();
  await expect(step).toContainText('7.5 kg');
  await step.click();
  await page.locator('[data-step-value="5"]').click();
  await expect(step).toHaveText(/\bStep\D+5\s*kg/);
  await close.click();
  await weight.click();
  await expect(step).toContainText('7.5 kg');
  await expect(sheet.getByRole('option',{selected:true})).toHaveText('30');
  await close.click();

  const second = cards.nth(1);
  const title = second.locator('.exercise-title-link');
  if (await title.getAttribute('aria-expanded') === 'false') await title.click();
  await second.locator('.work-sets [data-pick-weight]').click();
  await expect(step).toHaveText(/\bStep\D+5\s*kg/);
  await expect(option('20')).toHaveCount(1);
  await expect(option('22.5')).toHaveCount(0);
});

for (const [width,theme] of [[390,'Purple'],[430,'White']]) {
  test('Leg press updates its suggested load and pending warm-up without changing logged weight at '+width, async ({page,baseURL},testInfo)=>{
    const local = new URL(baseURL).origin;
    await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
    await page.setViewportSize({width,height:810});
    await page.goto('/');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').setChecked(true);
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#page-today')).toBeVisible();
    await page.evaluate(async width=>{
      const {state} = await import('/js/state.js');
      Object.assign(state.settings,{weightPicker:true,weightUnit:'kg',autoWarmup:true,
        clearBackgrounds:true,keepOutlines:width===430,progressSuggestions:true,
        progressIncreaseKg:2.5,deloadWeek:false,loadEquipment:{},machineLoads:{}});
      const {applyTheme} = await import('/js/ui/theme.js');
      applyTheme();
      const setup = {name:'Leg Press',grip:'feetStandard'};
      state.workouts.Legs=[{...setup,sets:1,target:'8',rest:0}];
      state.logs={'2025-11-18':[{day:'Legs',exercises:[{...setup,sets:[{w:'100',r:'8',done:true}]}]}]};
      (await import('/js/ui/session.js')).openSession('Legs',undefined,{autoStart:true,fresh:true});
    },width);
    const card = page.locator('#session .ex-card').first();
    const work = card.locator('.work-sets [data-pick-weight]');
    const warm = card.locator('.warmup-sets .w');
    await expect(work).toContainText('100');
    await expect(warm).toHaveValue('70');
    await expect(card.locator('[data-load-hint]')).toContainText('110');
    await work.click();
    const sheet=page.getByRole('dialog',{name:'Pick weight'});
    await expect(sheet.locator('[data-machine-step]')).toContainText('10 kg');
    await sheet.locator('[data-machine-step]').click();
    await expect(page.locator('[data-step-value="10"]')).toHaveAttribute('aria-pressed','true');
    await page.screenshot({path:testInfo.outputPath('leg-press-steps-'+width+'.png'),scale:'css',animations:'disabled'});
    await page.locator('[data-step-value="5"]').click();
    await expect(sheet.getByRole('option',{selected:true})).toHaveText('100');
    await sheet.getByRole('button',{name:'Apply',exact:true}).click();
    await expect(warm).toHaveValue('75');
    await expect(card.locator('[data-load-hint]')).toContainText('105');
    await expect(work).toContainText('100');
    await page.locator('#sessionBack').click();
    await page.locator('#activeBar button').click();
    await expect(warm).toHaveValue('75');
    await work.click();
    await expect(sheet.locator('[data-machine-step]')).toContainText('5 kg');
  });
}

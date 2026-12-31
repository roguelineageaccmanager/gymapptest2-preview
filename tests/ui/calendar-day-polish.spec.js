import {test, expect} from '@playwright/test';

async function openCalendar(page, baseURL, width, theme) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date(2026,11,28,12));
  await page.setViewportSize({width,height:width===320 ? 670 : 790});
  await page.emulateMedia({reducedMotion:width===390?'no-preference':'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:theme,exact:true}).click();
  await page.locator('[data-entry-glass]').setChecked(width!==320);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('#page-today').waitFor();
  await page.evaluate(async width=>{
    const {state} = await import('/js/state.js');
    const {applyTheme} = await import('/js/ui/theme.js');
    Object.assign(state.settings,{clearBackgrounds:width!==320,keepOutlines:width===430});
    applyTheme();
  },width);
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.locator('[data-stats-tab=calendar]').click();
}

for (const [width,theme] of [[320,'Gray'],[390,'Purple'],[430,'White']]) {
  test('Calendar day tabs keep actions in Workout and show diary values at '+width,async({page,baseURL},testInfo)=>{
    await openCalendar(page,baseURL,width,theme);
    const today=page.locator('[data-calendar-panel] .cal-cell.today');
    await today.click();
    const sheet=page.locator('.day-sheet');
    const workout=sheet.getByRole('tab',{name:'Workout'});
    const meals=sheet.getByRole('tab',{name:'Meals'});
    const controls=sheet.locator('.sheet-actions');
    const fits=async()=>expect(await sheet.evaluate(el=>[el,...el.querySelectorAll('.sheet-body,.seg-panel:not([hidden]),.sheet-actions,.diary-nutrients')]
      .every(node=>node.scrollWidth<=node.clientWidth+1))).toBe(true);
    const shot=async n=>page.screenshot({path:testInfo.outputPath(n+'-'+width+'.png'),scale:'css',animations:'disabled'});
    await expect(workout).toHaveAttribute('aria-selected','true');
    await expect(workout.locator('.icon')).toBeVisible();
    await expect(meals.locator('.icon')).toBeVisible();
    await expect(sheet.locator('.log-plan .log-head')).toContainText('Logging sampler');
    const outline = width===430 ? 'solid' : 'none';
    await expect(sheet.locator('.log-plan')).toHaveCSS('outline-style',outline);
    await expect(sheet.locator('.log-plan .log-ex').first()).toHaveCSS('outline-style','none');
    await expect(controls.locator('.btn .icon')).toHaveCount(2);
    await fits();
    await shot('workout');
    await workout.press('ArrowRight');
    await expect(meals).toBeFocused();
    await expect(meals).toHaveAttribute('aria-selected','true');
    await expect(controls).toBeHidden();
    await expect(sheet.locator('.day-meals .diary-nutrients [data-macro]')).toHaveCount(3);
    await expect(sheet.locator('.day-meal').first()).toHaveCSS('outline-style',outline);
    await expect(sheet.locator('.day-meals [data-diet-goals],.day-meals button')).toHaveCount(0);
    const total = await page.evaluate(async() => {
      const {foodOn,foodKcalText} = await import('/js/ui/diet.js');
      return foodKcalText(foodOn('2026-12-28'));
    });
    await expect(sheet.locator('.day-meals .meals-summary')).toContainText(total);
    await fits();
    await shot('meals');
    await meals.press('ArrowLeft');
    await expect(workout).toBeFocused();
    await expect(controls).toBeVisible();
    await controls.getByRole('button',{name:'Bypass day'}).click();
    await expect(today).toHaveClass(/bypass/);
    await today.click();
    await expect(sheet.locator('.day-overview')).toContainText('Bypass day');
    await expect(sheet.getByRole('button',{name:'Undo bypass'}).locator('.icon')).toBeVisible();
    await fits();
    await shot('bypass');
    await sheet.getByRole('button',{name:'Undo bypass'}).click();
    await expect(today).not.toHaveClass(/bypass/);
    const future = page.locator('[data-calendar-panel] [data-day="2026-12-29"]');
    await future.click();
    await expect(sheet.locator('.sheet-actions button')).toHaveCount(1);
    await expect(sheet.getByRole('button',{name:'Bypass day'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(future).toBeFocused();
    await page.locator('[data-calendar-panel] [data-day="2026-12-27"]').click();
    await expect(sheet.locator('.log-session').first()).toHaveCSS('outline-style',outline);
    await expect(sheet.locator('[data-log-options]').first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await fits();
  });
}

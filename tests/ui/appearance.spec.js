import { expect, test } from '@playwright/test';

const clear = 'rgba(0, 0, 0, 0)';

test.beforeEach(async ({page, baseURL}) => {
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.goto(new URL('index.html', baseURL).href);
  await expect(page.getByRole('heading', {name:'Gym Tracker Preview'})).toBeVisible();
});

for (const [theme, width] of [['Graphite', 390], ['Midnight', 320], ['Ultra White Glass', 390]]) {
  test(`${theme} keeps button, tab and row appearances distinct at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:760});
    await page.getByRole('button', {name:theme, exact:true}).click();
    const signIn = page.getByRole('button', {name:'Sign in', exact:true});
    await expect(signIn).toBeVisible();
    await expect(signIn).not.toHaveCSS('background-color', clear);
    await expect(page.getByRole('tab', {name:'Create account'})).toHaveCSS('background-color', clear);
    await expect(page.getByRole('button', {name:'Forgot password?'})).toHaveCSS('background-color', clear);
    await page.getByRole('button', {name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    const nav = page.locator('#bottomNav');
    await nav.getByRole('button', {name:'Meals'}).click();
    const meal = page.locator('.meal-row').first();
    const checkMeals = async () => {
      await expect(page.getByRole('tab', {name:'Checklist'})).toHaveCSS('background-color', clear);
      await expect(page.getByRole('button', {name:'Edit goal'})).toHaveCSS('box-shadow', 'none');
      await expect(meal).toHaveCSS('background-color', clear);
      await expect(meal).toHaveCSS('box-shadow', 'none');
    };
    await checkMeals();

    await page.evaluate(async () => {
      const {state} = await import('./js/state.js');
      state.settings.buttonFinish = 'outline';
      (await import('./js/ui/theme.js')).applyTheme();
    });
    await checkMeals();
    await nav.getByRole('button', {name:'Stats'}).click();
    await expect(page.getByRole('button', {name:'Rank ladder'})).toHaveCSS('background-color', clear);
    await expect(page.getByRole('button', {name:'Rank ladder'})).toHaveCSS('position', 'absolute');
    await expect(page.locator('.rank-hero-heading h2')).toHaveCSS('text-transform', 'uppercase');
    await expect(page.getByRole('tab', {name:'Calendar'})).toHaveCSS('background-color', clear);
    await page.getByRole('tab', {name:'Analytics'}).click();
    await expect(page.getByRole('button', {name:/^Show all .* entries$/})).toHaveCSS('background-color', clear);
    const lift = page.locator('.strength-lift-list .rank-exercise').first();
    await expect(lift).toHaveCSS('background-color', clear);
    await expect(lift).toHaveCSS('box-shadow', 'none');
    await expect(lift.locator('.rank-exercise-name b')).toHaveCSS('white-space', 'normal');
    await page.evaluate(async () => {
      const {go} = await import('./js/core/router.js');
      const {openSettings} = await import('./js/ui/settings.js');
      go('today');
      openSettings();
    });
    const customize = page.getByRole('button', {name:/^Customize/});
    await expect(customize).toHaveCSS('background-color', clear);
    await customize.click();
    await expect(page.getByRole('tab', {name:'Background'})).toHaveCSS('background-color', clear);
    await page.getByRole('button', {name:'Back', exact:true}).click();
    await expect(customize).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('empty Schedule opens straight to days and keeps the editor within the phone', async ({page}) => {
  await page.setViewportSize({width:320, height:610});
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  await page.locator('.dev-fab').click();
  await page.getByRole('tab', {name:'Scenarios'}).click();
  await page.getByRole('button', {name:'Empty week', exact:true}).click();
  await page.locator('#bottomNav').getByRole('button', {name:/^Plan/}).click();
  await page.getByRole('tab', {name:'Schedule'}).click();
  await expect(page.getByText('Plan your first workout', {exact:true})).toHaveCount(0);
  const todayBadge = page.locator('.schedule-day.is-today .schedule-day-date');
  await expect(todayBadge).toHaveCSS('min-height', '46px');
  await expect(todayBadge).toHaveCSS('width', '49px');
  const day = page.locator('[data-day="0"]');
  await day.focus();
  await day.press('Enter');
  const dialog = page.getByRole('dialog', {name:/Monday/});
  const workout = dialog.getByRole('button', {name:/^Workout:/});
  await expect(workout).toBeInViewport({ratio:0.98});
  await expect(dialog.getByRole('button', {name:'Save schedule'})).toBeInViewport({ratio:0.98});
  await expect(dialog.getByRole('button', {name:'Swap with another day'})).toHaveCSS('background-color', clear);
  await expect(dialog.getByRole('switch', {name:'Repeat every Monday'})).not.toBeChecked();
  await workout.click();
  const chooser = page.getByRole('dialog', {name:'Choose workout'});
  const rest = chooser.getByRole('option', {name:'Rest day'});
  await expect(rest).toHaveCSS('border-top-width', '0px');
  await expect(rest).not.toHaveCSS('background-color', clear);
  await rest.click();
  await expect(workout).toHaveAccessibleName('Workout: Rest day');
  await expect(workout).toBeFocused();
  await dialog.getByRole('button', {name:'Save schedule'}).click();
  await expect(day).toContainText('Rest day');
  await expect(day).toBeFocused();
  await day.click();
  await workout.click();
  await expect(chooser.getByRole('option', {name:'Rest day'})).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(workout).toHaveAccessibleName('Workout: Rest day');
  await workout.click();
  await chooser.getByRole('option', {name:/^Dumbbells/}).click();
  await dialog.getByRole('switch', {name:'Repeat every Monday'}).check();
  await expect(dialog.getByText('Every Monday')).toBeVisible();
  await dialog.getByRole('button', {name:'Save schedule'}).click();
  await expect(day).toContainText('Dumbbells');
  const fixedMonday = await page.evaluate(async () => (await import('./js/state.js')).state.settings.weekPlan.fixed[0]);
  expect(fixedMonday).toBe('Dumbbells');
});

test('a stale cloud schedule does not trigger a write back or exclude the active Legs day', async ({page}) => {
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  const result = await page.evaluate(async () => {
    const { state, applyPlan, localPlan, currentStrengthStats } = await import('./js/state.js');
    const { saveWeekPlan } = await import('./js/ui/week-plan.js');
    const { weekKey } = await import('./js/domain/week-plan.js');
    const { listen } = await import('./js/core/store.js');
    const currentWeek = weekKey();
    saveWeekPlan({on:true,weeks:{[currentWeek]:{0:'Legs and machines'}}});
    const stale = {...localPlan(),schedule:{0:'Dumbbells',1:null,2:null,3:null,4:null,5:null,6:null}};
    let edits = 0;
    const stop = listen('gym:plan-changed', () => { edits++; });
    for (let attempt = 0; attempt < 3; attempt++) {
      applyPlan(stale);
      await Promise.resolve();
    }
    stop();
    const score = currentStrengthStats();
    return {edits,day:state.schedule[0],legsRanked:score.exercises.some(lift => lift.muscle === 'quads' && lift.rank)};
  });
  expect(result).toEqual({edits:0,day:'Legs and machines',legsRanked:true});
});

test('saved workout tiles and the current-day highlight stay visible in Ultra White Glass', async ({page}) => {
  await page.getByRole('button', {name:'Ultra White Glass', exact:true}).click();
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  await page.locator('.dev-fab').click();
  await page.getByRole('tab', {name:'Scenarios'}).click();
  await page.getByRole('button', {name:'Finish workout', exact:true}).click();
  const tile = page.locator('.post-stats li').first();
  await expect(tile).not.toHaveCSS('background-color', clear);
  await expect(tile).not.toHaveCSS('border-radius', '0px');
  await expect(page.locator('#page-today .week-day.today')).not.toHaveCSS('background-color', clear);
  await expect(page.locator('#page-today .fuel-item').first()).not.toHaveCSS('background-color', clear);
});

test('timed exercises fit on a narrow phone and specific sets can be removed and undone', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button', {name:'Ultra White Glass', exact:true}).click();
  await page.evaluate(async () => {
    (await import('./js/ui/session.js')).openExerciseTest([
      {name:'Plank',cat:'abs',sets:2,target:'30 s'},
      {name:'Side Plank',cat:'abs',sets:4,target:'30 s',unilateral:true},
    ]);
  });
  const plank = page.locator('.ex-card').first();
  const rows = plank.locator('.work-sets tbody tr');
  const timer = rows.first().getByRole('group',{name:'Set 1 timer'});
  const start = timer.getByRole('button',{name:'Start',exact:true});
  const reset = timer.getByRole('button',{name:'Reset timer'});
  await expect(reset).toBeHidden();
  await start.click();
  await expect(timer.getByRole('timer')).not.toHaveText('0:00',{timeout:3500});
  await timer.getByRole('button',{name:'Pause',exact:true}).click();
  await expect(rows.first().locator('.r')).not.toHaveValue('0');
  await reset.click();
  await expect(timer.getByRole('timer')).toHaveText('0:00');
  await expect(start).toBeFocused();
  expect(await plank.locator('.timed-sets').evaluate(el=>el.scrollWidth)).toBe(await plank.locator('.timed-sets').evaluate(el=>el.clientWidth));
  await rows.nth(0).locator('.r').fill('34');
  await rows.nth(1).locator('.r').fill('48');
  await plank.getByRole('button',{name:/Remove a set/}).click();
  const remove = page.getByRole('dialog',{name:'Remove a set'});
  await remove.getByRole('option',{name:/^Set 1/}).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.r')).toHaveValue('48');
  await expect(plank.getByRole('button',{name:/Remove a set/})).toBeDisabled();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(rows.first().locator('.r')).toHaveValue('34');
  await expect(rows.nth(1).locator('.r')).toHaveValue('48');
  const sides = page.locator('.ex-card').nth(1);
  await sides.getByRole('button',{name:/Remove a set/}).click();
  await remove.getByRole('option',{name:/^Set L1 \/ R1/}).click();
  await expect(sides.locator('.work-sets tbody tr')).toHaveCount(2);
});

test('food entry shares the theme input fill, defaults scanned amounts and scales manual drinks', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button', {name:'Ultra White Glass', exact:true}).click();
  const signInFill=await page.getByLabel('Email',{exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(signInFill).not.toBe(clear);
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('#bottomNav').getByRole('button',{name:'Meals'}).click();
  await page.route('https://world.openfoodfacts.org/api/v3/product/**', route=>route.fulfill({
    headers:{'access-control-allow-origin':'*'},
    json:{product:{product_name:'Sample scanned drink',quantity:'250 ml',nutrition_data_per:'100g',nutriments:{'energy-kcal_100g':46}}},
  }));
  const add=page.getByRole('button',{name:'Add food to Breakfast'});
  await add.click();
  await page.getByRole('button',{name:'Barcode',exact:true}).click();
  const scan=page.getByRole('dialog',{name:'Scan barcode'});
  await expect(scan.getByLabel('Barcode number')).toHaveCSS('background-color',signInFill);
  await scan.getByLabel('Barcode number').fill('3017620422003');
  await scan.getByRole('button',{name:'Look up barcode'}).click();
  await expect(scan.getByLabel('Amount (ml)')).toHaveValue('250');
  await expect(scan.getByText('115 kcal for this amount')).toBeVisible();
  await scan.getByLabel('Amount (ml)').fill('125');
  await scan.getByRole('button',{name:'Log food'}).click();
  await expect(page.getByRole('button',{name:/Sample scanned drink.*125 ml/})).toBeVisible();
  await add.click();
  await page.getByRole('button',{name:'Create food',exact:true}).click();
  const manual=page.getByRole('dialog',{name:'Create food'});
  await manual.getByLabel('Name',{exact:true}).fill('Manual drink');
  await manual.getByLabel('Nutrition values').selectOption('ml');
  await manual.getByLabel('Amount (ml)').fill('330');
  await expect(manual.locator('[name=kcal]')).toHaveCSS('background-color',signInFill);
  await manual.locator('[name=kcal]').fill('40');
  await expect(manual.getByText('132 kcal for this amount')).toBeVisible();
  await manual.getByRole('button',{name:'Log food'}).click();
  await page.getByRole('button',{name:/Manual drink.*330 ml/}).click();
  const edited=page.getByRole('dialog',{name:'Edit food'});
  await expect(edited.getByLabel('Nutrition values')).toHaveValue('ml');
  await expect(edited.getByLabel('Amount (ml)')).toHaveValue('330');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
});

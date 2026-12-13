import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';

const clear = 'rgba(0, 0, 0, 0)';

test.beforeEach(async ({page, baseURL}) => {
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.goto(new URL('index.html', baseURL).href);
  await expect(page.getByRole('heading', {name:'Track workouts. Get stronger.'})).toBeVisible();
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
  await page.locator('.page.active .dev-fab').click();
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
  await page.locator('.page.active .dev-fab').click();
  await page.getByRole('tab', {name:'Scenarios'}).click();
  await page.getByRole('button', {name:'Finish workout', exact:true}).click();
  const tile = page.locator('.post-stats li').first();
  await expect(tile).toHaveCSS('background-color', clear);
  await expect(tile).toBeVisible();
  await expect(tile).not.toHaveCSS('border-radius', '0px');
  await expect(page.locator('#page-today .week-day.today')).not.toHaveCSS('background-color', clear);
  const fuel = page.locator('#page-today .fuel-item').first();
  await expect(fuel).toHaveCSS('background-color', clear);
  await expect(fuel).toHaveCSS('outline-style', 'solid');
  await expect(fuel.locator('progress')).toBeVisible();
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
  const addSet = () => plank.evaluate(card => {
    card.querySelector('[data-add]').click();
    return card.querySelector('.work-sets tbody tr:last-child').getAnimations().length;
  });
  expect(await addSet()).toBe(1);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(async () => (await import('./js/ui/theme.js')).setVisualEffects(false));
  expect(await addSet()).toBe(0);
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

test('workout backgrounds and outlines respect their settings and leave room between rows', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button',{name:'Lagoon',exact:true}).click();
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  const today = page.locator('#page-today');
  const nav = page.locator('#bottomNav');
  await expect(today.locator('.ready-list')).toHaveCSS('background-color',clear);
  await expect(today.locator('.fuel-item').first()).toHaveCSS('background-color',clear);
  await expect(today.locator('.ready-start')).not.toHaveCSS('box-shadow','none');
  await expect(today.locator('.up-row').first()).toHaveCSS('min-height','48px');
  await today.getByRole('button',{name:'View workout'}).click();
  const setField = page.locator('#session .work-sets .r').first();
  await expect(setField).toHaveCSS('background-color',clear);
  await expect(setField).toHaveCSS('border-top-color',clear);
  await expect(setField).toBeDisabled();
  await expect(page.locator('#session .ex-card').first()).toHaveCSS('outline-style','solid');
  await page.locator('#sessionBack').click();

  await nav.getByRole('button',{name:'Plan'}).click();
  const muscle = page.locator('.plan-muscles'), rest = page.locator('.plan-rest');
  await expect(muscle).toHaveCSS('background-color',clear);
  await expect(rest).toHaveCSS('background-color',clear);
  await expect(rest).toHaveCSS('outline-style','solid');
  await expect(rest.locator('button').first()).toHaveCSS('outline-style','none');
  const gap = await muscle.evaluate(el => el.nextElementSibling.getBoundingClientRect().top - el.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(16);
  await page.evaluate(async () => {
    const {state} = await import('./js/state.js');
    const {applyTheme} = await import('./js/ui/theme.js');
    applyTheme({...state.settings,keepOutlines:false,clearBackgrounds:false});
  });
  await expect(rest).not.toHaveCSS('background-color',clear);
  await expect(rest).toHaveCSS('outline-style','none');
});

test('tab jumps slide through the tabs in between and Settings can replay the 5.6 Plan tour', async ({page}) => {
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  const nav=page.locator('#bottomNav');
  await nav.getByRole('button',{name:'Stats'}).click();
  const slides = page.locator('.tab-slide-stage .tab-slide-tile');
  await expect(slides).toHaveCount(2);
  await expect(slides.nth(1).locator('[data-slide-page=page-plan]')).toBeAttached();
  await expect(page.locator('#page-stats')).toHaveClass(/active/);
  await expect(page.locator('.tab-slide-stage')).toHaveCount(0);
  await page.getByRole('tab',{name:'Analytics'}).click();
  const search=page.getByRole('searchbox',{name:'Search your exercises'});
  await search.fill('no matching lift here');
  await search.fill('bench');
  await expect(page.locator('#strengthExerciseResults')).toContainText('Bench Press');
  await expect(page.locator('#strengthExerciseResults')).not.toContainText('Plank');
  await page.locator('.page.active').getByRole('button',{name:'Settings'}).click();
  const settings = page.locator('#page-settings');
  const training = settings.getByRole('button',{name:/^Training & rankings/});
  await training.click();
  await expect(settings.getByRole('switch',{name:'Rest timers'})).toBeVisible();
  await settings.getByRole('button',{name:'Back',exact:true}).click();
  await expect(training).toBeFocused();
  await settings.getByRole('button',{name:/^Sync & backups/}).click();
  await expect(settings.getByRole('button',{name:'Restore',exact:true})).toBeVisible();
  await settings.getByRole('button',{name:'Back',exact:true}).click();
  await settings.getByRole('button',{name:/^App & updates/}).click();
  await settings.getByRole('button',{name:'What’s new in 5.6.0'}).click();
  const tour=page.getByRole('dialog',{name:/What’s new in 5.6/});
  await expect(tour).toBeVisible();
  await tour.getByRole('button',{name:'Show me'}).click();
  await expect(page.getByRole('dialog',{name:'Build your workouts'})).toBeVisible();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Choose your schedule'})).toContainText('Rotation');
  await expect(page.getByRole('tab',{name:'Schedule'})).toHaveAttribute('aria-selected','true');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Change a day'})).toContainText('In Rotation, use Edit order.');
  await page.getByRole('button',{name:'Skip tour'}).click();
  await expect(page.locator('#page-today')).toHaveClass(/active/);
  await page.locator('.page.active .dev-fab').click();
  await page.getByRole('tab',{name:'Screens'}).click();
  await page.getByRole('button',{name:'Update announcement',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Gym Tracker v5.6.0'})).toContainText('repeating, dated or rotating schedule');
});

test('demo Progress can invite, accept, tag, react and save a comment draft', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('#bottomNav').getByRole('button',{name:'Stats'}).click();
  await page.getByRole('tab',{name:'Progress'}).click();
  await expect(page.getByText('Demo pictures stay on this device')).toBeVisible();
  const myPhoto=page.locator('.progress-post').filter({hasText:'First check-in'});
  const friendPhoto=page.locator('.progress-post').filter({hasText:'Training together this week'});
  await myPhoto.getByRole('button',{name:'Invite collaborator'}).click();
  await page.getByRole('dialog',{name:'Invite a collaborator'}).getByRole('button',{name:'@alex_demo'}).click();
  await expect(myPhoto.getByText('Invitation pending')).toBeVisible();
  await friendPhoto.getByRole('button',{name:'Accept',exact:true}).click();
  await expect(friendPhoto.getByRole('button',{name:'With @you'})).toBeVisible();
  await friendPhoto.getByRole('button',{name:'With @you'}).click();
  await expect(page.getByRole('dialog',{name:'Your demo profile'})).toBeVisible();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await friendPhoto.getByRole('button',{name:/💪: 1 reactions/}).click();
  await expect(friendPhoto.getByRole('button',{name:/💪: 2 reactions/})).toHaveAttribute('aria-pressed','true');
  const comments=friendPhoto.getByRole('button',{name:'Comments'});
  await comments.click();
  const dialog=page.getByRole('dialog',{name:'Comments'});
  await dialog.getByRole('textbox',{name:'Write a comment'}).fill('Draft from the preview');
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await comments.click();
  await expect(dialog.getByRole('textbox',{name:'Write a comment'})).toHaveValue('Draft from the preview');
  await dialog.getByRole('button',{name:'Post',exact:true}).click();
  await expect(dialog.getByText('Draft from the preview')).toBeVisible();
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await friendPhoto.getByRole('button',{name:/View progress picture/}).click();
  await expect(page.getByRole('button',{name:'Remove my tag'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Delete picture',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  const jpeg=await myPhoto.locator('img[alt="Progress picture"]').getAttribute('src');
  await page.getByRole('button',{name:'Add picture'}).click();
  const editor=page.getByRole('dialog',{name:'Progress picture',exact:true});
  await editor.locator('[data-progress-file]').setInputFiles({
    name:'demo.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg.split(',')[1],'base64'),
  });
  await editor.getByRole('textbox',{name:'Caption'}).fill('My demo upload');
  await expect(editor.getByRole('img',{name:'Picture to post'})).toBeVisible();
  await editor.getByRole('button',{name:'Post picture'}).click();
  const uploaded=page.locator('.progress-post').filter({hasText:'My demo upload'});
  await uploaded.getByRole('button',{name:/View progress picture/}).click();
  await page.getByRole('button',{name:'Delete picture',exact:true}).click();
  await page.getByRole('dialog',{name:'Delete picture?'}).getByRole('button',{name:'Delete',exact:true}).click();
  await expect(uploaded).toHaveCount(0);
});

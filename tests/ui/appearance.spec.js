import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';

const clear = 'rgba(0, 0, 0, 0)';

test.beforeEach(async ({page, baseURL}) => {
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.goto(new URL('index.html', baseURL).href);
  await expect(page.getByRole('heading', {name:'Gym Tracker'})).toBeVisible();
});

async function selectWhiteGlass(page) {
  await page.getByRole('button', {name:'White', exact:true}).click();
  await page.locator('[data-entry-glass]').check();
  await expect(page.locator('html')).toHaveAttribute('data-glass-surfaces','');
}

for (const [theme, width] of [['Gray', 390], ['Purple', 320], ['White Glass', 390]]) {
  test(`${theme} keeps button, tab and row appearances distinct at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:760});
    if (theme === 'White Glass') await selectWhiteGlass(page);
    else await page.getByRole('button', {name:theme, exact:true}).click();
    const signIn = page.getByRole('button', {name:'Sign in', exact:true});
    await expect(signIn).toBeVisible();
    await expect(signIn).not.toHaveCSS('background-color', clear);
    await expect(page.getByRole('tab', {name:'Create account'})).toHaveCSS('background-color', clear);
    await expect(page.getByRole('button', {name:'Forgot password?'})).toHaveCSS('background-color', clear);
    await page.getByRole('button', {name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    const nav = page.locator('#bottomNav');
    await expect(nav).toBeVisible();
    await expect(nav).toHaveCSS('border-radius','999px');
    expect(await page.locator('#app').evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
    await expect(nav).toHaveCSS('backdrop-filter', /blur/);
    expect(await nav.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return bounds.left > 0 && bounds.right < innerWidth && bounds.bottom < innerHeight;
    })).toBe(true);
    await expect(nav.locator('.nav-btn.active')).toHaveCSS('border-radius','999px');
    await nav.getByRole('button', {name:'Meals'}).click();
    const meal = page.locator('.meal-row').first();
    const checkMeals = async () => {
      await expect(page.getByRole('tab', {name:'Daily Goals'})).toHaveCSS('background-color', clear);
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
    await expect(page.locator('#strengthExerciseResults')).toHaveCount(0);
    await expect(page.locator('[data-stats-panel=analytics] .tiles .tile').first()).toHaveCSS('outline-style','none');
    await page.locator('[data-find-lift]').click();
    await page.locator('#strengthSearch').fill('bench');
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
  await setClearPanels(page,false);
  await page.locator('.page.active .top [data-open-settings]').click();
  await page.locator('#page-settings [data-preview-tools]').click();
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

test('saved workout tiles and the upcoming list stay visible in clear White Glass', async ({page}) => {
  await selectWhiteGlass(page);
  await page.getByRole('button', {name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-no-backgrounds','');
  await page.locator('.page.active .top [data-open-settings]').click();
  await page.locator('#page-settings [data-preview-tools]').click();
  await page.getByRole('tab', {name:'Scenarios'}).click();
  await page.getByRole('button', {name:'Finish workout', exact:true}).click();
  const tile = page.locator('.post-stats li').first();
  await expect(tile).toHaveCSS('background-color', clear);
  await expect(page.locator('#page-today .hero-card.done')).toHaveCSS('background-color', clear);
  await expect(tile).toBeVisible();
  await expect(tile).not.toHaveCSS('border-radius', '0px');
  await expect(page.locator('#page-today .week-day')).toHaveCount(7);
  await expect(page.locator('#page-today [aria-current=date] .wd-dot')).toHaveCSS('border-top-width','0px');
  await expect(page.locator('#page-today [data-key="week"]')).toHaveCSS('outline-style','solid');
  await expect(page.locator('#page-today .week-day.today')).toHaveCSS('outline-style','none');
  await expect(page.locator('#page-today .up-weeks')).toHaveCSS('outline-style','solid');
  await expect(page.locator('#page-today .up-row').first()).toHaveCSS('outline-style','none');
  const fuel = page.locator('#page-today .fuel-item').first();
  await expect(fuel).toHaveCSS('background-color', clear);
  await expect(fuel).toHaveCSS('outline-style', 'solid');
  for (const id of ['Overview','Water']) {
    const meter = page.locator('#todayFuel' + id);
    await expect(meter.locator('.fuel-dial')).toBeVisible();
    await expect(meter.locator('.fuel-ring .icon')).toBeVisible();
    await expect(meter.locator('.fuel-value b')).toBeVisible();
  }
});

test('Today rings show partial calories, unclipped totals and capped progress at 320px', async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async () => {
    const {write} = await import('./js/core/store.js');
    const {ymd} = await import('./js/core/dates.js');
    const {diaryOwnerKey,waterKey} = await import('./js/ui/daily-goals.js');
    const date = ymd();
    write(diaryOwnerKey(),[{id:'known',date,kcal:380},{id:'missing',date}]);
    write(diaryOwnerKey()+':goals',{kcal:1900});
    write(waterKey(),[{id:'drink',date,ml:3250}]);
    write(waterKey()+':goal',3000);
    (await import('./js/ui/today.js')).renderToday();
  });
  const calories = page.locator('#todayFuelOverview'), water = page.locator('#todayFuelWater');
  await expect(calories.locator('b')).toHaveText('≥ 380');
  await expect(calories.locator('.fuel-arc')).toHaveAttribute('stroke-dasharray','20 101');
  await expect(water.locator('b')).toHaveText('3,250');
  await expect(water.locator('.fuel-arc')).toHaveAttribute('stroke-dasharray','100 101');
  for (const tile of [calories,water]) {
    expect(await tile.evaluate(el => el.clientHeight >= 44 && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await calories.click();
  await expect(page.locator('#diet-panel .energy-overview')).toBeVisible();
});

test('Glass look defaults to a visible button glow and keeps a saved 0% glow', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').evaluate(button => button.click());
  await expect(page.locator('#page-today')).toBeVisible();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-glass-surfaces','');
  await expect(root).toHaveCSS('--glow-opacity','32%');
  await page.locator('#page-today [data-open-settings]').click();
  await page.getByRole('button',{name:/^Customize/}).click();
  await page.getByRole('checkbox',{name:'Glass look'}).uncheck();
  await expect(root).toHaveCSS('--glow-opacity','0%');
  await expect(root).not.toHaveAttribute('data-keep-outlines','');
  await page.getByRole('checkbox',{name:'Glass look'}).check();
  await expect(root).toHaveAttribute('data-glass-surfaces','');
  await expect(root).toHaveAttribute('data-keep-outlines','');
  await expect(root).toHaveCSS('--glow-opacity','32%');
  await page.getByRole('tab',{name:'Background'}).click();
  const glow = page.getByRole('slider',{name:'Button glow'});
  await expect(glow).toHaveValue('32');
  for (let percent = 32; percent > 0; percent--) await glow.press('ArrowLeft');
  await expect(root).toHaveCSS('--glow-opacity','0%');
  await glow.press('Tab');
  await page.reload();
  await expect(root).toHaveAttribute('data-glass-surfaces','');
  await expect(root).toHaveAttribute('data-keep-outlines','');
  await expect(root).toHaveCSS('--glow-opacity','0%');
});

test('body maps have accessible view names without visible captions', async ({page})=>{
  await page.setViewportSize({width:320,height:680});
  await selectWhiteGlass(page);
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('.nav-btn[data-page=stats]').click();
  const map = page.locator('#page-stats .bodygraph-panel');
  await expect(map).toBeVisible();
  await expect(map).toHaveCSS('outline-style','none');
  await expect(map).toHaveCSS('border-style','none');
  await expect(map.locator('.bodygraph-legend')).toHaveCount(0);
  await expect(map.locator('figcaption')).toHaveCount(0);
  await expect(map.getByRole('group',{name:'Front muscle ranks'})).toBeVisible();
  await expect(map.getByRole('group',{name:'Back muscle ranks'})).toBeVisible();
});

test('timed exercises fit on a narrow phone and specific sets can be removed and undone', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await selectWhiteGlass(page);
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
  await plank.locator('[data-exercise-options]').click();
  await page.getByRole('button',{name:'Remove a set'}).click();
  const remove = page.getByRole('dialog',{name:'Remove a set'});
  await remove.getByRole('option',{name:/^Set 1/}).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.r')).toHaveValue('48');
  await expect(plank).not.toHaveAttribute('data-removable-set');
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(rows.first().locator('.r')).toHaveValue('34');
  await expect(rows.nth(1).locator('.r')).toHaveValue('48');
  const sides = page.locator('.ex-card').nth(1);
  await sides.locator('[data-exercise-options]').click();
  await page.getByRole('button',{name:'Remove a set'}).click();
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

test('food entry uses transparent inputs, defaults scanned amounts and scales manual drinks', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await selectWhiteGlass(page);
  await expect(page.getByLabel('Email',{exact:true})).toHaveCSS('background-color',clear);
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
  await expect(scan.getByLabel('Barcode number')).toHaveCSS('background-color',clear);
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
  await expect(manual.locator('[name=kcal]')).toHaveCSS('background-color',clear);
  await manual.locator('[name=kcal]').fill('40');
  await expect(manual.getByText('132 kcal for this amount')).toBeVisible();
  await manual.getByRole('button',{name:'Log food'}).click();
  await page.getByRole('button',{name:/Manual drink.*330 ml/}).click();
  const edited=page.getByRole('dialog',{name:'Edit food'});
  await expect(edited.getByLabel('Nutrition values')).toHaveValue('ml');
  await expect(edited.getByLabel('Amount (ml)')).toHaveValue('330');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
});

async function setClearPanels(page,enabled) {
  await page.evaluate(async enabled => {
    const {state} = await import('./js/state.js');
    state.settings.clearBackgrounds = enabled;
    (await import('./js/ui/theme.js')).applyTheme();
  },enabled);
  expect(await page.locator('html').evaluate(root => root.hasAttribute('data-no-backgrounds'))).toBe(enabled);
}

test('workout backgrounds and outlines respect their settings and leave room between rows', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button',{name:'Teal',exact:true}).click();
  await page.locator('[data-entry-glass]').check();
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  const today = page.locator('#page-today');
  const nav = page.locator('#bottomNav');
  await expect(today).toBeVisible();
  await setClearPanels(page,false);
  await expect(today.locator('.fuel-item').first()).not.toHaveCSS('background-color',clear);
  await setClearPanels(page,true);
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

test('tab jumps go straight to the destination and Settings can replay the 5.6 Plan tour', async ({page}) => {
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  const nav=page.locator('#bottomNav');
  await nav.getByRole('button',{name:'Stats'}).click();
  await expect(page.locator('.tab-slide-stage [data-slide-page=page-plan]')).toHaveCount(0);
  await expect(page.locator('#page-stats')).toHaveClass(/active/);
  await expect(page.locator('.tab-slide-stage')).toHaveCount(0);
  await page.getByRole('tab',{name:'Analytics'}).click();
  await page.locator('[data-find-lift]').click();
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
  await page.locator('.page.active .top [data-open-settings]').click();
  await page.locator('[data-search-settings]').fill('test');
  await page.locator('[data-search-results]').getByRole('button',{name:'Preview tools'}).click();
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
  const mine=page.getByRole('button',{name:'My pictures',exact:true});
  await mine.click();
  await expect(friendPhoto).toHaveCount(0);
  await page.getByRole('button',{name:'Progress picture options'}).click();
  await page.getByRole('dialog',{name:'Progress picture options'}).getByRole('button',{name:'Refresh'}).click();
  await expect(mine).toHaveAttribute('aria-pressed','true');
  await expect(myPhoto).toBeVisible();
  await page.getByRole('button',{name:'All pictures'}).click();
  await expect(friendPhoto).toBeVisible();
  await myPhoto.getByRole('button',{name:'Invite collaborator'}).click();
  await page.getByRole('dialog',{name:'Invite a collaborator'}).getByRole('button',{name:'@alex_demo'}).click();
  await expect(myPhoto.getByText('Invitation pending')).toBeVisible();
  await friendPhoto.getByRole('button',{name:'Accept',exact:true}).click();
  await expect(friendPhoto.getByRole('button',{name:'With @you'})).toBeVisible();
  await friendPhoto.getByRole('button',{name:'With @you'}).click();
  const profile = page.getByRole('dialog',{name:'Your demo profile'});
  await expect(profile.getByRole('tab',{name:'Meals'})).toBeVisible();
  await expect(profile.getByText('Workout calendar')).toBeVisible();
  await profile.locator('[data-sheet-close]').click();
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

async function schedulePage(page) {
  await page.setViewportSize({width:320,height:610});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings} = await import('./js/state.js');
    state.settings.weekPlan = null;
    state.settings.rotation = null;
    state.schedule = {0:'Upper',1:'Lower',2:null,3:null,4:null,5:null,6:null};
    state.workouts.Upper = [{name:'Barbell Bench Press',sets:3,target:'10',rest:60}];
    state.workouts.Lower = [{name:'Leg Press',sets:3,target:'10',rest:60}];
    saveSettings();
    savePlan();
  });
  await page.locator('#bottomNav').getByRole('button',{name:/^Plan/}).click();
  await page.getByRole('tab',{name:'Schedule'}).click();
}

test('Schedule keeps the weekly template through rotation and dated plans',async ({page})=>{
  await schedulePage(page);
  const mode = async name => {
    await page.locator('[data-schedule-type]').click();
    await page.getByRole('option',{name:new RegExp('^'+name)}).click();
  };
  await mode('Rotation');
  await page.locator('[data-rot-remove="0"]').click();
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.locator('[data-edit-rotation]')).toBeVisible();
  await mode('Repeat weekly');
  await expect(page.locator('[data-day="0"]')).toContainText('Upper',{timeout:1500});
  await expect(page.locator('[data-day="1"]')).toContainText('Lower');
  await mode('Plan by week');
  await expect(page.locator('[data-day="0"]')).toContainText('Nothing planned');
  await mode('Repeat weekly');
  await expect(page.locator('[data-day="0"]')).toContainText('Upper');
});

test('Freestyle stays active across reload and preserves weekly workouts', async ({page}) => {
  await schedulePage(page);
  await page.getByRole('button',{name:'Schedule type: Repeat weekly'}).click();
  await page.getByRole('option',{name:/^Freestyle/}).click();
  await expect(page.getByRole('button',{name:'Schedule type: Freestyle'})).toBeVisible();
  await expect(page.locator('[data-day]')).toHaveCount(0);
  await page.getByRole('button',{name:'Go to Today'}).click();
  await expect(page.locator('#page-today .hero-card')).toContainText('Freestyle');
  await expect(page.getByRole('button',{name:'Start empty workout',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Choose workout',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Choose workout'}).getByRole('button',{name:/^Upper/})).toBeVisible();
  await page.reload();
  await expect(page.locator('#page-today .hero-card')).toContainText('Freestyle');
  await page.locator('#bottomNav').getByRole('button',{name:/^Plan/}).click();
  await page.getByRole('tab',{name:'Schedule'}).click();
  await page.getByRole('button',{name:'Schedule type: Freestyle'}).click();
  await page.getByRole('option',{name:/^Repeat weekly/}).click();
  await expect(page.locator('[data-day="0"]')).toContainText('Upper');
  await expect(page.locator('[data-day="1"]')).toContainText('Lower');
});

test('swiping a main screen moves between main tabs without selecting an inner tab', async ({page}) => {
  await schedulePage(page);
  await page.evaluate(() => {
    const target = document.querySelector('#page-plan [data-schedule-type] strong');
    const touch = clientX => new Touch({identifier:1,target,clientX,clientY:240});
    const dispatch = (name, clientX) => target.dispatchEvent(new TouchEvent(name,{
      bubbles:true, cancelable:true, touches:name === 'touchend' ? [] : [touch(clientX)], changedTouches:[touch(clientX)],
    }));
    dispatch('touchstart',275);
    dispatch('touchmove',190);
    dispatch('touchmove',65);
    dispatch('touchend',65);
  });
  await expect(page.locator('#bottomNav [data-page="stats"]')).toHaveAttribute('aria-current','page');
  await page.locator('#bottomNav [data-page="plan"]').click();
  await expect(page.getByRole('tab',{name:'Schedule'})).toHaveAttribute('aria-selected','true');
});

test('Schedule edits several weekdays together and restores an exception without changing other weeks',async ({page})=>{
  await schedulePage(page);
  const monday = page.locator('[data-day="0"]');
  const wednesday = page.locator('[data-day="2"]');
  const next = page.getByRole('button',{name:'Next week',exact:true});
  const save = page.getByRole('button',{name:'Save schedule'});
  const pick = async (label,choice) => {
    await page.getByRole('button',{name:new RegExp('^'+label+':')}).click();
    await page.getByRole('option',{name:choice,exact:true}).click();
  };
  await next.click();
  await monday.click();
  await expect(page.getByRole('switch',{name:'Repeat every Monday'})).toHaveCount(0);
  await pick('Workout',/^Rest day/);
  await save.click();
  await expect(monday).toContainText('Rest day');
  await expect(monday).toContainText('One-off');
  await page.getByRole('button',{name:'Previous week'}).click();
  await expect(monday).toContainText('Upper');
  await page.getByRole('button',{name:'Edit weekly plan'}).click();
  await pick('Monday','Lower');
  await pick('Wednesday','Upper');
  await expect(save).toBeInViewport();
  await save.click();
  await expect(monday).toContainText('Lower');
  await expect(wednesday).toContainText('Upper');
  await next.click();
  await expect(monday).toContainText('Rest day');
  await expect(wednesday).toContainText('Upper');
  await monday.click();
  await page.getByRole('button',{name:/Use weekly plan/}).click();
  await expect(monday).toContainText('Lower');
  await expect(monday).not.toContainText('One-off');
  await page.locator('#toast').getByRole('button',{name:'Undo',exact:true}).click();
  await expect(monday).toContainText('Rest day');
  expect(await page.locator('#page-plan').evaluate(el=>el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('button',{name:'This week',exact:true}).click();
  await expect(monday).toContainText('Lower');
});

test('Plan and My workouts flag incomplete setups until the attachment and grip are chosen',async ({page})=>{
  await schedulePage(page);
  const nav = page.locator('#bottomNav [data-page="plan"]');
  const tab = page.locator('#plan-tab-workouts');
  const warning = page.locator('[data-edit="Upper"] .routine-missing');
  await page.evaluate(async () => {
    const {state,savePlan} = await import('./js/state.js');
    state.workouts = {Upper:[{name:'Lat Pulldown',sets:3,target:'10',rest:60}],
      Lower:[{name:'Leg Press',grip:'feetStandard',sets:3,target:'10',rest:60}]};
    savePlan();
  });
  await expect(nav.locator('.nav-attn')).toBeVisible();
  await expect(tab.locator('.plan-warning')).toBeVisible();
  await tab.click();
  await expect(warning).toContainText('Attachment needed');
  await expect(page.locator('[data-edit="Lower"] .routine-missing')).toHaveCount(0);
  // An older plan may have saved the lat bar without a grip.
  await page.evaluate(async () => {
    const {state,savePlan} = await import('./js/state.js');
    state.workouts.Upper[0].attachment = 'latbar';
    savePlan();
  });
  await expect(nav).toHaveAttribute('data-attention','1');
  await expect(tab.locator('.plan-warning')).toBeVisible();
  await expect(warning).toContainText('Grip needed');
  await page.locator('[data-edit="Upper"]').click();
  await page.locator('[data-open-exercise]').click();
  await page.locator('[data-choice="grip"]').click();
  await page.getByRole('option',{name:/Overhand/}).click();
  await expect(nav.locator('.nav-attn')).toBeHidden();
  await page.locator('[data-close-exercise]').click();
  await page.locator('[data-routine-back]').click();
  await expect(tab).toBeVisible();
  await expect(tab.locator('.plan-warning')).toHaveCount(0);
  await expect(warning).toHaveCount(0);
});

test('clear Glass removes workout and equipment fills but keeps labels and selection visible',async ({page})=>{
  await page.setViewportSize({width:320,height:680});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async ()=>{
    const {state} = await import('./js/state.js');
    const {applyTheme} = await import('./js/ui/theme.js');
    state.workouts.Push = [{name:'Barbell Bench Press',sets:3,warmupSets:2,target:'10',rest:60}];
    Object.assign(state.settings,{glassSurfaces:true,clearBackgrounds:true,keepOutlines:false});
    applyTheme();
    (await import('./js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  });
  const workout = page.locator('#session');
  await expect(workout.locator('.warmup-sets')).toBeVisible();
  await expect(workout.locator('#sessionTitle')).toHaveCSS('outline-style','none');
  await expect(workout).not.toContainText('Last time');
  for (const selector of ['.session-top','.ex-card','.sets td','[data-add]','[data-exercise-options]','.ex-actions']) {
    const fills = await workout.locator(selector).evaluateAll(els=>els.map(el=>{
      const c=getComputedStyle(el);
      return [c.backgroundColor,c.backgroundImage,c.borderTopWidth];
    }));
    expect(fills.length).toBeGreaterThan(0);
    for(const [color,image,border] of fills) {
      expect(color,selector).toBe(clear);
      expect(image,selector).toBe('none');
      if(selector==='.sets td')expect(border).toBe('0px');
    }
  }
  for(const selector of ['.warmup-sets','.work-sets']) {
    const gap = await workout.locator(selector+' tbody tr').evaluateAll(rows=>rows[1].getBoundingClientRect().top-rows[0].getBoundingClientRect().bottom);
    expect(gap).toBeGreaterThanOrEqual(6);
  }
  await workout.locator('[data-exercise-guide]').click();
  const tab=page.getByRole('tab',{name:'Equipment',exact:true});
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected','true');
  await expect(tab).not.toHaveCSS('background-color',clear);
  await expect(page.locator('.exercise-guide-content .segmented')).toHaveCSS('background-color',clear);
  await expect(page.locator('.exercise-guide-equipment').first()).toHaveCSS('background-color',clear);
  await expect(page.locator('[data-guide-gear="barbell"]')).toBeVisible();
  await expect(tab.locator('svg')).toHaveCount(1);
  expect(await tab.evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
  await page.keyboard.press('Escape');
  await workout.locator('#sessionOptions').click();
  await page.getByRole('button',{name:'Edit plan',exact:true}).click();
  await expect(page.locator('#page-plan .plan-routine-top')).toContainText('Push');
  const bar = page.locator('#activeBar .active-btn');
  await expect(bar).toBeVisible();
  for (const glass of [true,false]) {
    await page.evaluate(async glass=>{
      const {state} = await import('./js/state.js');
      (await import('./js/ui/theme.js')).applyTheme({...state.settings,glassSurfaces:glass,clearBackgrounds:glass,navGlass:true});
    },glass);
    await expect(page.locator('#bottomNav')).toHaveCSS('backdrop-filter', /blur/);
    for(const element of [bar,page.locator('#bottomNav')]) {
      await expect(element).toHaveCSS('backdrop-filter',/blur/);
      await expect(element).toHaveCSS('background-image','none');
      await expect(element).toHaveCSS('box-shadow','none');
    }
    expect(await page.locator('#app').evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
    await expect(page.locator('#bottomNav [aria-current=page]')).not.toHaveCSS('background-color',clear);
  }
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await expect.poll(()=>page.evaluate(()=>{
    const list=document.querySelector('#app');
    const end=list.getBoundingClientRect().bottom-parseFloat(getComputedStyle(list).paddingBottom);
    const style=getComputedStyle(list);
    return end<=document.querySelector('#activeBar').getBoundingClientRect().top &&
      style.clipPath==='none' && style.maskImage==='none';
  })).toBe(true);
  await bar.click();
  await expect(workout).toBeVisible();
});

test('the clear Plan editor keeps thumbnails, edit targets and reorder handles apart',async ({page})=>{
  await schedulePage(page);
  await page.evaluate(async ()=>{
    const {state,savePlan,saveSettings} = await import('./js/state.js');
    const {applyTheme} = await import('./js/ui/theme.js');
    state.workouts.Upper.push({name:'Very long custom standing overhead row and shoulder stability progression',sets:2,target:'12',rest:45});
    Object.assign(state.settings,{glassSurfaces:true,clearBackgrounds:true,keepOutlines:true});
    saveSettings();
    savePlan();
    applyTheme();
  });
  await page.getByRole('tab',{name:'My workouts'}).click();
  await page.locator('[data-edit="Upper"]').click();
  const rows=page.locator('.plan-summary-row');
  await expect(rows).toHaveCount(2);
  for(const width of [320,375,430]) {
    await page.setViewportSize({width,height:720});
    // WebKit can still be sliding the editor into view after the viewport changes.
    await expect.poll(()=>rows.evaluateAll(items=>items.every(row=>{
      const [guide,edit,drag]=[...row.querySelectorAll('button')].map(button=>button.getBoundingClientRect());
      const style=getComputedStyle(row);
      const number=row.querySelector('[data-ex-position]').getBoundingClientRect();
      return number.right<=guide.left && guide.width>=44 && drag.width>=44 && guide.right<=edit.left && edit.right<=drag.left &&
        drag.right<=innerWidth && row.scrollWidth<=row.clientWidth && style.outlineStyle==='solid';
    }))).toBe(true);
  }
  await expect(rows.first()).toHaveCSS('background-color',clear);
  expect(await rows.evaluateAll(([first,second]) => second.getBoundingClientRect().top - first.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(7);
  for(const selector of ['.ex-edit-list','[data-drag]']) {
    const element = page.locator(selector).first();
    await expect(element).toHaveCSS('background-image','none');
    await expect(element).toHaveCSS('background-color',clear);
  }
  await rows.first().locator('[data-drag]').press('Alt+ArrowDown');
  await expect(rows.last()).toHaveAttribute('data-ex','Barbell Bench Press');
  await expect(rows.last().locator('[data-ex-position]')).toHaveText('2.');
  await rows.first().locator('[data-open-exercise]').click();
  await expect(page.locator('.plan-exercise-detail')).toBeVisible();
});

test('Plan uses the setup confirmation before adding a lift to the routine', async ({page}) => {
  await schedulePage(page);
  await page.getByRole('tab',{name:'My workouts'}).click();
  await page.locator('[data-edit="Upper"]').click();
  await expect(page.locator('.plan-routine-top').getByLabel('Workout badge')).toBeVisible();
  await page.locator('.plan-routine-top [data-routine-options]').click();
  await expect(page.getByRole('button',{name:'Duplicate workout'})).toBeVisible();
  await page.locator('.workout-options [data-sheet-close]').click();
  await page.locator('#exSearch').fill('Plank');
  await page.locator('[data-add="Plank"]').click();
  await page.getByRole('button',{name:'Confirm exercise'}).click();
  await expect(page.locator('.plan-summary-row[data-ex="Plank"]')).toBeVisible();
});

test.describe('Plan exercise pointer hover', () => {
  test.use({isMobile:false,hasTouch:false});
  test('the highlight covers the full row from its number through the drag control', async ({page}) => {
    await schedulePage(page);
    await page.getByRole('tab',{name:'My workouts'}).click();
    await page.locator('[data-edit="Upper"]').click();
    await page.locator('#exSearch').fill('Plank');
    const result = page.locator('.exercise-guide-result-line').filter({has:page.locator('[data-add="Plank"]')});
    for (const selector of ['.exercise-guide-button','.exercise-library-row']) {
      await result.locator(selector).hover();
      expect(await result.evaluate(el=>getComputedStyle(el,'::after').backgroundColor)).not.toBe(clear);
    }
    await page.locator('#exSearch').clear();
    const row = page.locator('.plan-summary-row').first();
    for (const selector of ['[data-ex-position]', '.exercise-guide-button', '[data-open-exercise]', '[data-drag]']) {
      await row.locator(selector).hover();
      const overlay = await row.evaluate(element => {
        const style = getComputedStyle(element,'::after');
        return {inset:style.inset, pointerEvents:style.pointerEvents, background:style.backgroundColor};
      });
      expect(overlay.inset).toBe('0px');
      expect(overlay.pointerEvents).toBe('none');
      expect(overlay.background).not.toBe(clear);
    }
  });
});

for (const reducedMotion of ['no-preference','reduce']) test('exercise panels keep the workout and wallpaper visible with motion '+reducedMotion, async ({page})=>{
  await page.setViewportSize({width:320,height:700});
  await page.emulateMedia({reducedMotion});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async ()=>{
    const {state} = await import('/js/state.js');
    Object.assign(state.settings,{glassSurfaces:true,clearBackgrounds:true,starBackground:true});
    (await import('/js/ui/theme.js')).applyTheme();
    state.workouts.Push=[{name:'Barbell Bench Press',sets:2,warmupSets:1,target:'10',rest:60}];
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  });
  const workout=page.locator('#session');
  await workout.locator('[data-exercise-guide]').click();
  const sheet = page.locator('.exercise-guide-sheet');
  await expect(sheet).toBeVisible();
  const style = await sheet.evaluate(el=>({
    before:getComputedStyle(el,'::before').content, after:getComputedStyle(el,'::after').content,
    panel:getComputedStyle(el).backgroundColor,
    scrim:getComputedStyle(document.getElementById('sheetRoot'),'::before').backgroundColor,
    backdrop:getComputedStyle(el.parentElement).backgroundColor,
    session:getComputedStyle(document.getElementById('session')).backgroundColor,
    sessionStars:getComputedStyle(document.getElementById('session'),'::before').content,
  }));
  expect(style).toMatchObject({before:'none',after:'none',backdrop:clear,session:clear,sessionStars:'none'});
  expect(style.panel).not.toBe(clear);
  expect(style.scrim).not.toBe(clear);
  await expect(workout).toBeVisible();
  await expect(workout).toHaveJSProperty('inert',true);
  const transform=()=>page.evaluate(()=>getComputedStyle(document.body,'::before').transform);
  if(reducedMotion==='reduce') expect(await transform()).toBe('none');
  else {
    const initial=await transform();
    expect(initial).not.toBe('none');
    await expect.poll(transform).not.toBe(initial);
  }
  await page.getByRole('tab',{name:'Equipment',exact:true}).click();
  await sheet.locator('[data-guide-gear]').first().click();
  const detail = page.locator('.guide-sheet.guide-detail').last();
  await expect(detail).toBeVisible();
  await expect(detail).not.toHaveCSS('background-color',clear);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveCSS('opacity','1');
  await expect(sheet.locator('..')).toHaveJSProperty('inert',true);
  await page.setViewportSize({width:320,height:480});
  await expect.poll(async ()=>{
    const box = await detail.boundingBox();
    return box && box.x>=0 && box.y>=0 && box.x+box.width<=321 && box.y+box.height<=481;
  }).toBe(true);
  if(reducedMotion==='no-preference') {
    const initial=await transform();
    await expect.poll(transform).not.toBe(initial);
  }
  await page.keyboard.press('Escape');
  await expect(sheet.locator('..')).toHaveJSProperty('inert',false);
  await expect(sheet.locator('[data-guide-gear]').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(workout).toHaveJSProperty('inert',false);
  await expect(workout).toBeVisible();
});

test('compact workout actions prefill sets without a previous column and jump to a lift', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await selectWhiteGlass(page);
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('[data-today-exercise]').first().click();
  const guide = page.locator('.exercise-guide-sheet');
  await expect(guide).toContainText('Bench Press');
  await guide.locator('[data-sheet-close]').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane="workouts"]').click();
  await page.evaluate(async () => {
    const {state} = await import('./js/state.js');
    const latest = Object.keys(state.logs).sort().at(-1);
    state.logs[latest][0].exercises[0].sets[1].r = '9';
    state.settings.loadEquipment = {[state.settings.locationId || 'other']:{unit:'kg',bar:20,plates:[5,10]}};
  });
  await page.locator('[data-routine-options="Logging sampler"]').click();
  await page.locator('[data-option=start]').click();
  const bench = page.locator('.ex-card').first();
  await bench.locator('[data-skip-warmup]').click();
  await expect(page.locator('#bottomNav')).toBeHidden();
  const rows = bench.locator('.work-sets tbody tr');
  await expect(page.locator('#session .set-previous')).toHaveCount(0);
  await expect(bench.locator('.work-sets thead th')).toHaveCount(4);
  expect(await rows.evaluateAll(sets=>sets.map(row=>[row.querySelector('.w').value,row.querySelector('.r').value])))
    .toEqual([['60','8'],['60','9'],['60','8']]);
  await bench.locator('.exercise-title-link').click();
  await expect(bench.locator('.work-sets')).toBeHidden();
  await bench.locator('.exercise-title-link').click();
  await bench.locator('[data-exercise-guide]').click();
  await expect(guide).toBeVisible();
  await guide.locator('[data-sheet-close]').click();
  await bench.locator('[data-exercise-options]').click();
  await page.locator('[data-option=remove-set]').click();
  await page.getByRole('option',{name:/Set 1/}).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator('.r')).toHaveValue('9');
  await bench.locator('[data-add]').click();
  await expect(rows).toHaveCount(3);
  await expect(rows.last().locator('td')).toHaveCount(4);
  await page.locator('#sessionOptions').click();
  await page.locator('[data-option=jump]').click();
  await page.getByRole('option',{name:/Barbell Row/}).click();
  await expect(page.locator('.ex-card.active .exercise-title-link')).toHaveText('Barbell Row');
  expect(await page.locator('#sessionList').evaluate(el=>el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('compact picker combines filters and adds an exercise from its guide', async ({page}) => {
  await page.setViewportSize({width:360,height:720});
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('[data-today-options]').click();
  await page.locator('[data-option=empty]').click();
  const picker = page.locator('.quick-exercise-sheet');
  for (const [field, name] of [['muscle','Chest'],['equipment','Dumbbell']]) {
    await picker.locator('[data-choice="'+field+'"]').click();
    await page.getByRole('option',{name,exact:true}).click();
  }
  const matches = picker.locator('.picker-result');
  await expect(matches.first()).toBeVisible();
  expect(await matches.evaluateAll(rows=>rows.every(row=>row.textContent.includes('Chest') && row.textContent.includes('Dumbbell')))).toBe(true);
  await picker.locator('[data-quick-reset]').click();
  await picker.locator('#quickExerciseSearch').fill('Plank');
  await matches.first().locator('.exercise-library-row').click();
  await expect(page.locator('.exercise-guide-sheet [data-guide-select]')).toBeInViewport();
  await page.locator('[data-guide-select]').click();
  await page.getByRole('button',{name:'Confirm exercise'}).click();
  await expect(page.locator('.ex-card .exercise-title-link')).toContainText('Plank');
});

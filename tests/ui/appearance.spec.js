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
  await page.getByRole('dialog', {name:'Choose workout'}).getByRole('option', {name:'Rest day'}).click();
  await expect(workout).toHaveAccessibleName('Workout: Rest day');
  await expect(workout).toBeFocused();
  await dialog.getByRole('button', {name:'Save schedule'}).click();
  await expect(day).toContainText('Rest day');
  await expect(day).toBeFocused();
  await day.click();
  await workout.click();
  const chooser = page.getByRole('dialog', {name:'Choose workout'});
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

import { expect, test } from '@playwright/test';

test.use({ reducedMotion:'reduce' });

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*', route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/, socket => socket.close());
  await page.clock.install({time:new Date('2026-03-18T07:00:00')});
  await page.goto('/index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.clock.pauseAt(new Date('2026-03-18T07:10:00'));
});

const visibility = (page,hidden) => page.evaluate(hidden => {
  Object.defineProperty(document,'hidden',{value:hidden, configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
},hidden);

test('a minimized workout pauses hidden paints, catches up on return and expires on Today', async ({page}) => {
  await page.evaluate(async () => {
    const {write,KEYS,emit} = await import('/js/core/store.js');
    write(KEYS.active,{day:'Logging sampler',date:'2026-03-18',key:'new:sample',startedAt:Date.now()-58000});
    emit('gym:active-changed');
  });
  const bar = page.locator('#activeBar');
  const clock = bar.locator('.clock');
  const hero = page.locator('#page-today .hero-card');
  await expect(clock).toHaveText('0:58');
  await visibility(page,true);
  await page.clock.fastForward(70000);
  await expect(clock).toHaveText('0:58');
  await visibility(page,false);
  await expect(clock).toHaveText('2:08');
  await expect(hero).toContainText('2 min');
  await page.clock.fastForward(1000);
  await expect(clock).toHaveText('2:09');

  await bar.locator('button').focus();
  await visibility(page,true);
  await page.clock.fastForward(12*3600000);
  await visibility(page,false);
  await expect(bar).toBeHidden();
  await expect(hero.locator('[data-resume]')).toHaveCount(0);
  await expect(page.locator('#page-today :focus')).toHaveCount(1);
});

test('one date change refreshes the current page once and skips the hidden Today page', async ({page}) => {
  await page.evaluate(async () => {
    const {registerPage,go} = await import('/js/core/router.js');
    window.dayUpdates = {notices:0,renders:0};
    window.addEventListener('gym:day-changed', () => window.dayUpdates.notices++);
    registerPage('stats',{render:() => window.dayUpdates.renders++});
    go('stats');
    window.dayUpdates.renders = 0;
  });
  const selected = page.locator('#page-today [data-week-day][aria-current=date]').first();
  await expect(selected).toHaveAttribute('data-week-day','2026-03-18');
  await visibility(page,true);
  await page.clock.setSystemTime(new Date('2026-03-19T07:00:00'));
  await visibility(page,false);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  expect(await page.evaluate(() => window.dayUpdates)).toEqual({notices:1,renders:1});
  await expect(selected).toHaveAttribute('data-week-day','2026-03-18');
  await page.evaluate(() => document.querySelector('#bottomNav [data-page=today]').click());
  await expect(selected).toHaveAttribute('data-week-day','2026-03-19');
});

test('Today rolls over at midnight without a focus or visibility event', async ({page}) => {
  const selected = page.locator('#page-today [data-week-day][aria-current=date]').first();
  // Approach midnight in the visible tab, then cross it without waiting a minute.
  await page.clock.fastForward((16*60 + 49)*60000 + 57000);
  await expect(selected).toHaveAttribute('data-week-day','2026-03-18');
  await page.clock.fastForward(5000);
  await expect(selected).toHaveAttribute('data-week-day','2026-03-19');
});

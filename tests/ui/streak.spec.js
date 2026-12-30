import {expect, test} from '@playwright/test';

test.use({timezoneId:'Europe/Vienna'});

test('streak history follows local midnight, rest credit and the current run', async ({page, baseURL}) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  // Just after midnight following the spring clock change, still Sunday in UTC.
  await page.clock.setFixedTime(new Date('2026-03-30T00:05:00+02:00'));
  await page.setViewportSize({width:320,height:680});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  const trigger = page.locator('#page-today [data-open-streak]');
  await expect(trigger).toBeVisible();
  await expect(trigger.locator('[data-flame]')).toHaveAttribute('data-flame','14');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const activeCore = trigger.locator('.flame-core');
  await expect(activeCore).toHaveCSS('animation-name', /^streak-/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(activeCore).toHaveCSS('animation-name','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const entry = {day:'Push',exercises:[]};
    Object.assign(state, {
      logs:{'2026-03-24':[entry],'2026-03-28':[entry,entry],'2026-04-01':[entry]},
      bypass:{'2026-03-25':true,'2026-03-28':true},
      schedule:{0:'Push',3:'Pull'},
      scheduleHistory:{
        '0000-00-00':{schedule:{2:'Push',4:'Pull'}},
        '2026-03-29':{schedule:{0:'Push',3:'Pull'}},
      },
    });
  });
  await trigger.click();
  const sheet = page.getByRole('dialog',{name:'Your streak'});
  const current = sheet.locator('.streak-summary strong');
  const flame = sheet.locator('.streak-summary [data-flame]');
  await expect(current).toHaveText('2');
  await expect(flame).toHaveAttribute('data-flame','1');
  await expect(sheet.locator('.streak-summary b')).toHaveText('3');
  await expect(sheet.locator('.streak-breakdown b')).toHaveText(['1','1','0']);
  const week = sheet.locator('.streak-history li');
  await expect(week).toHaveCount(7);
  await expect(week.nth(1)).toContainText('Bypass');
  await expect(week.nth(2)).toContainText('Planned rest');
  await expect(week.last()).toContainText('Monday, 30 Mar 2026, Pending');
  await expect(sheet.locator('time.counted')).toHaveCount(2);
  const preview = sheet.locator('.streak-milestones');
  const next = preview.locator('[data-milestone=Next]');
  await expect(preview.locator('h3 small')).toHaveText('1 of 9 unlocked');
  await expect(preview.locator('[aria-current=step] b')).toHaveText('1 day');
  await expect(preview.locator('[data-flame]')).toHaveCount(9);
  expect(await preview.locator('[data-flame]').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.flame))))
    .toEqual([1,3,7,14,30,60,90,180,365]);
  await expect(next.locator('b')).toHaveText('3 days');
  await expect(next.locator('small')).toHaveText('1 day left');
  const thirdDay = preview.locator('[data-flame="3"]');
  await expect(thirdDay).toHaveCSS('filter', /grayscale/);
  await expect(thirdDay.locator('.flame-core')).toHaveCSS('animation-name','none');
  await expect(preview.locator('[aria-current=step] .flame-core')).toHaveCSS('animation-name', /^streak-/);
  await expect(preview.locator('[data-flame="365"]')).toHaveCSS('filter', /grayscale/);
  await expect(preview.locator('[data-flame="365"] .streak-crown')).toHaveCSS('animation-name','none');
  await expect(preview.locator('[data-flame="1"]')).not.toHaveCSS('filter', /grayscale/);
  await expect(preview.locator('li').last().locator('small')).toHaveText('363 days left');

  // A missed Monday ends the run. Tuesday is rest, but cannot start another.
  await page.clock.setFixedTime(new Date('2026-03-31T00:05:00+02:00'));
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:day-changed')));
  await expect(current).toHaveText('0');
  await expect(flame).toHaveCount(0);
  await expect(preview.locator('[aria-current]')).toHaveCount(0);
  await expect(preview.locator('[data-flame="1"]')).toHaveCSS('filter', /grayscale/);
  await expect(next.locator('b')).toHaveText('1 day');
  await expect(week.last()).toContainText('Tuesday, 31 Mar 2026, Planned rest');
  await expect(sheet.locator('time.counted,[data-milestone=Reached]')).toHaveCount(0);

  await page.evaluate(async () => {
    (await import('/js/state.js')).state.bypass['2026-03-30'] = true;
    window.dispatchEvent(new CustomEvent('gym:logs-updated'));
  });
  await expect(current).toHaveText('4');
  await expect(flame).toHaveAttribute('data-flame','3');
  await expect(sheet.locator('.streak-breakdown b')).toHaveText(['1','2','1']);
  await expect(sheet.locator('[data-milestone=Reached]')).toHaveCount(2);
  await expect(next.locator('small')).toHaveText('3 days left');
  await expect(preview.locator('[aria-current=step] svg')).toHaveAttribute('data-flame','3');
  await expect(thirdDay).not.toHaveCSS('filter', /grayscale/);
  await expect(thirdDay.locator('.flame-core')).toHaveCSS('animation-name', /^streak-/);
  await page.evaluate(async () => (await import('/js/ui/theme.js')).setVisualEffects(false));
  await expect(thirdDay.locator('.flame-core')).toHaveCSS('animation-name','none');

  // The final icon is capped. Further years still have a real duration goal.
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {ymd,addDays} = await import('/js/core/dates.js');
    state.logs = Object.fromEntries(Array.from({length:365},(_,i)=>[ymd(addDays(new Date(),-i)),[{day:'Push',exercises:[]}]]));
    window.dispatchEvent(new CustomEvent('gym:logs-updated'));
  });
  await expect(current).toHaveText('365');
  await expect(preview.locator('[aria-current=step] svg')).toHaveAttribute('data-flame','365');
  await expect(flame.locator('.streak-crown')).toHaveCSS('animation-name','none');
  await page.evaluate(async () => (await import('/js/ui/theme.js')).setVisualEffects(true));
  await expect(flame.locator('.streak-crown')).toHaveCSS('animation-name','streak-crown');
  await expect(flame.locator('.streak-wing').first()).toHaveCSS('animation-name','streak-wings');
  await expect(preview.locator('[data-flame="180"] .streak-wing').first()).toHaveCSS('animation-name','none');
  expect(await current.evaluate(node=>node.parentElement.offsetHeight)).toBeLessThan(45);
  await expect(next).toHaveCount(0);
  await expect(preview.locator('h3 small')).toHaveText('All icons unlocked');
  expect(await preview.locator('svg').evaluateAll(icons=>icons.every(icon=>!getComputedStyle(icon).filter.includes('grayscale')))).toBe(true);
  await expect(preview.locator('p')).toContainText('730 days');
  await sheet.getByRole('button',{name:'Done'}).click();
  await expect(trigger).toBeFocused();
});

test('each palette has its own streak art with the same milestone boundaries', async ({page, baseURL}) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('#page-today.active').waitFor();
  const samples = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {PALETTES, withGlass, applyAppearance} = await import('/js/domain/appearance.js');
    const {streakFlame} = await import('/js/ui/streak.js');
    const {render} = await import('/js/core/dom.js');
    const preview = document.createElement('div');
    return PALETTES.map(({id, appearance}) => {
      applyAppearance(state.settings, withGlass(appearance, true));
      const stages = [0,1,3,7,14,29,30,60,89,90,179,180,364,365,900].map(days => {
        render(preview, streakFlame(days));
        if (Boolean(preview.querySelector('.streak-orbit')) !== (days >= 90 && days < 180) ||
            preview.querySelectorAll('.streak-wing').length !== (days >= 180 ? 2 : 0) ||
            Boolean(preview.querySelector('.streak-crown')) !== (days >= 365)) {
          throw new Error(`Unexpected milestone art at ${days} days in ${id}`);
        }
        return Number(preview.firstElementChild.dataset.flame || 0);
      });
      return {id, art:preview.firstElementChild.dataset.streakArt, stages, shape:preview.querySelector('.flame-edge').getAttribute('d')};
    });
  });
  expect(new Set(samples.map(sample => sample.shape)).size).toBe(samples.length);
  for (const {id, art, stages} of samples) {
    expect(art).toBe(id);
    expect(stages).toEqual([0,1,3,7,14,14,30,60,60,90,90,180,180,365,365]);
  }
});

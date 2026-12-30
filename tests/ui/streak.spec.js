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
  await expect(current).toHaveText('2');
  await expect(sheet.locator('.streak-summary b')).toHaveText('3');
  await expect(sheet.locator('.streak-breakdown b')).toHaveText(['1','1','0']);
  const week = sheet.locator('.streak-history li');
  await expect(week).toHaveCount(7);
  await expect(week.nth(1)).toContainText('Bypass');
  await expect(week.nth(2)).toContainText('Planned rest');
  await expect(week.last()).toContainText('Monday, 30 Mar 2026, Pending');
  await expect(sheet.locator('time.counted')).toHaveCount(2);
  await expect(sheet.locator('[data-milestone=Next]')).toHaveText('3 days, Next');

  // A missed Monday ends the run. Tuesday is rest, but cannot start another.
  await page.clock.setFixedTime(new Date('2026-03-31T00:05:00+02:00'));
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:day-changed')));
  await expect(current).toHaveText('0');
  await expect(week.last()).toContainText('Tuesday, 31 Mar 2026, Planned rest');
  await expect(sheet.locator('time.counted,[data-milestone=Reached]')).toHaveCount(0);

  await page.evaluate(async () => {
    (await import('/js/state.js')).state.bypass['2026-03-30'] = true;
    window.dispatchEvent(new CustomEvent('gym:logs-updated'));
  });
  await expect(current).toHaveText('4');
  await expect(sheet.locator('.streak-breakdown b')).toHaveText(['1','2','1']);
  await expect(sheet.locator('[data-milestone=Reached]')).toHaveCount(2);
  await sheet.getByRole('button',{name:'Done'}).click();
  await expect(trigger).toBeFocused();
});

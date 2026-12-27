import { test,expect } from '@playwright/test';

for (const [width,theme,glass] of [[320,'Graphite',false],[390,'Midnight',false],[430,'Ultra White',true]]) {
  test('compact Friends and workout drill-down at '+width+'px', async ({page,baseURL},testInfo)=>{
    const origin = new URL(baseURL).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
    const errors = [], remote = [];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      remote.push(url.pathname);
      return route.abort();
    });
    await page.setViewportSize({width,height:790});
    await page.goto('/');
    await page.getByRole('button',{name:theme,exact:true}).click();
    if (glass) await page.locator('[data-entry-glass]').check();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await page.locator('.nav-btn[data-page=crew]').click();
    const snap = async name=>{
      if (['friends','sets'].includes(name)) await expect(page.locator('#sheetRoot .sheet-backdrop')).toHaveCount(0);
      await page.screenshot({path:testInfo.outputPath(name+'.png'),animations:'disabled',scale:'css'});
    };
    const button = page.locator('[data-training-now]');
    await expect(button).toHaveAccessibleName('Training now, 2 friends');
    await expect(page.locator('.leaderboard-row')).toHaveCount(4);
    await snap('ranking');
    await button.focus();
    await button.press('Enter');
    const people = page.locator('[data-training-member]');
    await expect(people).toHaveCount(2);
    await snap('roster');
    await people.nth(1).click();
    const detail = page.getByRole('dialog',{name:'Legs'});
    await expect(detail).toContainText('5 / 12 sets');
    await expect(detail.locator('progress')).toHaveAttribute('value','5');
    await expect(detail.locator('li')).toHaveCount(4);
    expect(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await snap('live');
    await detail.getByRole('button',{name:'Back'}).click();
    await expect(people.nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await page.locator('[data-leaderboard-picker]').click();
    await page.locator('[data-board=sets]').click();
    await expect(page.locator('.leaderboard-row').first()).toContainText('mia');
    const mine = page.locator('.leaderboard-row[data-self=true]');
    const sets = await page.evaluate(async()=>{
      const {state} = await import('/js/state.js');
      return (await import('/js/domain/logs.js')).leaderboardStats(state.logs).sets_count;
    });
    await expect(mine).toContainText(sets+' sets');
    await snap('sets');
    await mine.click();
    await expect(page.getByRole('dialog')).toContainText('Completed sets');
    await page.keyboard.press('Escape');
    await page.locator('#crew-tab-friends').click();
    await expect(button).toBeVisible();
    await snap('friends');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    expect(remote).toEqual([]);
  });
}

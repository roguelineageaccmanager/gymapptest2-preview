import { test, expect } from '@playwright/test';

for (const [width,theme,glass,language] of [[320,'Graphite',false,'de'],[390,'Midnight',false,'en'],[430,'Ultra White',true,'en']]) {
  test('gym search, cancel and inventory at '+width+'px', async ({page,baseURL},testInfo) => {
    const origin = new URL(baseURL).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.routeWebSocket(/.*/,socket=>socket.close());
    await page.setViewportSize({width,height:740});
    await page.goto('/');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').setChecked(!!glass);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#page-today')).toBeVisible();
    await page.evaluate(async lang => {
      const {state,saveSettings}=await import('/js/state.js');
      Object.assign(state.settings,{language:lang,locationId:'fitinn-liebenau',passLocations:['injoy-nord'],
        gymPlates:[10],plateInventories:{'injoy-nord':[15]}});
      saveSettings();
    },language);
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-pref=gym]').click();
    const settings = page.locator('.preferences-sheet');
    const lookup = page.locator('.gym-picker-sheet');
    const find = settings.locator('[data-choose-gym]');
    const gyms = lookup.locator('button[data-gym-id]:not([data-gym-id=""]):visible');
    const search = lookup.getByRole('searchbox');
    const saveShot = name => page.screenshot({path:testInfo.outputPath(name+'.png'),animations:'disabled',scale:'css'});
    await find.click();
    await expect(lookup.locator('button[data-gym-id][aria-pressed=true]')).toHaveAttribute('data-gym-id','fitinn-liebenau');
    const pass = language==='de'?'Meine Mitgliedschaft':'My pass';
    await expect(lookup.locator('h3:has-text("'+pass+'") + button[data-gym-id]')).toHaveAttribute('data-gym-id','injoy-nord');
    await expect(search).toBeFocused();
    expect(await lookup.evaluate(el => [el,...el.querySelectorAll('.sheet-body,button[data-gym-id],.row-main')].every(node => node.scrollWidth <= node.clientWidth+1))).toBe(true);
    await saveShot('results');
    await search.fill('nowhere');
    await expect(gyms).toHaveCount(0);
    await expect(lookup.getByRole('status').filter({hasText:language==='de'?'Keine Studios gefunden':'No gyms found'})).toBeVisible();
    await expect(lookup.getByRole('status').filter({hasText:/^0 /})).toHaveText(language==='de'?'0 Studios':'0 gyms');
    await lookup.locator('[data-sheet-close]').click();
    await expect(lookup).toHaveCount(0);
    await expect(find).toBeFocused();
    await expect(settings.locator('[name=locationId]')).toHaveValue('fitinn-liebenau');
    await find.click();
    await search.fill('gosting WIENER strasse');
    await expect(gyms).toHaveCount(1);
    const north = lookup.locator('button[data-gym-id="injoy-nord"]');
    await search.press('ArrowDown');
    await expect(north).toBeFocused();
    await north.press('ArrowUp');
    await expect(search).toBeFocused();
    await north.click();
    await expect(settings.locator('input[name=locationId]')).toHaveValue('injoy-nord');
    await expect(find.locator('[data-address]')).toContainText('Wiener Straße 343');
    await saveShot('selection');
    await settings.locator('summary').last().click();
    await expect(settings.getByRole('checkbox',{name:'15 kg',exact:true})).toBeChecked();
    expect(await page.evaluate(async () => (await import('/js/state.js')).state.settings.locationId)).toBe('fitinn-liebenau');
    if (width === 390) {
      // Cancelling a switch must retain the unsaved plate edit and selected gym.
      const extra = settings.getByRole('checkbox',{name:'10 kg',exact:true});
      await extra.check();
      await find.click();
      await lookup.locator('button[data-gym-id=""]').click();
      await page.getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(settings.locator('[name=locationId]')).toHaveValue('injoy-nord');
      await expect(extra).toBeChecked();
      await extra.uncheck();
    }
    await settings.locator('[type=submit]').click();
    await expect(settings).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#page-today')).toBeVisible();
    expect(await page.evaluate(async () => (await import('/js/state.js')).state.settings)).toMatchObject({
      locationId:'injoy-nord',gymPlates:[15],plateInventories:{'fitinn-liebenau':[10]},passLocations:['injoy-nord']
    });
  });
}

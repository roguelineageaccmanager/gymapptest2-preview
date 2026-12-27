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
    if (glass) await page.locator('[data-entry-glass]').check();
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
    const lookup = page.locator('.gym-search');
    const find = settings.getByRole('button',{name:language==='de'?'Studio suchen':'Find a gym'});
    const search = lookup.getByRole('searchbox');
    const saveShot = name => page.screenshot({path:testInfo.outputPath(name+'.png'),animations:'disabled',scale:'css'});
    await find.click();
    await expect(lookup.locator('[aria-current=true]')).toHaveAttribute('data-gym-result','fitinn-liebenau');
    await expect(lookup.locator('[data-gym-result="injoy-nord"]')).toContainText(language==='de'?'Meine Mitgliedschaft':'My pass');
    await expect(search).toBeFocused();
    expect(await lookup.evaluate(el => [el,...el.querySelectorAll('.sheet-body,.row,.row-main')].every(node => node.scrollWidth <= node.clientWidth+1))).toBe(true);
    await saveShot('results');
    await search.fill('nowhere');
    await expect(lookup.getByRole('status')).toBeVisible();
    await lookup.locator('[data-sheet-close]').click();
    await expect(lookup).toHaveCount(0);
    await expect(settings.locator('[name=locationId]')).toHaveValue('fitinn-liebenau');
    await find.click();
    await search.fill('gosting WIENER strasse');
    await expect(lookup.locator('[data-gym-result]:visible')).toHaveCount(1);
    await lookup.locator('[data-gym-result="injoy-nord"]').click();
    await expect(settings.locator('[data-address]')).toContainText('Wiener Straße 343');
    await saveShot('selection');
    await settings.locator('summary').last().click();
    await expect(settings.getByRole('checkbox',{name:'15 kg',exact:true})).toBeChecked();
    expect(await page.evaluate(async () => (await import('/js/state.js')).state.settings.locationId)).toBe('fitinn-liebenau');
    if (width === 390) {
      // Cancelling a switch must retain the unsaved plate edit and selected gym.
      const extra = settings.getByRole('checkbox',{name:'10 kg',exact:true});
      await extra.check();
      await find.click();
      await lookup.locator('[data-gym-result=""]').click();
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

import {test, expect} from '@playwright/test';

const demo = '00000000-0000-4000-8000-000000000075';
const demoURL = './index.html?demo-account=' + demo;
const effects = '[data-visual-effects]';

test.beforeEach(async ({page,baseURL}) => {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
});

async function checkEffects(page, enabled, moving = enabled) {
  await page.locator('#loadingScreen').waitFor({state:'detached'});
  await expect.poll(() => page.evaluate(async () => ({
    enabled:document.documentElement.hasAttribute('data-full-visual-effects'),
    reduced:(await import('/js/core/dom.js')).reducedMotion(),
    moving:getComputedStyle(document.body,'::before').animationName !== 'none',
  }))).toEqual({enabled,reduced:!moving,moving});
}

async function appearance(page) {
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=appearance]').click();
  await page.locator('[data-customize-tab=background]').click();
}

test('full effects default on at sign-in and in Settings and remember Off per phone', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('./index.html');
  await checkEffects(page,true);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await appearance(page);
  await expect(page.locator(effects)).toBeChecked();
  await checkEffects(page,true);
  expect(await page.evaluate(()=>localStorage.getItem('gymTrackerPreview:gymFullVisualEffects'))).toBeNull();
  await page.locator(effects).uncheck();
  await checkEffects(page,false);
  await page.reload();
  await checkEffects(page,false);
  await page.goto('./index.html');
  await checkEffects(page,false);
  await page.goto('./index.html?preview-phone=b');
  await checkEffects(page,true);
});

test('default effects follow Reduce Motion until explicitly overridden on one preview phone', async ({page}) => {
  await page.goto('./index.html');
  await checkEffects(page,true,false);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await appearance(page);
  await expect(page.locator(effects)).toBeChecked();
  await checkEffects(page,true,false);
  await page.getByRole('button',{name:'Play animations on this device'}).click();
  await expect(page.locator(effects)).toBeFocused();
  await expect(page.locator('.motion-preference')).toBeHidden();
  await checkEffects(page,true);
  await page.goto('./index.html');
  await checkEffects(page,true);
  await page.goto('./index.html?preview-phone=b');
  await checkEffects(page,true,false);
});

test('a saved demo preference migrates once and a later explicit off wins', async ({page}) => {
  await page.addInitScript(id => {
    localStorage.setItem('gymTrackerDemoIndex:A', JSON.stringify([{id,name:'Earlier preview'}]));
    localStorage.setItem('gymTrackerDemoA:' + id + ':gymFullVisualEffects','true');
  },demo);
  await page.goto(demoURL);
  await checkEffects(page,true);
  await page.goto('./index.html');
  await checkEffects(page,true);
  await page.goto(demoURL);
  await appearance(page);
  await expect(page.locator(effects)).toBeChecked();
  await page.locator(effects).uncheck();
  await checkEffects(page,false);
  await page.reload();
  await checkEffects(page,false);
});

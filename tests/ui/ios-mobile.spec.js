import {devices, expect, test} from '@playwright/test';

const iphone = devices['iPhone 13'];
test.use({userAgent: iphone.userAgent, hasTouch: true, isMobile: true, deviceScaleFactor: 2, reducedMotion: 'reduce'});

test.beforeEach(async ({page, baseURL}) => {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

async function openDemo(page, width, height, top, bottom, side) {
  await page.setViewportSize({width, height});
  await page.goto('/');
  await expect(page.locator('html[data-ios-web]')).toHaveCount(1);
  await page.locator('#previewEntryDemo').tap();
  await page.locator('[data-create-demo="lab"]').tap();
  await page.waitForURL(url => url.searchParams.has('demo-account'));
  await expect(page.locator('#bottomNav')).toBeVisible({timeout: 30000});
  // Desktop engines have no sensor housing or home indicator.
  await page.evaluate(({top, bottom, side}) => {
    const style = document.documentElement.style;
    style.setProperty('--safe-t', top + 'px');
    style.setProperty('--safe-b', bottom + 'px');
    style.setProperty('--ios-side-inset', side + 'px');
  }, {top, bottom, side});
  // A synthetic inset can land during the launcher's last paint. Confirm
  // both ends of the viewport have picked it up before measuring the page.
  await expect.poll(async () => {
    const pageBox = await page.locator('#page-today').boundingBox();
    const dock = await page.locator('#bottomNav').boundingBox();
    return !!pageBox && !!dock && pageBox.y >= top && dock.y + dock.height <= height - bottom;
  }).toBe(true);
  const content = await page.locator('#page-today').boundingBox();
  const nav = await page.locator('#bottomNav').boundingBox();
  expect(content.y).toBeGreaterThanOrEqual(top);
  expect(content.x).toBeGreaterThanOrEqual(side);
  expect(content.x + content.width).toBeLessThanOrEqual(width - side);
  expect(nav.y + nav.height).toBeLessThanOrEqual(height - bottom);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

// Model Safari's keyboard and page pan without shrinking the layout viewport.
async function visualViewportSize(page, height, offsetTop = 0) {
  await page.evaluate(({height, offsetTop}) => {
    const viewport = window.visualViewport;
    Object.defineProperty(viewport, 'height', {configurable: true, value: height});
    Object.defineProperty(viewport, 'offsetTop', {configurable: true, value: offsetTop});
    viewport.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
  }, {height, offsetTop});
  await expect(page.locator('html')).toHaveCSS('--view-height', height + 'px');
}

async function findGym(page) {
  await page.locator('#page-today [data-open-settings]').tap();
  await page.locator('[data-pref=gym]').tap();
  await page.locator('[data-choose-gym]').tap();
  const search = page.locator('.gym-picker-sheet input[type=search]');
  await search.fill('injoy');
  expect(await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  return search;
}

for (const [width, height, top, bottom] of [[320, 568, 20, 0], [390, 844, 47, 34], [430, 932, 59, 34]]) {
  test('iOS portrait gym search clears the status bar and keyboard at ' + width + 'px', async ({page}) => {
    await openDemo(page, width, height, top, bottom, 0);
    const search = await findGym(page);
    const offset = 12;
    await visualViewportSize(page, 340, offset);
    const sheet = await page.locator('.gym-picker-sheet').boundingBox();
    expect(sheet.y).toBeGreaterThanOrEqual(top);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(340 + offset);
    const title = await page.locator('.gym-picker-sheet h2').boundingBox();
    expect(title.y + title.height).toBeLessThanOrEqual((await search.boundingBox()).y);
    await visualViewportSize(page, height);
    await expect(page.locator('body')).not.toHaveClass(/keyboard-open/);
    await expect(search).toHaveValue('injoy');
  });
}

test('iOS landscape leaves a full gym result and separate Back target above the keyboard', async ({page}) => {
  await openDemo(page, 844, 390, 0, 21, 47);
  const search = await findGym(page);
  await visualViewportSize(page, 185);
  const back = await page.locator('.gym-picker-sheet .sheet-close').boundingBox();
  expect(back.width).toBeGreaterThanOrEqual(44);
  expect(back.x + back.width).toBeLessThanOrEqual((await search.boundingBox()).x);
  const list = await page.locator('.gym-results').boundingBox();
  const first = page.locator('.gym-results [data-gym-id]').first();
  const result = await first.boundingBox();
  expect(result.y).toBeGreaterThanOrEqual(list.y);
  expect(result.y + result.height).toBeLessThanOrEqual(Math.min(185, list.y + list.height));
  await first.tap();
  await visualViewportSize(page, 390);
  await expect(page.locator('[data-choose-gym]')).toContainText(/INJOY/i);
});

async function bottomGap(page) {
  return page.locator('#bottomNav').evaluate(nav =>
    Math.round(document.documentElement.clientHeight - nav.getBoundingClientRect().bottom));
}

for (const source of ['visualViewport','innerHeight']) {
  test('iOS first paint settles a stale '+source+' without tapping a tab', async ({page}) => {
    await page.addInitScript(source => {
      if (!new URL(location.href).searchParams.has('demo-account')) return;
      const object = source === 'innerHeight' ? window : window.visualViewport;
      const property = source === 'innerHeight' ? 'innerHeight' : 'height';
      const original = Object.getOwnPropertyDescriptor(object,property);
      Object.defineProperty(object,property,{configurable:true, get:() => document.documentElement.clientHeight - 108});
      // Safari can settle its launch size silently after the first frame.
      window.addEventListener('gym:startup-ready', () => requestAnimationFrame(() => {
        if (original) Object.defineProperty(object,property,original);
        else delete object[property];
      }),{once:true});
    },source);
    await openDemo(page,390,844,47,34,0);
    await expect.poll(() => bottomGap(page)).toBe(48);
    const first = await page.locator('#bottomNav').boundingBox();
    await page.locator('.nav-btn[data-page=plan]').tap();
    await expect(page.locator('#page-plan')).toBeVisible();
    await expect.poll(() => page.locator('#bottomNav').boundingBox()).toEqual(first);
  });
}

test('iOS navigation respects persistent browser chrome, page pan and restored pages', async ({page}) => {
  await openDemo(page,390,844,47,34,0);
  await visualViewportSize(page,738,10);
  await expect.poll(() => bottomGap(page)).toBe(110);
  await page.evaluate(() => {
    Object.defineProperty(visualViewport,'height',{configurable:true,value:844});
    Object.defineProperty(visualViewport,'offsetTop',{configurable:true,value:0});
    window.dispatchEvent(new Event('pageshow'));
  });
  await expect.poll(() => bottomGap(page)).toBe(48);
});

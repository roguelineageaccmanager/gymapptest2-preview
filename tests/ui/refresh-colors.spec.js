import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Capture the synchronous boot script before the app modules repaint.
  await page.addInitScript(() => document.addEventListener('readystatechange', () => {
    if (document.readyState === 'interactive') {
      window.firstBackground = document.documentElement.style.getPropertyValue('--boot-bg');
    }
  }));
});

async function enterDemo(app) {
  await app.locator('#previewEntryDemo').click();
  await app.locator('[data-create-demo=lab]').click();
  await expect(app.locator('#page-today')).toBeVisible();
}

async function openAppearance(app) {
  await app.locator('#page-today [data-open-settings]').click();
  await app.locator('[data-settings-section=appearance]').click();
}

async function expectColors(app, background, accent) {
  expect(await app.locator('html').evaluate(root => [
    window.firstBackground, root.style.getPropertyValue('--page-bg'), root.style.getPropertyValue('--accent'),
  ])).toEqual([background, background, accent]);
}

test('an older launcher selection acquires boot colors without changing its revision', async ({page}) => {
  const key = 'gymTrackerPreview:previewEntryTheme';
  await page.goto('/');
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify('icy-blue')), key);
  await page.reload();
  await expect(page.locator('#entryThemeName')).toHaveText('Icy Blue');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).revision, key)).toBe('icy-blue');
  await page.reload();
  await expect(page.locator('#authForm')).toBeVisible();
  await expectColors(page, '#08121c', '#94dfff');
});

test('mobile launcher and demo each restore their own palette from the first paint', async ({page}) => {
  await page.goto('/');
  await page.locator('[data-entry-theme=crimson]').click();
  await page.locator('[data-entry-glass]').uncheck();
  await page.reload();
  await expect(page.locator('#authForm')).toBeVisible();
  await expectColors(page, '#130b10', '#fa6478');
  await expect(page.locator('html')).not.toHaveAttribute('data-glass-surfaces', '');
  await enterDemo(page);
  await expectColors(page, '#130b10', '#fa6478');
  await openAppearance(page);
  await page.locator('[data-theme-set=volt]').click();
  await page.locator('[data-customize-group=accent] summary').click();
  await page.locator('[data-custom-color]').fill('#a0ffff');
  await page.locator('[data-customize-tab=background]').click();
  await page.locator('[data-wallpaper-toggle=starBackground]').uncheck();
  await page.locator('[data-wallpaper-toggle=clearBackgrounds]').uncheck();
  await page.locator('[data-wallpaper-color=backgroundColor]').fill('#341122');
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  await expectColors(page, '#341122', '#a0ffff');
  await expect(page.locator('#bottomNav .nav-btn.active')).toHaveCSS('background-color', 'rgb(160, 255, 255)');
  for (const attr of ['data-glass-surfaces', 'data-no-backgrounds', 'data-star-background']) {
    await expect(page.locator('html')).not.toHaveAttribute(attr, '');
  }
  await page.goto('/');
  await expect(page.locator('#authForm')).toBeVisible();
  await expectColors(page, '#130b10', '#fa6478');
});

test('choosing an accent keeps separately customized controls and navigation on reload', async ({page}) => {
  await page.goto('/');
  await enterDemo(page);
  await openAppearance(page);
  await page.locator('[data-theme-set=crimson]').click();
  await page.locator('[data-customize-tab=colors]').click();
  await page.locator('[data-color-group="Buttons and fields"] summary').click();
  await page.locator('[data-selected-color]').fill('#f5dea3');
  await page.locator('[data-color-group="Bottom navigation"] summary').click();
  await page.locator('[data-nav-color]').fill('#b2d8fa');
  await page.locator('[data-customize-tab=theme]').click();
  await page.locator('[data-customize-group=accent] summary').click();
  await page.locator('[data-preset=mint]').click();
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  await expectColors(page, '#130b10', '#34d399');
  expect(await page.locator('html').evaluate(root => root.style.getPropertyValue('--selected-bg'))).toBe('#f5dea3');
  await expect(page.locator('#bottomNav .nav-btn.active')).toHaveCSS('background-color', 'rgb(178, 216, 250)');
});

test.describe('desktop phone preview', () => {
  test.use({ isMobile: false, hasTouch: false, userAgent: 'Desktop', viewport: {width:1090, height:940} });

  test('browser refresh preserves the displayed demo and each phone’s independent colors', async ({page}) => {
    await page.goto('/phone.html');
    const first = page.frameLocator('iframe').first();
    await first.locator('[data-entry-theme=crimson]').click();
    await enterDemo(first);
    await openAppearance(first);
    await first.locator('[data-theme-set=volt]').click();
    await page.reload();
    await expect(first.locator('#page-today')).toBeVisible();
    await expectColors(first, '#0d100c', '#c4f657');

    await page.getByRole('link', {name:'Two phones'}).click();
    const second = page.frameLocator('iframe').nth(1);
    await second.locator('[data-entry-theme=midnight]').click();
    await enterDemo(second);
    await expect(page).toHaveURL(/secondDemo=/);
    await page.reload();
    await expect(first.locator('#page-today')).toBeVisible();
    await expect(second.locator('#page-today')).toBeVisible();
    await expectColors(first, '#0d100c', '#c4f657');
    await expectColors(second, '#10101b', '#c1b6ff');
  });
});

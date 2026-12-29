import { expect, test } from '@playwright/test';

for (const [width,theme] of [[320,'Gray'], [390,'Purple'], [430,'White']]) {
  test('beta notice respects dismissal and opt-out at ' + width, async ({page,baseURL}, info) => {
    const origin = new URL(baseURL).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.setViewportSize({width,height:width === 320 ? 710 : 844});
    await page.goto('/');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').setChecked(width !== 320);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();

    const notice = page.getByRole('complementary',{name:'Beta update'});
    const today = page.locator('#page-today');
    await expect(notice).toBeVisible();
    const toggle = notice.getByRole('button',{name:'Beta update',exact:true});
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await expect(notice.locator('#beta-detail')).toBeVisible();
    await expect(notice).toContainText('please DM me');
    await expect(notice.locator('a')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    expect(await notice.evaluate(el => [el,...el.querySelectorAll('h2,button,p')].every(node =>
      node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1))).toBe(true);
    await page.screenshot({path:info.outputPath('beta.png'),scale:'css',animations:'disabled'});

    await expect(today.locator('.wd-letter')).toHaveText(['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
    await expect(today.locator('[aria-current=date]')).toHaveCount(1);
    await expect(today.locator('[data-week-day]').last()).toBeInViewport({ratio:1});
    await toggle.click();
    await expect(notice.locator('#beta-detail')).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await toggle.press('Enter');
    await expect(notice.locator('#beta-detail')).toBeVisible();

    const close = notice.getByRole('button',{name:'Dismiss beta update for now'});
    await close.press('Enter');
    await expect(today.locator('.beta-notice')).toHaveCount(0);
    await expect(today.locator('[data-week-day][aria-current=date]')).toBeFocused();
    await page.locator('.nav-btn[data-page=plan]').click();
    await page.locator('.nav-btn[data-page=today]').click();
    await expect(today).toBeVisible();
    await expect(today.locator('.beta-notice')).toHaveCount(0);

    await page.reload();
    await expect(notice).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await toggle.click();
    await notice.getByRole('button',{name:'Don’t show again'}).click();
    await expect(today.locator('.beta-notice')).toHaveCount(0);
    await page.reload();
    await expect(today.locator('[data-key=week]')).toBeVisible();
    await expect(today.locator('.beta-notice')).toHaveCount(0);
  });
}

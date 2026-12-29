import {test, expect} from '@playwright/test';

async function openRanks(page,baseURL,width,theme) {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*',route=>new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  await page.setViewportSize({width,height:760});
  await page.goto('/');
  await page.getByRole('button',{name:theme,exact:true}).click();
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('.nav-btn[data-page=stats]').click();
  await expect(page.locator('#stats-tab-rank')).toHaveAttribute('aria-selected','true');
}

const refresh = page => page.evaluate(() => {
  for (const event of ['gym:account','gym:logs-updated','gym:weights-updated']) {
    window.dispatchEvent(new CustomEvent(event));
  }
});

test('refresh preserves the selected muscle, lift and rank ladder until Back', async ({page,baseURL}) => {
  await openRanks(page,baseURL,390,'Purple');
  await page.locator('#stats-tab-analytics').click();
  await page.locator('#stats-tab-rank').click();
  await page.locator('#stats-panel [data-muscle=chest]').first().press('Enter');
  const card = page.locator('#stats-panel [data-rank-muscle=chest]');
  const lift = card.locator('[data-strength-lift="Barbell Bench Press"]');
  await expect(lift).toBeVisible();
  await refresh(page);
  expect(await card.evaluate(node=>node.open)).toBe(true);
  await lift.click();
  await refresh(page);
  await expect(page.locator('.strength-detail')).toBeVisible();
  await page.goBack();
  await expect(lift).toBeFocused();
  await card.locator('summary').click();
  await refresh(page);
  await expect(lift).toBeHidden();
  await page.locator('[data-rank-info]').click();
  await refresh(page);
  await expect(page.locator('.rank-info-sheet')).toBeVisible();
  await expect(page.locator('#stats-tab-rank')).toHaveAttribute('aria-selected','true');
  await page.goBack();
  await expect(page.locator('[data-rank-info]')).toBeFocused();
});

test('refresh preserves both unranked levels and respects a closed parent', async ({page,baseURL}) => {
  await openRanks(page,baseURL,320,'Gray');
  const fold = page.locator('#stats-panel [data-unranked-fold]');
  const nested = fold.locator('[data-rank-muscle]').first();
  await fold.locator(':scope > summary').click();
  await nested.locator('summary').click();
  await refresh(page);
  expect(await fold.evaluate(node=>node.open)).toBe(true);
  expect(await nested.evaluate(node=>node.open)).toBe(true);
  await fold.locator(':scope > summary').click();
  await refresh(page);
  await expect(nested).toBeHidden();
});

test('expanded ranks never follow a change of account', async ({page,baseURL}) => {
  await openRanks(page,baseURL,430,'White');
  const card = page.locator('#stats-panel [data-rank-muscle=chest]');
  await card.locator('summary').click();
  await expect(card).toHaveAttribute('open','');
  await page.evaluate(async () => {
    const {account} = await import('/js/cloud/sync.js');
    const {renderStats} = await import('/js/ui/stats.js');
    account.user = {id:'next-account'};
    account.ready = true;
    renderStats();
  });
  await expect(card).not.toHaveAttribute('open','');
});

import {test, expect} from '@playwright/test';

async function drawing(container, stem) {
  const img = container.locator('img[data-guide-source]').first();
  await container.scrollIntoViewIfNeeded();
  await expect(img).toHaveAttribute('src',new RegExp('/positions/reviewed/'+stem+'\\.webp$'));
  await expect(img).toHaveAttribute('data-cutout','ready');
  const canvas = container.locator('canvas.guide-cutout').first();
  await expect(canvas).toBeVisible();
  expect(await canvas.evaluate(c => {
    const {data} = c.getContext('2d').getImageData(0,0,c.width,c.height);
    return data.some((alpha,i) => i%4===3 && alpha>100);
  })).toBe(true);
}

for (const width of [320,390,430]) test('reviewed artwork follows the saved setup at '+width+'px', async ({page,baseURL}) => {
  await page.setViewportSize({width,height:760});
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  await page.goto('./index.html');
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  const today = page.locator('[data-today-exercise="2"]');
  await drawing(today,'agent3/plank-thumb');
  await today.click();
  const guide = page.locator('.exercise-guide-sheet');
  await drawing(guide.locator('[data-guide-frame]').first(),'agent3/plank-start');
  await guide.locator('[data-sheet-close]').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane="workouts"]').click();
  const routine = 'Cables and sides';
  await page.locator('[data-edit="'+routine+'"]').click();
  const lat = 'agent1/lat-pulldown--latbar--wide-';
  const button = page.locator('.plan-summary-row [data-exercise-guide="Lat Pulldown"]');
  await drawing(button,lat+'thumb');
  await button.click();
  await drawing(guide.locator('[data-guide-frame]').first(),lat+'start');
  await drawing(guide.locator('[data-guide-frame]').last(),lat+'finish');
  await guide.locator('[data-guide-attachment]').selectOption('vbar');
  await expect(guide.locator('[data-guide-pictures] img').first()).toHaveAttribute('src',/--vbar-1\.webp$/);
  await page.goBack();
  await drawing(button,lat+'thumb');
  await page.locator('#exSearch').fill('Concentration Curl');
  await drawing(page.locator('#exResults [data-exercise-guide="Concentration Curl"]').first(),'agent2/concentration-curl-thumb');
  await page.locator('[data-routine-back]').click();
  // The cables demo intentionally requires a choice. Start the ready sampler.
  await page.locator('[data-routine-options="Logging sampler"]').click();
  await page.locator('[data-option=start]').click();
  await drawing(page.locator('#session [data-exercise-guide="Plank"]'),'agent3/plank-thumb');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
});

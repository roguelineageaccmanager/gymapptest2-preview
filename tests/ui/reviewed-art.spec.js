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

for (const width of [320,390,430]) test('reviewed artwork follows the saved setup at '+width+'px', async ({page,baseURL},testInfo) => {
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
  const attachment = guide.getByRole('combobox',{name:'Attachment'});
  const grip = guide.getByRole('combobox',{name:'Grip'});
  const gripPreview = guide.locator('.guide-preview-choice:has([data-guide-grip])');
  await expect(attachment).toHaveValue('latbar');
  await expect(grip).toHaveValue('wide');
  await drawing(gripPreview,lat+'detail');
  await page.screenshot({path:testInfo.outputPath('setup.png'),scale:'css'});
  await grip.focus();
  await grip.selectOption('underhand');
  await expect(grip).toBeFocused();
  const underhand = 'agent1/lat-pulldown--latbar--underhand-';
  await drawing(gripPreview,underhand+'detail');
  await drawing(guide.locator('[data-guide-frame]').first(),underhand+'start');
  expect(await guide.locator('.guide-preview-choice').evaluateAll(fields =>
    fields.every(field => field.scrollWidth <= field.clientWidth + 1))).toBe(true);
  await attachment.selectOption('vbar');
  await expect(grip).toHaveCount(0);
  await expect(guide.locator('[data-guide-pictures] img').first()).toHaveAttribute('src',/agent3-cable\/lat-pulldown--vbar-start\.webp$/);
  await guide.getByRole('tab',{name:'Equipment'}).click();
  await expect(guide.locator('.exercise-guide-facts')).toContainText('Close-grip V-bar');
  await expect(guide.locator('.exercise-guide-facts')).not.toContainText('Underhand');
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

test('foot placement previews update the illustrations and muscles together', async ({page}) => {
  await page.goto('./index.html');
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane="workouts"]').click();
  await page.locator('[data-edit="Cables and sides"]').click();
  await page.locator('#exSearch').fill('Linear Leg Press');
  await page.locator('#exResults [data-exercise-guide="Linear Leg Press"]').first().click();
  const guide = page.locator('.exercise-guide-sheet');
  const foot = guide.getByRole('combobox',{name:'Foot placement'});
  const primary = guide.locator('.exercise-targets dd').first();
  await foot.selectOption('feetStandard');
  await expect(primary).toHaveText('Quads');
  await foot.selectOption('feetHigh');
  await expect(primary).toHaveText('Quads, Glutes');
  await drawing(guide.locator('.guide-preview-choice'),'agent1/linear-leg-press--feetHigh-detail');
  await drawing(guide.locator('[data-guide-frame]').first(),'agent1/linear-leg-press--feetHigh-start');
});

test('adding from a guide keeps the previewed attachment and grip through version selection', async ({page}) => {
  await page.goto('./index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane="workouts"]').click();
  await page.locator('[data-edit="Logging sampler"]').click();
  await page.locator('#exSearch').fill('Lat Pulldown');
  await page.locator('#exResults [data-exercise-guide="Lat Pulldown"]').first().click();
  const guide = page.locator('.exercise-guide-sheet');
  await guide.getByRole('combobox',{name:'Attachment'}).selectOption('latbar');
  await guide.getByRole('combobox',{name:'Grip'}).selectOption('underhand');
  await guide.locator('[data-guide-select]').click();
  const setup = page.locator('.exercise-setup-sheet');
  await setup.locator('[data-setup-version]').filter({hasText:'Both arms'}).click();
  await expect(setup.locator('[name=setup-attachment]:checked')).toHaveValue('latbar');
  await expect(setup.locator('[name=setup-grip]:checked')).toHaveValue('underhand');
  await drawing(setup.locator('[data-setup-picture]'),'agent1/lat-pulldown--latbar--underhand-start');
  await setup.getByRole('button',{name:'Confirm exercise'}).click();
  await expect(page.locator('[data-ex="Lat Pulldown"] [data-open-exercise]')).toContainText('Underhand');
});

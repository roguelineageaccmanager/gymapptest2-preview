import { expect, test } from '@playwright/test';

test.beforeEach(async ({page, baseURL}) => {
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.goto(new URL('index.html', baseURL).href);
  await expect(page.locator('#previewEntryDemo')).toBeVisible();
});

async function selectWhiteGlass(page) {
  await page.getByRole('button', {name:'Ultra White', exact:true}).click();
  await page.locator('[data-entry-glass]').check();
  await expect(page.locator('html')).toHaveAttribute('data-glass-surfaces','');
}

for (const [theme, width] of [['Midnight',320], ['Ultra White Glass',390], ['Graphite',430]]) {
  test(`LP calculator compares row setups in ${theme} at ${width}px`, async ({page}, testInfo) => {
    await page.setViewportSize({width, height:760});
    if (theme === 'Ultra White Glass') await selectWhiteGlass(page);
    else await page.getByRole('button', {name:theme, exact:true}).click();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await page.locator('#bottomNav').getByRole('button', {name:'Stats'}).click();
    await page.locator('[data-open-calculator]').click();
    const form = page.locator('#rankCalculator');
    const result = form.locator('#rankCalculatorResult');
    const choose = name => page.getByRole('option', {name}).first().click();
    const pick = async (name, arms) => {
      await form.locator('[data-pick-rank-exercise]').click();
      await page.locator('#rankExerciseSearch').fill(name);
      await page.locator(`[data-rank-choice="${name}"]`).click();
      await choose(arms);
    };
    const setup = async (label, option) => {
      await form.locator(`[data-label="${label}"] .choice-trigger`).click();
      await choose(option);
    };
    const calculate = async weight => {
      await form.locator('[name=weight]').fill(weight);
      await form.locator('[name=reps]').fill('8');
      await page.getByRole('button',{name:'Calculate', exact:true}).click();
    };
    await pick('Plate-Loaded Row', 'Both arms');
    await expect(form.locator('[data-rank-weight-label]')).toHaveText('Both sides (kg)');
    await expect(form.locator('[data-rank-weight-help]')).toBeHidden();
    await expect(form.locator('[name=grip]')).toHaveValue('closeNeutral');
    await expect(form.locator('[data-rank-setup]')).not.toContainText('Unspecified');
    await calculate('160');
    await expect(result).toContainText('Diamond 1');
    await expect(result).toContainText('72 LP');
    await setup('Grip', 'Wide neutral');
    await expect(result).toContainText('Grandmaster');
    await expect(result).toContainText('140 LP');
    await expect(result).toContainText('202.7 kg');
    await expect(form.locator('[data-pick-rank-exercise]')).toBeInViewport({ratio:1});
    await expect(result.locator('summary')).toBeInViewport({ratio:1});
    await expect(result.getByRole('link',{name:'Setup data'})).toHaveCount(0);
    await expect(form.getByRole('button',{name:'Cancel'})).toHaveCount(0);
    expect(await form.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('lp-row.png'),scale:'css'});
    await result.locator('summary').click();
    await expect(result.getByRole('link',{name:'Setup data'})).toHaveAttribute('href', /^https:\/\/jhk\.termedia\.pl\//);
    await pick('Plate-Loaded Row', 'One arm');
    await expect(form.locator('[data-rank-weight-label]')).toHaveText('Per side (kg)');
    await setup('Grip', 'Wide neutral');
    await calculate('80');
    await expect(result).toContainText('36.16 kg Gold 4 benchmark per side');
    await expect(result).toContainText('140 LP');
    await pick('Seated Cable Row','Both arms');
    await expect(form.locator('[name=attachment]')).toHaveValue('neutralhandle');
    await calculate('60');
    await expect(result).toContainText('78.92 kg');
    await setup('Attachment','Wide neutral handle');
    await expect(result).toContainText('65.08 kg');
    await expect(result).toContainText('480 kg');
    await form.locator('[name=reps]').fill('15');
    await page.getByRole('button',{name:'Calculate',exact:true}).click();
    await expect(result).toContainText('Endurance');
    await expect(result).toContainText('900 kg');
    await calculate('60');
    await setup('Attachment','Straight bar');
    await expect(form.locator('[name=grip]')).toHaveValue('overhand');
    await setup('Grip','Underhand');
    await setup('Attachment','Close-grip neutral handle');
    await expect(form.locator('[name=grip]')).toHaveCount(0);
    await setup('Attachment','Straight bar');
    await expect(form.locator('[name=grip]')).toHaveValue('overhand');
    await expect(result).toContainText('480 kg');
    const menus = await form.locator('[data-rank-setup] [data-options]').evaluateAll(nodes =>
      nodes.flatMap(node => JSON.parse(node.dataset.options)));
    expect(menus.every(o=>o.value && o.label !== 'Unspecified')).toBe(true);
    await form.locator('[name=grip]').evaluate(input=>{input.value='';});
    await page.getByRole('button',{name:'Calculate',exact:true}).click();
    await expect(result).toContainText('Choose the equipment and position first.');
    await expect(result.locator('.calculator-result')).toHaveCount(0);
  });
}

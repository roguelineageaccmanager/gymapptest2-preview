import {expect, test} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.emulateMedia({reducedMotion:'reduce'});
});

for (const [width,theme] of [[320,'Gray'],[390,'Purple'],[430,'White']]) {
  test('Bench Press targets in the editor and guide at '+width+'px', async ({page},testInfo) => {
    await page.setViewportSize({width,height:780});
    await page.goto('./index.html');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('[data-entry-glass]').setChecked(width===430);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await page.locator('.nav-btn[data-page=plan]').click();
    await page.locator('[data-plan-pane=workouts]').click();
    await page.locator('[data-edit="Logging sampler"]').click();
    const thumb = page.locator('[data-ex="Barbell Bench Press"] .exercise-guide-thumb');
    await expect(thumb).toHaveAttribute('src', /\/positions\/icons\/agent2\/barbell-bench-press-thumb\.webp$/);
    await page.locator('[data-ex="Barbell Bench Press"] [data-open-exercise]').click();
    const editor = page.locator('.plan-exercise-detail');
    await expect(editor.locator('.exercise-guide-thumb')).toHaveAttribute('src', /\/positions\/icons\/agent2\/barbell-bench-press-large\.webp$/);
    const guide = page.locator('.exercise-guide-sheet');
    for (const [surface,key] of [[editor,'plan'],[guide,'guide']]) {
      if (key==='guide') await editor.locator('[data-exercise-guide]').click();
      const targets = surface.getByRole('region',{name:'Muscles worked'});
      await expect(targets.locator('dt')).toHaveText(['Primary','Secondary']);
      await expect(targets.locator('dd')).toHaveText(['Chest','Shoulders, Triceps']);
      await expect(targets.locator('svg')).toHaveCount(2);
      await expect(targets.locator('.focus-main').first()).toBeVisible();
      const map = await targets.locator('.focus-map').boundingBox();
      expect(map.width).toBeGreaterThan(width*.34);
      if (key==='plan') {
        const art = await editor.locator('[data-exercise-guide]').boundingBox();
        expect(art.x+art.width).toBeLessThanOrEqual(map.x);
      }
      await expect(targets).toBeInViewport({ratio:1});
      expect(await surface.evaluate(root=>[root,...root.querySelectorAll('.exercise-targets, .exercise-targets dd')]
        .every(el=>el.scrollWidth <= el.clientWidth+1))).toBe(true);
      await expect(surface.locator('canvas.guide-cutout').first()).toBeVisible();
      await page.screenshot({path:testInfo.outputPath(key+'.png'),scale:'css'});
    }
    await guide.locator('[data-sheet-close]').click();
    await expect(editor.locator('[data-exercise-guide]')).toBeFocused();
    await page.evaluate(()=>document.documentElement.style.setProperty('--accent','#ff8040'));
    await expect(editor.locator('.exercise-targets g.focus-main').first()).toHaveCSS('fill','rgb(255, 128, 64)');
  });
}

test('editor can use the workout thumbnail when the larger frame is unavailable', async ({page})=>{
  await page.goto('./index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
  await page.locator('[data-edit="Logging sampler"]').click();
  const row = page.locator('[data-ex="Barbell Bench Press"]');
  const thumbnail = await row.locator('.exercise-guide-thumb').getAttribute('src');
  await page.route('**/*.webp', route => route.request().url() === thumbnail ? route.continue() : route.abort());
  await row.locator('[data-open-exercise]').click();
  const art = page.locator('.plan-target-summary .exercise-guide-button');
  await expect(art.locator('img')).toHaveAttribute('data-guide-fallback',thumbnail);
  await expect(art.locator('img')).toHaveAttribute('src',thumbnail);
  await expect(art.locator('canvas')).toBeVisible();
});

test('Target maps use the recorded grip and do not invent one for history', async ({page})=>{
  await page.goto('./index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  const result = await page.evaluate(async () => {
    const {exerciseTargets} = await import('/js/ui/setup-focus.js');
    const {fragment} = await import('/js/core/dom.js');
    return [{name:'Machine Low Row',grip:'close'}, {name:'Machine Low Row',grip:'wide'},
      {name:'Machine Low Row'}, {name:'My custom move'}].map(exercise=>{
      const content = fragment(exerciseTargets(exercise));
      return [content.querySelector('dd')?.textContent || '',content.querySelectorAll('svg').length];
    });
  });
  expect(result).toEqual([['Lats',2],['Mid-back, Traps',2],['Back',2],['',0]]);
});

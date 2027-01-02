import { expect, test } from '@playwright/test';

async function openExercise(page, baseURL, routine, exercise) {
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  await page.goto('./index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
  await page.locator(`[data-edit="${routine}"]`).click();
  await page.locator(`[data-ex="${exercise}"] [data-open-exercise]`).click();
  const editor = page.locator('.plan-exercise-detail');
  await expect(editor.locator('h1')).toBeFocused();
  return editor;
}

test('Choose a version follows the star wallpaper and Reduce Motion', async ({page,baseURL}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const editor = await openExercise(page,baseURL,'Logging sampler','Barbell Bench Press');
  await editor.locator('[data-choice=exercise-equipment]').click();
  const gallery = page.getByRole('dialog',{name:'Choose a version'});
  await expect(gallery).toBeVisible();
  const stars = () => gallery.evaluate(el => {
    const style = getComputedStyle(el,'::before');
    return {image:style.backgroundImage, pointer:style.pointerEvents, motion:style.animationName, position:style.transform};
  });
  const moving = await stars();
  expect(moving.image).toContain('radial-gradient');
  expect(moving.pointer).toBe('none');
  expect(moving.motion).toContain('star-fall-a');
  await expect.poll(async () => (await stars()).position).not.toBe(moving.position);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(stars).toMatchObject({image:moving.image, motion:'none', position:'none'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    (await import('/js/ui/theme.js')).applyTheme({...state.settings,starBackground:false});
  });
  await expect.poll(stars).toMatchObject({image:'none', motion:'none'});
});

test('Set targets stays in place while editing and returns to the updated workout row', async ({page,baseURL}) => {
  await page.setViewportSize({width:320,height:680});
  const editor = await openExercise(page,baseURL,'Logging sampler','Barbell Bench Press');
  const help = editor.locator('.plan-logging-hint');
  await help.locator('summary').click();
  const more = editor.locator('[data-sets="1"]');
  const top = (await more.boundingBox()).y;
  await more.click();
  await expect(editor.locator('.target-goals output')).toHaveText('4');
  await expect(help.locator('p')).toBeVisible();
  expect((await more.boundingBox()).y).toBeCloseTo(top,0);
  await help.locator('summary').click();
  await editor.locator('[data-field=target]').fill('8–10');
  await editor.locator('[data-field=target]').press('Tab');
  await expect(editor.locator('.plan-progress')).toContainText('10 reps');
  await editor.locator('[data-field=superset]').check();
  await editor.locator('[data-field=note]').fill('Seat 4');
  await editor.locator('[data-field=note]').press('Tab');
  const change = editor.locator('[data-choice=exercise-equipment]');
  await change.click();
  const gallery = page.getByRole('dialog',{name:'Choose a version'});
  await expect(gallery.locator('[aria-pressed=true]')).toBeFocused();
  await expect(gallery.locator('[aria-pressed=true] > svg')).toHaveCount(0);
  const idle = gallery.locator('[data-machine][aria-pressed=false]').first();
  for (const mode of ['data-no-backgrounds','data-clear-fill']) {
    await page.locator('html').evaluate((root,mode) => root.setAttribute(mode,''),mode);
    await expect(idle).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(gallery.locator('[aria-pressed=true]')).not.toHaveCSS('box-shadow','none');
    await page.locator('html').evaluate((root,mode) => root.removeAttribute(mode),mode);
  }
  await page.keyboard.press('Escape');
  await expect(change).toBeFocused();
  await change.click();
  await gallery.locator('[data-machine="Flat Dumbbell Bench Press"]').click();
  await expect(editor).toHaveAttribute('data-ex','Flat Dumbbell Bench Press');
  await expect(change).toBeFocused();
  await expect(editor.locator('.equipment-line h2')).toContainText('Dumbbell');
  await expect(editor.locator('input[data-field=note]')).toHaveValue('Seat 4');
  await expect(editor.locator('[data-field=warmup], [data-warmup-count]')).toHaveCount(0);
  const saved = await page.evaluate(async () => {
    const {read,KEYS} = await import('/js/core/store.js');
    return read(KEYS.workouts,{})['Logging sampler'][0];
  });
  expect(saved).toMatchObject({name:'Flat Dumbbell Bench Press',warmupSets:2});
  await expect(editor.locator('[data-field=superset]')).toBeChecked();
  await page.goBack();
  const row = page.locator('.plan-summary-row[data-ex="Flat Dumbbell Bench Press"]');
  await expect(row.locator('[data-open-exercise]')).toBeFocused();
  await expect(row).toContainText('4 sets');
  await expect(row).toContainText('8–10 reps');
});

test('equipment and grip show the saved setup in the editor and version gallery', async ({page,baseURL}) => {
  const editor = await openExercise(page,baseURL,'Cables and sides','Lat Pulldown');
  await expect(editor.locator('.target-options')).not.toContainText('Warm-up');
  for (const width of [320,390,430]) {
    await page.setViewportSize({width,height:700});
    const layout = await editor.evaluate(el => {
      const touch = [...el.querySelectorAll('button, summary, label.toggle')];
      const rects = touch.map(control => control.getBoundingClientRect());
      const fields = [...el.querySelectorAll('.input, .stepper, .equipment-line, .target-heading')];
      const targets = [...el.querySelectorAll('.ex-edit-fields .stepper, .ex-edit-fields .input')];
      const [sets,reps,measure,rest] = targets.map(control => control.getBoundingClientRect());
      const values = targets.map(control => getComputedStyle(control.querySelector('output, span') || control));
      return {
        aligned: sets.top === reps.top && measure.top === rest.top && sets.left === measure.left && reps.left === rest.left,
        equalSize: targets.every(control => {
          const box = control.getBoundingClientRect();
          return Math.abs(box.width - sets.width) < 1 && box.height === sets.height;
        }),
        equalType: values.every(style => style.fontSize === values[0].fontSize && style.fontWeight === values[0].fontWeight),
        heading: parseFloat(getComputedStyle(el.querySelector('.target-heading h2')).fontSize) > parseFloat(values[0].fontSize),
        readable: fields.every(field => field.scrollWidth <= field.clientWidth + 1),
        reachable: rects.every(r => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth),
        fits: document.documentElement.scrollWidth <= innerWidth,
      };
    });
    expect(layout).toEqual({aligned:true,equalSize:true,equalType:true,heading:true,readable:true,reachable:true,fits:true});
  }
  await editor.locator('[data-choice=exercise-equipment]').click();
  const selected = page.locator('.version-gallery [data-machine][aria-pressed=true]');
  await expect(selected.locator('img')).toHaveAttribute('src',/lat-pulldown--latbar--wide-start\.webp$/);
  await page.goBack();
  const grip = editor.locator('[data-choice=grip]');
  const attachment = editor.locator('[data-choice=attachment]');
  const detail = page.locator('[data-choice-detail] .setup-preview img');
  await expect(attachment.locator('img')).toHaveAttribute('src',/attachments\/latbar-t\.webp$/);
  await expect(grip.locator('img')).toHaveAttribute('src',/lat-pulldown--latbar--wide-detail\.webp$/);
  await grip.click();
  const underhand = page.getByRole('option',{name:'Underhand',exact:true});
  await underhand.hover();
  await expect(page.locator('[data-choice-detail] strong')).toHaveText('Underhand');
  await expect(detail).toHaveAttribute('src',/lat-pulldown--latbar--underhand-detail\.webp$/);
  await expect(grip.locator('img')).toHaveAttribute('src',/lat-pulldown--latbar--wide-detail\.webp$/);
  await underhand.click();
  await expect(grip).toBeFocused();
  await expect(grip.locator('img')).toHaveAttribute('src',/lat-pulldown--latbar--underhand-detail\.webp$/);
  await expect(editor.locator('.exercise-guide-button img')).toHaveAttribute('src',/lat-pulldown--latbar--underhand-start\.webp$/);
  await editor.locator('[data-close-exercise]').click();
  await expect(page.locator('[data-ex="Lat Pulldown"] [data-open-exercise]')).toContainText('Underhand');
  await page.locator('[data-ex="Lat Pulldown"] [data-open-exercise]').click();
  await attachment.click();
  const vBar = page.getByRole('option',{name:'Close-grip V-bar',exact:true});
  await vBar.hover();
  await expect(detail).toHaveAttribute('src',/attachments\/vbar\.webp$/);
  await vBar.click();
  await expect(attachment.locator('img')).toHaveAttribute('src',/attachments\/vbar-t\.webp$/);
  await expect(grip).toHaveCount(0);
  await expect(editor.locator('.exercise-guide-button img')).toHaveAttribute('src',/agent3-cable\/lat-pulldown--vbar-start\.webp$/);
});

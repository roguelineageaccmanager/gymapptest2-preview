import {expect, test} from '@playwright/test';

async function plan(page) {
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
  await expect(page.locator('[data-demo-plan="demo-mia"]')).toBeVisible();
}

async function start(page,baseURL,width) {
  const local = new URL(baseURL).origin, remote = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === local) return route.continue();
    remote.push(url.pathname);
    return route.abort();
  });
  await page.routeWebSocket(/.*/,socket => { remote.push(socket.url()); return socket.close(); });
  await page.setViewportSize({width,height:760});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await plan(page);
  return () => {
    expect(errors).toEqual([]);
    expect(remote).toEqual([]);
  };
}

test('demo workout selection previews before export, stays private and can be cleared', async ({page,baseURL}) => {
  const check = await start(page,baseURL,320);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    Object.assign(state.workouts['Logging sampler'][0], {note:'Personal note',plannedWeight:12345});
    window.exported = [];
    Object.defineProperties(navigator, {
      clipboard:{value:{writeText:async text => window.exported.push(text)}},
      canShare:{value:()=>true},
      share:{value:async ({text}) => window.exported.push(text)},
    });
  });
  await page.locator('[data-routine-options="Logging sampler"]').click();
  await page.locator('[data-option=share]').click();
  const picker = page.locator('.demo-share-picker');
  await expect(picker.locator('input:checked')).toHaveValue('Logging sampler');
  await picker.getByText('Bodyweight',{exact:true}).click();
  await picker.getByRole('button',{name:'Preview (2)'}).click();
  const preview = page.locator('.demo-plan-sheet');
  await expect(preview.locator('[data-routine-preview]')).toHaveCount(2);
  await expect(preview.locator('[data-copy-split]')).toHaveCount(0);
  await preview.locator('[data-routine-preview]').first().click();
  await expect(page.locator('.shared-workout-preview')).not.toContainText('Personal note');
  await expect(page.locator('.shared-workout-preview .ex-card')).toHaveCount(7);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(()=>window.exported)).toEqual([]);
  await preview.getByRole('button',{name:'Copy text'}).click();
  await preview.getByRole('button',{name:'Share…'}).click();
  const output = await page.evaluate(()=>window.exported);
  expect(output).toHaveLength(2);
  expect(output[0]).toEqual(output[1]);
  expect(output[0]).toContain('Logging sampler\nBench Press');
  expect(output[0]).toContain('\n\nBodyweight\n');
  expect(output[0]).not.toMatch(/Personal note|12345|Holds and cardio/);
  await page.keyboard.press('Escape');
  await page.reload();
  await plan(page);
  const own = page.locator('[data-demo-plan]').filter({hasText:'Your selection'});
  await expect(own).toContainText('2 workouts');
  await page.locator('[data-demo-share]').click();
  await expect(picker.locator('input:checked')).toHaveCount(2);
  await picker.getByRole('button',{name:'Clear selection'}).click();
  await expect(own).toHaveCount(0);
  await page.locator('[data-demo-share]').click();
  await expect(picker.locator('.btn-primary')).toBeDisabled();
  check();
});

test('demo friends share real routines without overwriting existing workouts or the schedule', async ({page,baseURL}) => {
  const check = await start(page,baseURL,390);
  const schedule = () => page.evaluate(async ()=>(await import('/js/state.js')).state.schedule);
  const original = await schedule();
  await page.locator('[data-demo-plan="demo-mia"]').click();
  const panel = page.locator('.demo-plan-sheet');
  await expect(panel.locator('.sheet-head h2')).toHaveText('mia');
  await expect(panel.locator('.sheet-head [data-copy-split]')).toBeVisible();
  await expect(panel.locator('.shared-routines-heading,.sheet-sub')).toHaveCount(0);
  await expect(panel.locator('[data-routine-preview]')).toHaveCount(3);
  await panel.locator('[data-routine-preview]').first().click();
  const details = page.locator('.shared-workout-preview');
  await expect(details.locator('.ex-card')).toHaveCount(5);
  await details.getByRole('button',{name:'Copy workout'}).click();
  await expect(page.locator('[data-edit="Legs"]')).toHaveCount(1);
  await panel.locator('[data-copy-split]').click();
  await expect(page.locator('[data-copy-schedule]')).not.toBeChecked();
  await page.getByRole('button',{name:'Copy to Plan'}).click();
  await expect(page.locator('[data-edit="Legs (2)"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.reload();
  await plan(page);
  await expect(page.locator('[data-edit="Legs"]')).toHaveCount(1);
  await expect(page.locator('[data-edit="Legs (2)"]')).toHaveCount(1);
  expect(await schedule()).toEqual(original);
  check();
});

test('the saved demo selection follows renames and deletion on devices without native share', async ({page,baseURL}) => {
  const check = await start(page,baseURL,390);
  await page.evaluate(() => Object.defineProperty(navigator,'share',{value:undefined}));
  await page.locator('[data-routine-options="Bodyweight"]').click();
  await page.locator('[data-option=share]').click();
  await page.locator('.demo-share-picker .btn-primary').click();
  const preview = page.locator('.demo-plan-sheet');
  await expect(preview.locator('.sheet-actions button')).toHaveText('Copy text');
  await page.keyboard.press('Escape');
  await page.locator('[data-routine-options="Bodyweight"]').click();
  await page.locator('[data-option=rename]').click();
  await page.locator('.sheet input[name=value]').fill('Home day');
  await page.locator('.sheet [type=submit]').click();
  await page.locator('[data-demo-plan]').filter({hasText:'Your selection'}).click();
  await expect(preview.locator('[data-routine-preview]')).toContainText('Home day');
  await page.keyboard.press('Escape');
  await page.locator('[data-routine-options="Home day"]').click();
  await page.locator('[data-option=delete]').click();
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  await expect(page.locator('[data-routine-options="Home day"]')).toHaveCount(0);
  await expect(page.locator('[data-demo-plan]').filter({hasText:'Your selection'})).toHaveCount(0);
  expect(await page.evaluate(async ()=>(await import('/js/core/store.js')).read('demoSharedWorkouts',null))).toEqual([]);
  check();
});

test('a failed local save keeps the picker open and does not create a shared plan', async ({page,baseURL}) => {
  const check = await start(page,baseURL,390);
  await page.evaluate(async () => {
    const {previewStorage} = await import('/js/core/store.js');
    const original = previewStorage.setItem;
    previewStorage.setItem = (key,value) => {
      if (key === 'demoSharedWorkouts') throw new Error('test quota');
      return original(key,value);
    };
  });
  await page.locator('[data-demo-share]').click();
  const picker = page.locator('.demo-share-picker');
  await picker.locator('label').first().click();
  await picker.locator('.btn-primary').click();
  await expect(picker.locator('.form-status')).toContainText('Could not save');
  await expect(picker.locator('input:checked')).toHaveCount(1);
  await expect(page.locator('.demo-plan-sheet')).toHaveCount(0);
  check();
});

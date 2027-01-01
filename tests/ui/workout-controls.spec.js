import { test, expect } from '@playwright/test';

async function workout(page,{width=390,name='Leg Extension',target='8',unit='kg',equipment={},picker=true,previous}={}) {
  await page.setViewportSize({width,height:width === 320 ? 670 : 812});
  await page.route('**/*',route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.evaluate(async ({name,target,unit,equipment,picker,previous,width})=>{
    const {state} = await import('/js/state.js');
    const {THEME_SETS} = await import('/js/domain/appearance.js');
    const preset = ({320:'ultra-white-glass',390:'graphite',430:'volt'})[width];
    const gym = state.settings.locationId || 'other';
    Object.assign(state.settings,THEME_SETS.find(p=>p.id === preset).appearance,{
      glassSurfaces:width !== 390, clearBackgrounds:width !== 390, keepOutlines:width === 320,
      autoWarmup:false, weightPicker:picker, weightUnit:unit, suggestNextWeight:false,
      loadEquipment:{[gym]:{unit:'kg',...equipment}}, machineLoads:{},
    });
    (await import('/js/ui/theme.js')).applyTheme();
    state.workouts.Push=[{name,sets:2,target,rest:0}];
    state.logs=previous ? {'2025-11-18':[{day:'Push',exercises:[{name,sets:[{w:previous,r:'8',done:true}]}]}]} : {};
    (await import('/js/ui/session.js')).openSession('Push',undefined,{autoStart:true,fresh:true});
  },{name,target,unit,equipment,picker,previous,width});
  const rows = page.locator('.work-sets tbody tr');
  await expect(rows.first()).toBeVisible();
  return rows;
}

for (const width of [320,390,430]) test('Adjust set keeps exact drafts and applies only confirmed changes at '+width, async ({page})=>{
  const rows = await workout(page,{width,previous:'45'});
  const row = rows.first(), adjust = row.locator('[data-adjust-set]');
  // A dismissed sheet remains inert during its exit animation.
  const sheet = page.locator('.sheet-backdrop:not(.closing) .adjust-set-sheet');
  const weight = sheet.locator('[data-adjust-wheel=weight]');
  const reps = sheet.locator('[data-adjust-wheel=reps]');
  const toggle = sheet.locator('[data-adjust-exact]');
  const apply = sheet.getByRole('button',{name:'Apply'});
  await adjust.click();
  await expect(sheet.getByRole('slider')).toHaveCount(0);
  await expect(sheet.getByRole('listbox')).toHaveCount(2);
  await expect(weight.getByRole('option',{selected:true})).toHaveText('45');
  await expect(weight).toBeFocused();
  await weight.press('ArrowDown');
  await expect(weight.getByRole('option',{selected:true})).toHaveText('50');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await expect(row.locator('.w')).toHaveValue('45');
  await adjust.click();
  await toggle.click();
  const field = sheet.getByRole('textbox',{name:'Exact weight (kg)'});
  await expect(field).toHaveAttribute('inputmode','decimal');
  await field.fill('46,75');
  await field.press('Enter');
  const count = sheet.getByRole('textbox',{name:'Exact reps'});
  await expect(count).toBeFocused();
  await count.fill('9.5');
  await apply.click();
  await expect(count).toHaveAttribute('aria-invalid','true');
  await expect(row.locator('.w')).toHaveValue('45');
  await count.fill('9');
  await toggle.click();
  await expect(weight.getByRole('option',{selected:true})).toHaveText('46.75');
  await reps.press('ArrowDown');
  await expect(reps.getByRole('option',{selected:true})).toHaveText('10');
  expect(await sheet.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
  await apply.click();
  await expect(row.locator('.w')).toHaveValue('46.75');
  await expect(row.locator('.r')).toHaveValue('10');
  await expect(row.locator('.d')).not.toBeChecked();
  await rows.nth(1).locator('[data-adjust-set]').click();
  await reps.press('ArrowDown');
  await apply.click();
  await expect(rows.nth(1).locator('.w')).toHaveValue('');
  await expect(rows.nth(1).locator('.r')).toHaveValue('1');
});

test('native lb rack stays exact in kg when only reps change', async ({page})=>{
  const rows = await workout(page,{name:'Flat Dumbbell Bench Press',equipment:{unit:'lb',dumbbellRack:[25,45,65]}});
  const row=rows.first(), sheet=page.locator('.sheet-backdrop:not(.closing) .weight-picker-sheet');
  await row.locator('[data-pick-weight]').click();
  await sheet.getByRole('listbox').press('ArrowDown');
  await sheet.locator('[data-weight-exact]').click();
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(row.locator('.w')).toHaveValue('20.411657');
  await row.locator('[data-adjust-set]').click();
  await sheet.locator('[data-adjust-exact]').click();
  const reps = sheet.getByRole('textbox',{name:'Exact reps'});
  await reps.fill('12');
  await reps.press('Enter');
  await expect(row.locator('.r')).toHaveValue('12');
  await expect(row.locator('.w')).toHaveValue('20.411657');
});

test('Adjust set uses seconds for plank, leaves added weight empty and corrects invalid inline input',async ({page})=>{
  const rows = await workout(page,{name:'Plank',target:'30 s',picker:false,width:320});
  const row=rows.first(), sheet=page.locator('.adjust-set-sheet');
  await row.locator('[data-adjust-set]').click();
  await expect(sheet.getByRole('listbox',{name:'Reps'})).toHaveCount(0);
  await expect(sheet.getByRole('listbox',{name:'Added kg'}).getByRole('option',{selected:true})).toContainText('No weight entered');
  const seconds = sheet.getByRole('listbox',{name:'Seconds'});
  await seconds.press('PageDown');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(row.locator('.r')).toHaveValue('5');
  await row.locator('.r').fill('8.5');
  await row.locator('[data-adjust-set]').click();
  const input = sheet.getByRole('textbox',{name:'Exact seconds'});
  await input.fill('35');
  await input.press('Enter');
  await expect(row.locator('.r')).toHaveValue('35');
  await expect(row.locator('.w')).toHaveValue('');
  await expect(row.locator('.d')).not.toBeChecked();
});

test('Separate sides is reversible until Apply and matching logs only the untouched partner',async ({page})=>{
  const rows = await workout(page,{name:'Flat Dumbbell Bench Press',picker:false,width:320});
  const first=rows.first(), second=rows.nth(1);
  const mode=page.locator('[data-pair-hint]'), sheet=page.locator('.adjust-set-sheet');
  await first.locator('.w').fill('12.5');
  await first.locator('.r').fill('8');
  await mode.click();
  await sheet.locator('[data-split-round]').click();
  await expect(sheet.locator('[data-side-status]')).toHaveText('Left only');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await first.locator('.w').fill('15');
  await expect(second.locator('.w')).toHaveValue('15');
  await mode.click();
  await sheet.locator('[data-split-round]').click();
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(mode).toContainText('Independent');
  await first.locator('.d').check();
  await expect(second.locator('.d')).not.toBeChecked();
  const match=page.locator('[data-match-side]');
  await expect(match).toContainText('15 kg × 8');
  await match.click();
  await expect(second.locator('.d')).toBeChecked();
  await expect(mode).toContainText('Set 2 · Paired');
  await rows.nth(2).locator('.r').fill('9');
  await expect(rows.last().locator('.r')).toHaveValue('9');
});

test('a custom gym step is reused in Adjust set and manual pounds survive switching back', async ({page})=>{
  const rows = await workout(page,{unit:'lb',equipment:{unit:'lb'},width:430});
  const first = rows.first(), sheet = page.locator('.sheet-backdrop:not(.closing) .weight-picker-sheet');
  await first.locator('[data-pick-weight]').click();
  await sheet.locator('[data-machine-step]').click();
  await page.locator('[data-step-value="custom"]').click();
  await page.locator('[data-custom-step]').fill('7.5');
  await page.locator('[data-apply-step]').click();
  await sheet.getByRole('option',{name:'22.5',exact:true}).click();
  await sheet.getByRole('button',{name:'Apply'}).click();
  await first.locator('[data-adjust-set]').click();
  const weights = sheet.locator('[data-adjust-wheel=weight]');
  await expect(weights.getByRole('option',{selected:true})).toHaveText('22.5');
  await weights.press('ArrowDown');
  await expect(weights.getByRole('option',{selected:true})).toHaveText('30');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await first.locator('[data-pick-weight]').click();
  await sheet.locator('[data-weight-exact]').click();
  const manual = sheet.getByRole('textbox',{name:'Exact weight (lb)'});
  await expect(manual).toBeFocused();
  await expect.poll(()=>sheet.evaluate(el=>el.scrollTop)).toBe(0);
  await page.setViewportSize({width:430,height:340});
  await expect(manual).toBeInViewport({ratio:1});
  await expect(sheet.locator('[data-weight-exact]')).toBeInViewport({ratio:1});
  await expect(sheet.getByRole('button',{name:'Apply'})).toBeInViewport({ratio:1});
  await manual.fill('26,5');
  await sheet.locator('[data-weight-exact]').click();
  await expect(sheet.getByRole('option',{selected:true})).toHaveText('26.5');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(first.locator('.w')).toHaveValue('12.020198');
  await page.setViewportSize({width:430,height:812});
  await rows.last().locator('[data-pick-weight]').click();
  await expect(sheet.locator('[data-machine-step]')).toContainText('7.5 lb');
  await expect(sheet.getByRole('option',{name:'26.5',exact:true})).toHaveCount(0);
});

test('changing machine steps keeps an exact draft without adding it to the rack',async ({page})=>{
  const rows = await workout(page,{previous:'45'});
  const first = rows.first(), sheet = page.locator('.sheet-backdrop:not(.closing) .weight-picker-sheet');
  const toggle = sheet.locator('[data-weight-exact]');
  await first.locator('[data-pick-weight]').click();
  await toggle.click();
  await sheet.getByRole('textbox',{name:'Exact weight (kg)'}).fill('46.75');
  await toggle.click();
  await expect(sheet.getByRole('option',{selected:true})).toHaveText('46.75');
  await sheet.locator('[data-machine-step]').click();
  await page.locator('[data-step-value="10"]').click();
  await expect(sheet.locator('[data-machine-step]')).toContainText('10 kg');
  await expect(sheet.getByRole('option',{selected:true})).toHaveText('46.75');
  await expect(first.locator('.w')).toHaveValue('45');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(first.locator('.w')).toHaveValue('46.75');
  await rows.last().locator('[data-pick-weight]').click();
  await expect(sheet.locator('[data-machine-step]')).toContainText('10 kg');
  await expect(sheet.getByRole('option',{name:'46.75',exact:true})).toHaveCount(0);
});

test('clearing an exact load survives the wheel and a step change until Apply',async ({page})=>{
  const rows = await workout(page,{previous:'45'});
  const first = rows.first(), sheet = page.locator('.sheet-backdrop:not(.closing) .weight-picker-sheet');
  const toggle = sheet.locator('[data-weight-exact]');
  await first.locator('[data-pick-weight]').click();
  await toggle.click();
  await sheet.getByRole('textbox',{name:'Exact weight (kg)'}).clear();
  await toggle.click();
  const selected = sheet.getByRole('option',{selected:true});
  await expect(selected).toHaveAccessibleName('No weight entered');
  await sheet.locator('[data-machine-step]').click();
  await page.locator('[data-step-value="10"]').click();
  await expect(selected).toHaveAccessibleName('No weight entered');
  await expect(first.locator('.w')).toHaveValue('45');
  await sheet.getByRole('button',{name:'Apply'}).click();
  await expect(first.locator('.w')).toHaveValue('');
});

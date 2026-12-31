import {test, expect} from '@playwright/test';

test('The food picker opens for the chosen meal and keeps meal changes on the selected day',async ({page,baseURL}) => {
  const local=new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*',route=>new URL(route.request().url()).origin===local ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  await page.setViewportSize({width:320,height:690});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.locator('[data-diet-action=prev]').click();
  const day=await page.locator('.diet-day-label time').getAttribute('datetime');
  await expect(page.getByRole('button',{name:/^(Quick log|Add food)$/})).toHaveCount(0);
  await page.getByRole('button',{name:'Add food to Lunch'}).click();
  const picker=page.locator('.food-add-sheet');
  const select=picker.locator('[data-pantry-meal]');
  await expect(select).toHaveValue('Lunch');
  const target='Dinner';
  await select.selectOption(target);
  await expect(picker.locator('[data-meal-label]')).toHaveText(target);
  await picker.locator('[data-pantry-tab=favorites]').click();
  await picker.locator('[data-review-food]').first().click();
  await page.locator('.food-sheet [data-sheet-close]').click();
  await expect(select).toHaveValue(target);
  await expect(picker.locator('[data-pantry-tab=favorites]')).toHaveAttribute('aria-selected','true');
  await picker.locator('[data-food-method=chat]').click();
  await expect(picker.locator('[data-food-toast]')).toHaveText('This is unavailable right now');
  await expect(select).toHaveValue(target);
  expect(await picker.locator('.sheet-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await picker.locator('[data-quick-food]').first().click();
  await expect(picker).toBeHidden();
  const saved=await page.evaluate(async ()=>(await import('/js/core/store.js')).read('dietDiary:guest',[]).at(-1));
  expect(saved).toMatchObject({meal:target,date:day,name:'Protein shake'});
  await page.locator('[data-diet-tab=Checklist]').click();
  await expect(page.locator('[data-meal] [data-diet-action=add]')).toHaveCount(0);
});

for (const [width,preset,clear,outlines,motion] of [
  [320,'ultra-white-glass',true,true,'reduce'],
  [390,'graphite',false,false,'no-preference'],
  [430,'volt',true,false,'no-preference'],
]) {
  test('Meals selectors and food tools fit at '+width+' with '+motion+' motion',async({page,baseURL})=>{
    const origin=new URL(baseURL).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    await page.routeWebSocket(/.*/,socket=>socket.close());
    await page.setViewportSize({width,height:730});
    await page.emulateMedia({reducedMotion:motion});
    await page.goto('/');
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await page.evaluate(async({preset,clear,outlines,width})=>{
      const {state}=await import('/js/state.js');
      const {THEME_SETS}=await import('/js/domain/appearance.js');
      const {applyTheme}=await import('/js/ui/theme.js');
      Object.assign(state.settings,THEME_SETS.find(p=>p.id===preset).appearance,{
        language:width===320?'de':'en',clearBackgrounds:clear,keepOutlines:outlines,
      });
      applyTheme();
    },{preset,clear,outlines,width});
    const rail=async selector=>{
      const group=page.locator(selector);
      await expect(group).toBeVisible();
      await expect.poll(()=>group.evaluate(el=>{
        const selected=el.querySelector('[aria-selected=true],[aria-pressed=true]');
        const pill=getComputedStyle(el,'::before');
        const buttons=[...el.querySelectorAll('button')];
        const cell=selected.getBoundingClientRect();
        const x=pill.transform==='none'?0:new DOMMatrixReadOnly(pill.transform).m41;
        return {
          aligned:Math.abs(x+buttons[0].getBoundingClientRect().left-cell.left)<1 && Math.abs(parseFloat(pill.width)-cell.width)<1,
          colored:pill.backgroundColor!=='rgba(0, 0, 0, 0)',
          fits:buttons.every(button=>button.scrollWidth<=button.clientWidth+1 && button.offsetHeight>=44),
          animated:pill.transitionProperty==='transform' && parseFloat(pill.transitionDuration)>0,
        };
      })).toEqual({aligned:true,colored:true,fits:true,animated:motion!=='reduce'});
    };
    await page.locator('.nav-btn[data-page=diet]').click();
    await page.locator('#diet-tab-Checklist').click();
    await rail('[data-section-tabs=meals]');
    await page.locator('[data-goal-period=month]').click();
    await rail('.goal-period');
    await page.locator('#diet-tab-Overview').click();
    const groups=page.locator('#diet-panel :is(.meals-summary,.diary-meal)');
    await expect(groups).toHaveCount(5);
    for (const group of await groups.all()) {
      await expect(group).toHaveCSS('outline-style',outlines?'solid':'none');
      if (clear) await expect(group).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    }
    if (outlines) expect(new Set(await groups.evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).outlineColor))).size).toBe(1);
    // Sample on the opening tick, before the short arrival can finish.
    const arrivals=await page.locator('[data-meal=Breakfast] [data-diet-action=add]').evaluate(button=>{
      button.click();
      return [...document.querySelectorAll('#pantry-rows [data-pantry-row]')].map(row=>
        row.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform))?.effect.getTiming().delay ?? null);
    });
    expect(arrivals.length).toBeGreaterThan(1);
    if (motion==='reduce') expect(arrivals.every(delay=>delay===null)).toBe(true);
    else {
      expect(arrivals[0]).toBe(0);
      expect(arrivals[1]).toBeGreaterThan(0);
      expect(arrivals.at(-1)).toBeLessThan(150);
    }
    await page.locator('#pantry-favorites').click();
    await rail('.pantry-tabs');
    await page.locator('#pantry-favorites').press('ArrowRight');
    await expect(page.locator('#pantry-recipes')).toBeFocused();
    await expect(page.locator('#pantry-rows')).toHaveAttribute('aria-labelledby','pantry-recipes');
    await rail('.pantry-tabs');
    const animated=await page.locator('#pantry-recent').evaluate(button=>{
      button.click();
      return document.getElementById('pantry-rows').getAnimations().length>0;
    });
    expect(animated).toBe(motion!=='reduce');
    const picker=page.locator('.food-add-sheet');
    const fits=async locator=>expect(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await fits(picker.locator('.sheet-body'));
    for (const method of ['chat','barcode','label','meal','manual']) {
      const tool=picker.locator(`[data-food-method="${method}"]`);
      await expect(tool).toBeVisible();
      await expect(tool).toBeEnabled();
      await fits(tool);
    }
    await picker.locator('[data-food-method=manual]').click();
    const editor=page.locator('.food-editor');
    await expect(editor.locator('[type=submit]')).toBeInViewport();
    await fits(editor.locator('.sheet-body'));
    await page.goBack();
    await expect(page.locator('#pantry-recent')).toHaveAttribute('aria-selected','true');
  });
}

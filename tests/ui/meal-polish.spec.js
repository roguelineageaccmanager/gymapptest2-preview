import {test, expect} from '@playwright/test';

test('Meals entry shortcuts share a meal suggestion, support changes and respect the selected day',async ({page,baseURL}) => {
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
  await page.locator('[data-quick-entry]').click();
  const meal=await page.locator('.diary-quick-sheet [name=meal]').inputValue();
  await page.keyboard.press('Escape');
  await page.locator('[data-add-food]').click();
  const picker=page.locator('.food-add-sheet');
  const select=picker.locator('[data-pantry-meal]');
  await expect(select).toHaveValue(meal);
  const target=meal==='Dinner'?'Lunch':'Dinner';
  await select.selectOption(target);
  await expect(picker.locator('[data-meal-label]')).toHaveText(target);
  await picker.locator('[data-pantry-tab=favorites]').click();
  await picker.locator('[data-review-food]').first().click();
  await page.locator('.food-sheet [data-sheet-close]').click();
  await expect(select).toHaveValue(target);
  await expect(picker.locator('[data-pantry-tab=favorites]')).toHaveAttribute('aria-selected','true');
  await expect(picker.locator('[data-gemini-state=demo] [data-food-method=chat]')).toBeVisible();
  expect(await picker.locator('.sheet-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await picker.locator('[data-quick-food]').first().click();
  await expect(picker).toBeHidden();
  const saved=await page.evaluate(async ()=>(await import('/js/core/store.js')).read('dietDiary:guest',[]).at(-1));
  expect(saved).toMatchObject({meal:target,date:day,name:'Protein shake'});
  await page.locator('[data-diet-tab=Checklist]').click();
  await expect(page.locator('.diary-entry-actions')).toHaveCount(0);
});

for (const [width,preset,clear,outlines,motion] of [
  [320,'ultra-white-glass',true,true,'reduce'],
  [390,'graphite',false,false,'no-preference'],
  [430,'volt',true,false,'no-preference'],
]) {
  test('Meals selectors and demo chat fit at '+width+' with '+motion+' motion',async({page,baseURL})=>{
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
    await page.locator('[data-add-food]').click();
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
    await page.locator('[data-food-method=chat]').click();
    await page.locator('[data-chat-sample]').last().click();
    await expect(page.locator('[data-food-total]')).toContainText('640 kcal');
    await expect(page.locator('[data-chat-send]')).toBeInViewport();
    expect(await page.locator('.meal-chat-sheet .sheet-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.locator('.meal-chat-sheet [data-sheet-close]').click();
    await expect(page.locator('#pantry-recent')).toHaveAttribute('aria-selected','true');
  });
}

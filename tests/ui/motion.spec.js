import {test, expect} from '@playwright/test';

for (const width of [320,390,430]) for (const reducedMotion of ['no-preference','reduce']) {
  test(`tabs, menus and fast exercise toggles at ${width}px, motion ${reducedMotion}`, async ({page, baseURL}) => {
    const moving = reducedMotion === 'no-preference';
    await page.route('**/*', route =>
      new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
    await page.setViewportSize({width,height:740});
    await page.emulateMedia({reducedMotion});
    await page.goto('./index.html');
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#page-today')).toBeVisible();

    // Sample on the click tick. Selection and subsequent navigation must work
    // even while the previous panel is in flight.
    const result = await page.locator('.nav-btn[data-page=plan]').evaluate(plan => {
      const moves = (node,key) => node.getAnimations().some(a => a.effect.getKeyframes().some(k => key in k));
      plan.click();
      const page = document.querySelector('.page.active');
      const tap = moves(plan,'scale'), slide = moves(page,'transform');
      page.querySelector('[data-plan-pane=training]').click();
      const section = page.querySelector('.plan-pane:not([hidden])');
      const arrival = moves(section,'transform');
      page.querySelector('[data-plan-pane=workouts]').click();
      return {page:page.id,tap,slide,section:section.id,arrival,stages:document.querySelectorAll('.tab-slide-stage').length};
    });
    expect(result).toEqual({page:'page-plan',tap:moving,slide:moving,section:'plan-pane-training',arrival:moving,stages:0});

    if (!moving) {
      const swipe = await page.locator('#page-plan').evaluate(target => {
        function dispatch(type, clientX) {
          const touch = new Touch({identifier:1,target,clientX,clientY:240});
          target.dispatchEvent(new TouchEvent(type,{
            bubbles:true, cancelable:true, touches:type === 'touchend' ? [] : [touch], changedTouches:[touch],
          }));
        }
        dispatch('touchstart',275);
        dispatch('touchmove',65);
        const preview = !!document.querySelector('.swipe-preview') || getComputedStyle(target).transform !== 'none';
        dispatch('touchend',65);
        return {preview,page:document.body.dataset.page};
      });
      expect(swipe).toEqual({preview:false,page:'stats'});
      await page.locator('.nav-btn[data-page=plan]').click();
    }

    const menu = await page.locator('[data-routine-options="Logging sampler"]').evaluate(trigger => {
      trigger.click();
      const sheet = document.querySelector('.sheet-backdrop.open .workout-options');
      const scales = node => node.getAnimations().some(a => a.effect.getKeyframes().some(k => 'scale' in k));
      return {
        expanded:trigger.ariaExpanded, transition:sheet.getAnimations().some(a => a.transitionProperty === 'transform'),
        buttonTap:scales(trigger), iconTap:scales(trigger.querySelector('.icon')),
      };
    });
    expect(menu).toEqual({expanded:'true',transition:moving,buttonTap:false,iconTap:moving});
    await page.locator('[data-option=start]').click();
    const card = page.locator('#session .ex-card').first();
    await expect(card.locator('.ex-count')).toHaveAttribute('aria-expanded','true');
    const toggle = await card.evaluate(card => {
      const controls = [...card.querySelectorAll('.exercise-title-link,.ex-count')];
      const fold = () => card.getAnimations().filter(a => a.effect.getKeyframes().some(f => 'height' in f));
      controls[0].click();
      const closed = controls.every(el => el.ariaExpanded === 'false');
      const collapsing = fold()[0];
      if (collapsing) collapsing.currentTime = 60;
      const height = card.getBoundingClientRect().height;
      controls[1].click();
      const expanded = controls.every(el => el.ariaExpanded === 'true');
      const resumed = fold().every(a => Math.abs(parseFloat(a.effect.getKeyframes()[0].height)-height)<1);
      return {closed,expanded,collapsing:!!collapsing,expanding:fold().length,resumed};
    });
    expect(toggle).toEqual({closed:true,expanded:true,collapsing:moving,expanding:Number(moving),resumed:true});
    await expect(card.locator('.work-sets')).toBeVisible();
    expect(await page.locator('#sessionList').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}

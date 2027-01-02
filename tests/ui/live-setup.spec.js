import {test, expect} from '@playwright/test';

for (const [width,theme] of [[320,'Gray'],[390,'White'],[430,'Purple']]) {
  test('workout setup artwork follows previews, cancellation and applied changes at '+width+'px', async ({page,baseURL},testInfo) => {
    const origin = new URL(baseURL).origin;
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    await page.setViewportSize({width,height:800});
    await page.goto('./index.html');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await page.locator('#page-today [data-open-settings]').first().waitFor();
    await page.evaluate(async () => {
      const {state,savePlan}=await import('/js/state.js');
      state.workouts['Logging sampler']=[
        {name:'Lat Pulldown',attachment:'latbar',grip:'wide',sets:3,target:'8–12',rest:90},
        {name:'Linear Leg Press',grip:'feetHigh',sets:2,target:'10',rest:120},
        {name:'Plank',sets:1,target:'30 s',rest:30},
      ];
      savePlan();
    });
    await page.locator('.nav-btn[data-page=plan]').click();
    await page.locator('[data-routine-options="Logging sampler"]').click();
    await page.locator('[data-option=start]').click();
    const cards=page.locator('#session .ex-card');
    const pull=cards.first();
    const setup=pull.locator('[data-session-setup]');
    const grip=setup.locator('[data-session-position] img');
    const kit=setup.locator('[data-session-attachment] img');
    await expect(setup).toBeVisible();
    await expect(kit).toHaveAttribute('src',/attachments\/latbar-t\.webp$/);
    await expect(grip).toHaveAttribute('src',/lat-pulldown--latbar--wide-detail\.webp$/);
    await expect(cards.nth(1).locator('[data-session-position] img')).toHaveAttribute('src',/linear-leg-press--feetHigh-detail\.webp$/);
    await expect(cards.nth(2).locator('[data-session-setup]')).toHaveCount(0);
    await expect(setup.locator('canvas')).toHaveCount(2);
    expect(await setup.evaluate(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath('setup.png'),animations:'disabled',scale:'css'});
    await setup.click();
    const sheet=page.locator('.setup-sheet');
    await sheet.locator('[name=grip][value=underhand]').check();
    await expect(grip).toHaveAttribute('src',/lat-pulldown--latbar--underhand-detail\.webp$/);
    await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
    await expect(grip).toHaveAttribute('src',/lat-pulldown--latbar--wide-detail\.webp$/);
    await expect(setup).toBeFocused();
    await setup.press('Enter');
    await sheet.locator('[name=attachment][value=vbar]').check();
    await expect(kit).toHaveAttribute('src',/attachments\/vbar-t\.webp$/);
    await expect(grip).toHaveCount(0);
    await sheet.getByRole('button',{name:'Apply',exact:true}).click();
    await expect(setup).toBeFocused();
    await expect(kit).toHaveAttribute('src',/attachments\/vbar-t\.webp$/);
    await expect(grip).toHaveCount(0);
    await expect(pull.locator('[data-exercise-guide] img')).toHaveAttribute('src',/agent3-cable\/lat-pulldown--vbar-thumb\.webp$/);
  });
}

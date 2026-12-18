import { test, expect } from '@playwright/test';
import { build, server, workerReady, manualCheck, environment } from './fixture.js';

test.use({viewport:{width:320,height:640}});

test('update pill fits light, dark and custom themes and Later restores focus',async ({page})=>{
  const site=await server(build('A'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    if(environment==='preview'){
      await page.getByRole('button',{name:'Try a demo account'}).click();
      await page.locator('[data-create-demo="lab"]').click();
      await expect(page.locator('#bottomNav')).toBeVisible();
      await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:open-update')));
      await page.locator('[data-apply-update]').focus();
    }
    site.publish(build('B'));
    await manualCheck(page);
    const banner=page.locator('#updateBanner');
    await expect(banner).toBeVisible();
    const settings=page.locator('[data-apply-update]');
    if(environment==='preview'){
      await expect(settings).toHaveText('Update now');
      await expect(settings).toBeFocused();
    }
    const colors=new Set();
    for(const mode of ['light','dark','custom']){
      await page.evaluate(async mode=>{
        const {applyTheme}=await import('./js/ui/theme.js');
        const {THEME_SETS}=await import('./js/domain/appearance.js');
        const preset=THEME_SETS.find(p=>p.appearance.theme.base===(mode==='light'?'light':'dark'));
        applyTheme(mode==='custom'?{theme:{base:'dark',preset:'custom',color:'#87d7cc'},backgroundColor:'#172928',clearBackgrounds:true}:preset.appearance);
        for(const a of document.getAnimations()) if(a instanceof CSSTransition)a.finish();
      },mode);
      colors.add(await page.locator('#updateNotice').evaluate(el=>getComputedStyle(el).backgroundColor));
      const later=page.getByRole('button',{name:'Later',exact:true});
      for(const control of [banner,later,...(environment==='preview'?[settings]:[])]){
        await expect(control).toBeVisible();
        const rect=await control.boundingBox();
        expect(rect.x).toBeGreaterThanOrEqual(-1);
        expect(rect.x+rect.width).toBeLessThanOrEqual(321);
      }
      if(mode==='custom'){
        await later.focus();
        await page.keyboard.press('Enter');
        await expect(banner).toBeHidden();
        await expect.poll(()=>page.evaluate(()=>document.activeElement!==document.body && document.activeElement.getClientRects().length>0)).toBe(true);
      }
    }
    expect(colors.size).toBeGreaterThan(1);
    // Postponing the banner still allows the manual Settings action.
    await page.context().setOffline(true);
    await settings.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Could not check for updates. Try again when online.',{exact:true})).toBeVisible();
    await expect(settings).toBeFocused();
    await expect(settings).toBeEnabled();
    await page.context().setOffline(false);
  }finally{await site.close();}
});

test('pressing Update once shows progress and reloads the verified build',async ({page})=>{
  const site=await server(build('A'));
  let releaseCheck;
  const waitForCheck = new Promise(resolve=>{ releaseCheck=resolve; });
  try {
    await page.goto(site.url);
    await workerReady(page);
    site.publish(build('B'));
    await manualCheck(page);
    const banner=page.locator('#updateBanner');
    await expect(banner).toBeVisible();
    const notice=page.locator('#updateNotice');
    await expect.poll(async ()=>{
      const noticeBox=await notice.boundingBox();
      const headingBox=await page.locator('#accountGate h1').boundingBox();
      return !!noticeBox && !!headingBox && noticeBox.y+noticeBox.height<=headingBox.y;
    }).toBe(true);
    site.override(async ({path,query})=>{
      if(path==='Version' && query.has('check')) await waitForCheck;
    });
    await banner.focus();
    await page.keyboard.press('Enter');
    await expect(banner).toHaveAttribute('aria-busy','true');
    await expect(banner).toContainText('Updating…');
    await expect(page.getByRole('button',{name:'Later',exact:true})).toBeDisabled();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    releaseCheck();
    await expect(page.locator('meta[name=test-revision]')).toHaveAttribute('content','B');
    await workerReady(page);
    await expect(banner).toBeHidden();
  } finally { releaseCheck(); await site.close(); }
});

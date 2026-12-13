import { tmpdir } from 'node:os';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, test, expect } from '@playwright/test';
import { build, server, workerReady, manualCheck, expectRevision } from './fixture.js';

test('a second recovery page cannot veto activation, but an app can', async ({page,context}) => {
  const site = await server(build('A'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    const recovery = await context.newPage();
    await recovery.goto(site.url+'refresh-preview.html');
    site.publish(build('B'));
    const refresh = recovery.getByRole('button',{name:'Check and refresh'});
    await refresh.click();
    await expect(recovery.getByRole('status')).toContainText('1 standalone');
    await expectRevision(page,'A');
    await page.goto(site.url+'refresh-preview.html');
    await recovery.bringToFront();
    await refresh.click();
    await expect(recovery.frameLocator('iframe').locator('meta[name=test-revision]')).toHaveAttribute('content','B');
  } finally { await site.close(); }
});

test('Update both checks the second editor and reloads the pair together', async ({page}) => {
  const site = await server(build('A'));
  try {
    await page.goto(site.url+'phone.html?phones=2');
    await expect(page.locator('iframe')).toHaveCount(2);
    const [a,b] = page.frames().slice(1);
    await Promise.all([workerReady(a),workerReady(b)]);
    const next = build('B');
    site.publish(next);
    await manualCheck(a);
    await expect(a.locator('#updateBanner')).toBeVisible();
    await b.evaluate(()=>{ document.querySelector('#session').hidden=false; });
    const both = page.getByRole('button',{name:'Update both'});
    await both.click();
    await expect(a.getByText('Finish in other Gym Tracker windows, close them, then try again.')).toBeVisible();
    await expectRevision(b,'A');
    await b.evaluate(()=>{ document.querySelector('#session').hidden=true; });
    await both.click();
    await expect(page.locator('meta[name=test-revision]')).toHaveAttribute('content','B');
    for (const n of [0,1]) {
      await expect(page.frameLocator('iframe').nth(n).locator('meta[name=test-revision]')).toHaveAttribute('content','B');
      expect(new URL(await page.locator('iframe').nth(n).getAttribute('src')).searchParams.get('preview-build')).toBe(next.identity.build);
    }
  } finally { await site.close(); }
});

for (const revision of ['4fbd4c5','32ba63b','11390ff']) {
  test('recover the original '+revision+' shell and reopen offline', async ({page,context}) => {
    test.skip(!process.env.GYM_HISTORY,'Set GYM_HISTORY to the directory containing hist<commit> exports.');
    const root = join(process.env.GYM_HISTORY,'hist'+revision);
    const site = await server({file:path=>readFileSync(join(root,path))});
    try {
      await page.goto(site.url+'phone.html');
      // The legacy app only self-registers on HTTPS. Loopback HTTP is a secure context.
      await page.frames()[1].evaluate(async () => navigator.serviceWorker.register(
        (await import('./js/core/dom.js')).scriptURL('sw.js'), {scope:'./',updateViaCache:'none'}));
      await workerReady(page.frames()[1]);
      await page.evaluate(()=>localStorage.setItem('test-preserve','intact'));
      site.publish(build('B'));
      await page.goto(site.url+'refresh-preview.html');
      await page.getByRole('button',{name:'Check and refresh'}).click();
      const marker=page.frameLocator('iframe').locator('meta[name=test-revision]');
      await expect(marker).toHaveAttribute('content','B',{timeout:45000});
      await context.setOffline(true);
      await page.reload();
      await expect(marker).toHaveAttribute('content','B');
      expect(await page.evaluate(()=>localStorage.getItem('test-preserve'))).toBe('intact');
    } finally { await site.close(); }
  });
}

test('persistent browser restarts offline, detects same-version deployment on reconnect and shows both builds', async ()=>{
  const a=build('A'), b=build('B');
  const site=await server(a);
  const profile=mkdtempSync(join(tmpdir(),'gym-'));
  const launch=()=>chromium.launchPersistentContext(profile,{
    channel:process.env.GYM_TEST_BROWSER_CHANNEL || undefined,
    args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  let context=await launch();
  try {
    let page=await context.newPage();
    await page.goto(site.url);
    await workerReady(page);
    await page.evaluate(()=>localStorage.setItem('test-restart','saved'));
    await context.close();
    site.publish(b);
    context=await launch();
    await context.setOffline(true);
    page=await context.newPage();
    await page.goto(site.url);
    await expectRevision(page,'A');
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo="lab"]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await page.evaluate(()=>dispatchEvent(new CustomEvent('gym:open-update')));
    await context.setOffline(false);
    await expect(page.locator('#updateBanner')).toBeVisible();
    await expect(page.locator('[data-preview-builds]')).toHaveText('Installed '+a.identity.build+' · Available '+b.identity.build);
    await page.locator('[data-apply-update]').click();
    await expectRevision(page,'B');
    expect(await page.evaluate(()=>localStorage.getItem('test-restart'))).toBe('saved');
  } finally {
    await context.close();
    await site.close();
    rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
});

test('startup combines the original animated emblem with loading feedback and reduced motion', async ({page})=>{
  const site=await server(build('A'));
  let release;
  const gate=new Promise(resolve=>{ release=resolve; });
  try {
    site.override(async ({path})=>{ if(path==='js/main.js') await gate; });
    await page.goto(site.url,{waitUntil:'commit'});
    const loader=page.locator('#loadingScreen');
    await expect(loader.getByText('Death to the World')).toBeVisible();
    await expect(loader.getByRole('status')).toBeVisible();
    await expect(loader.locator('.loading-motion')).toHaveAttribute('href','snake-loading.gif');
    await expect(loader.locator('.loading-motion')).toBeVisible();
    await expect(loader.locator('.loading-still')).toBeHidden();
    if (process.env.GYM_UPDATE_SCREENSHOTS) await page.screenshot({path:test.info().outputPath('opening.png')});
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(loader.locator('.loading-motion')).toBeHidden();
    await expect(loader.locator('.loading-still')).toBeVisible();
    release();
    await expect(loader).toHaveCount(0);
  } finally { release(); await site.close(); }
});

test('blocked recovery opens a verified phone without switching the old app controller or losing input',async ({page,context})=>{
  const a=build('A'), b=build('B');
  const site=await server(a);
  try {
    await page.goto(site.url+'phone.html');
    const old=page.frames()[1];
    await workerReady(old);
    await old.evaluate(()=>{
      window.oldController=navigator.serviceWorker.controller;
      document.querySelector('#session').hidden=false;
      const field=document.createElement('input');
      field.id='unsaved-test';
      field.value='unfinished set';
      document.querySelector('#session').append(field);
    });
    const recovery=await context.newPage();
    await recovery.goto(site.url+'refresh-preview.html');
    site.publish(build('intermediate'));
    await old.evaluate(async ()=> (await navigator.serviceWorker.getRegistration()).update());
    await expect.poll(()=>old.evaluate(async ()=>!!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
    site.publish(b);
    await recovery.getByRole('button',{name:'Check and refresh'}).click();
    await expect(recovery.getByRole('status')).toContainText('1 embedded');
    await recovery.getByRole('button',{name:'Open updated Preview separately'}).click();
    const marker=recovery.frameLocator('iframe').locator('meta[name=test-revision]');
    await expect(marker).toHaveAttribute('content','B');
    await expect(recovery.locator('meta[name=test-revision]')).toHaveAttribute('content','B');
    const app=recovery.frames()[1];
    await expectRevision(app,'B');
    await manualCheck(app);
    await expect(app.getByText('You have the latest version.',{exact:true})).toBeVisible();
    await context.setOffline(true);
    await recovery.reload();
    await expect(marker).toHaveAttribute('content','B');
    await expectRevision(old,'A');
    await expect(old.locator('#unsaved-test')).toHaveValue('unfinished set');
    expect(await old.evaluate(()=>window.oldController===navigator.serviceWorker.controller)).toBe(true);
    expect(await old.evaluate(async id=>(await caches.keys()).some(k=>k.includes(id)),a.identity.build)).toBe(true);
    site.publish(build('C'));
    await context.setOffline(false);
    const reloaded=recovery.frames()[1];
    await expect(reloaded.locator('#updateBanner')).toBeVisible();
    await reloaded.locator('#updateBanner').click();
    await reloaded.getByRole('button',{name:'Update now',exact:true}).click();
    await expect(marker).toHaveAttribute('content','C');
    await expect(old.locator('#unsaved-test')).toHaveValue('unfinished set');
    expect(await old.evaluate(()=>window.oldController===navigator.serviceWorker.controller)).toBe(true);
  } finally { await site.close(); }
});

test('legacy iframe keeps its own shell while recovery opens the release in two phones',async ({page,context})=>{
  test.skip(!process.env.GYM_HISTORY,'Requires the historical 4fbd4c5 export.');
  const root=join(process.env.GYM_HISTORY,'hist4fbd4c5');
  const site=await server({file:path=>readFileSync(join(root,path))});
  try {
    await page.goto(site.url+'phone.html');
    const old=page.frames()[1];
    await old.evaluate(async ()=> navigator.serviceWorker.register(
      (await import('./js/core/dom.js')).scriptURL('sw.js'),{scope:'./',updateViaCache:'none'}));
    await workerReady(old);
    await old.evaluate(()=>{
      window.oldController=navigator.serviceWorker.controller;
      localStorage.setItem('test-historical-draft','untouched');
    });
    site.publish({file:path=>readFileSync(path)});
    const recovery=await context.newPage();
    await recovery.goto(site.url+'refresh-preview.html?phones=2');
    await recovery.getByRole('button',{name:'Check and refresh'}).click();
    await recovery.getByRole('button',{name:'Open updated Preview separately'}).click({timeout:30000});
    const buildID=JSON.parse(readFileSync('Version')).build;
    await expect(recovery.locator('iframe')).toHaveCount(2,{timeout:30000});
    for (const n of [0,1]) {
      const frame=recovery.frameLocator('iframe').nth(n);
      await expect.poll(async () => {
        const app = await recovery.locator('iframe').nth(n).elementHandle();
        const content = await app?.contentFrame();
        return content?.evaluate(async () => (await import('./js/native.js')).previewBuilds());
      }).toBe('Installed '+buildID+' · Available '+buildID);
      await expect(frame.getByRole('button',{name:'Update Preview',exact:true})).toHaveCount(0);
    }
    expect(await old.evaluate(()=>window.oldController===navigator.serviceWorker.controller)).toBe(true);
    expect(await old.evaluate(()=>localStorage.getItem('test-historical-draft'))).toBe('untouched');
  } finally { await site.close(); }
});

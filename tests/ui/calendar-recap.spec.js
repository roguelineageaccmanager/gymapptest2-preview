import {test, expect} from '@playwright/test';

async function start(page,baseURL,width,years=false) {
  const local = new URL(baseURL).origin, errors = [], remote = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.origin === local) return route.continue();
    remote.push(url.pathname);
    return route.abort();
  });
  await page.routeWebSocket(/.*/,socket=>{remote.push(socket.url());return socket.close();});
  await page.setViewportSize({width,height:width === 320 ? 568 : 844});
  await page.emulateMedia({reducedMotion:width===320 ? 'reduce' : 'no-preference'});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('#page-today').waitFor();
  const baseline = await page.evaluate(async years=>{
    const {state} = await import('/js/state.js'), {ymd,addDays} = await import('/js/core/dates.js');
    const date=ymd(), yesterday=ymd(addDays(new Date(),-1));
    const data={day:'Hidden name', duration:150, exercises:[{name:'Barbell Bench Press', note:'Never export',
      warmups:[{done:true,w:'30',r:'10'}],sets:[{done:true,w:'50',r:'8'},{done:false,w:'60',r:'8'}]}]};
    state.settings.calendarView=years?'years':'months';
    state.logs={[date]:[data,data],[yesterday]:[data]};
    return {date,yesterday,logs:JSON.stringify(state.logs)};
  },years);
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.locator('[data-stats-tab=calendar]').click();
  return {baseline,verify:async ()=>{
    expect(await page.evaluate(async()=>JSON.stringify((await import('/js/state.js')).state.logs))).toEqual(baseline.logs);
    expect(errors).toEqual([]);
    expect(remote).toEqual([]);
  }};
}

test('calendar uses meal icons, shows a four-slide recap and saves an anonymous stats PNG',async ({page,baseURL})=>{
  const {baseline,verify}=await start(page,baseURL,320);
  const scope=page.locator('[data-calendar-panel]');
  await expect(scope.locator('.legend')).toHaveCount(0);
  const today=scope.locator('.cal-cell.today');
  await expect(today.locator('.cal-food .icon')).toHaveCount(1);
  await expect(today).toHaveAccessibleName(/food logged/);
  const month=baseline.date.slice(0,7);
  const sameMonth=baseline.yesterday.startsWith(month);
  await scope.locator('[data-calendar-recap]').first().click();
  const sheet=page.locator('.calendar-story');
  await expect(sheet.locator('.story-hero strong')).toHaveText(sameMonth?'3':'2');
  await expect(sheet.locator('.story-grid .trained')).toHaveCount(sameMonth?2:1);
  await sheet.locator('[data-story-next]').click();
  await expect(sheet.locator('.story-week > div')).toHaveCount(7);
  await page.keyboard.press('ArrowRight');
  await expect(sheet.locator('.story-favorite')).toContainText('Bench Press');
  await sheet.locator('[data-story-next]').click();
  await expect(sheet.locator('.story-hero strong')).toHaveText(sameMonth?'3':'2');
  expect(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.querySelector('.sheet-body').scrollWidth<=el.querySelector('.sheet-body').clientWidth+1)).toBe(true);
  await sheet.locator('[data-story-share]').click();
  const card=page.locator('.stats-share');
  const canvas=card.locator('canvas');
  await expect(canvas).toHaveAttribute('width','1080');
  await expect(canvas).toHaveAttribute('height','1920');
  await expect(canvas).not.toHaveAttribute('aria-label',/Hidden name|Never export/);
  const download=page.waitForEvent('download');
  await card.locator('[data-recap-download]').click();
  const file=await download;
  expect(file.suggestedFilename()).toBe('gym-stats-'+month+'.png');
  expect(await file.failure()).toBeNull();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-story-period=year]').click();
  await expect(sheet.locator('.story-year .story-grid')).toHaveCount(12);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await verify();
});

test('direct year sharing uses a prepared file, supports cancellation and closes on account change',async ({page,baseURL})=>{
  const {baseline,verify}=await start(page,baseURL,390,true);
  await page.evaluate(()=>{
    Object.defineProperties(navigator,{
      canShare:{value:({files})=>files.length===1 && files[0].type==='image/png'},
      share:{value:async ({files})=>{window.shareAttempt=[files[0].name,files[0].size];throw new DOMException('Cancel','AbortError');}},
    });
  });
  await page.locator('[data-share-stats]').first().click();
  const share=page.locator('.stats-share');
  await expect(share.locator('canvas')).toBeVisible();
  expect(await page.evaluate(()=>window.shareAttempt)).toBeUndefined();
  await share.getByRole('button',{name:'Share',exact:true}).click();
  const [name,size]=await page.evaluate(()=>window.shareAttempt);
  expect(name).toBe('gym-stats-'+baseline.date.slice(0,4)+'.png');
  expect(size).toBeGreaterThan(10000);
  await expect(share.locator('.form-status')).toBeEmpty();
  await verify();
  await page.evaluate(async()=>{
    const {account}=await import('/js/cloud/sync.js');
    account.user={id:'someone-else'};
    window.dispatchEvent(new Event('gym:account'));
    account.user=null;
  });
  await expect(share).toHaveCount(0);
});

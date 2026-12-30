import {test, expect} from '@playwright/test';

async function start(page,baseURL,width,{years=false,unranked=false}={}) {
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
  const baseline = await page.evaluate(async ({years,unranked})=>{
    const {state,currentStrengthStats} = await import('/js/state.js'), {ymd,addDays} = await import('/js/core/dates.js');
    const date=ymd(), yesterday=ymd(addDays(new Date(),-1));
    const data={day:'Hidden name', duration:150, exercises:[{name:'Barbell Bench Press', note:'Never export',
      warmups:[{done:true,w:'30',r:'10'}],sets:[{done:true,w:'50',r:'8'},{done:false,w:'60',r:'8'}]}]};
    if(unranked) data.exercises=[{name:'Plank',target:'30 seconds',sets:[{done:true,w:'',r:'30'}]}];
    state.settings.calendarView=years?'years':'months';
    state.logs={[date]:[data,data],[yesterday]:[data]};
    return {date,yesterday,rank:currentStrengthStats().overall,logs:JSON.stringify(state.logs)};
  },{years,unranked});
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
  const month=baseline.date.slice(0,7), year=baseline.date.slice(0,4);
  const sameMonth=baseline.yesterday.startsWith(month);
  await scope.locator('[data-calendar-recap]').first().click();
  const sheet=page.locator('.calendar-story');
  await expect(sheet.locator('[data-story-period=month]')).toHaveAttribute('aria-pressed','true');
  await expect(sheet.locator('.story-grid .cal-rank')).toHaveCount(sameMonth ? 2 : 1);
  await expect(sheet.locator('[data-story-day="'+baseline.date+'"] .cal-rank')).toHaveText(baseline.rank.name);
  await expect(sheet.locator('[data-story-ladder]')).toHaveCount(0);
  await sheet.locator('[data-story-period=year]').click();
  await expect(sheet.locator('[data-story-period=year]')).toHaveAttribute('aria-pressed','true');
  await expect(sheet.locator('.story-year .story-grid')).toHaveCount(12);
  const squares=sheet.locator('.story-year .story-grid span');
  await expect(squares).toHaveCount(new Date(Number(year),1,29).getMonth()===1?366:365);
  await expect(sheet.locator('.story-year .trained')).toHaveCount(baseline.yesterday.startsWith(year)?2:1);
  expect(await squares.evaluateAll(cells=>cells.every(cell=>{
    const {offsetWidth:w,offsetHeight:h}=cell;
    const radius=getComputedStyle(cell).borderTopLeftRadius;
    return w>0 && Math.abs(w-h)<=1 && parseFloat(radius)<(radius.endsWith('%')?50:w/2);
  }))).toBe(true);
  const rankButton=sheet.locator('[data-story-ladder]');
  await expect(rankButton).toBeInViewport({ratio:.95});
  expect(baseline.rank).not.toBeNull();
  await expect(rankButton).toContainText(baseline.rank.name);
  await expect(rankButton).toContainText(baseline.rank.lp+' LP');
  await rankButton.click();
  const ladder=page.locator('.rank-info-sheet .rank-ladder');
  await expect(ladder.locator('.rank-emblem')).toHaveCount(10);
  await expect(ladder.locator('[aria-current=true]')).toContainText(baseline.rank.name);
  await expect(ladder.locator('[aria-current=true]')).toContainText(baseline.rank.lp+' LP');
  await page.keyboard.press('Escape');
  await expect(ladder).toHaveCount(0);
  await sheet.locator('[data-story-period=month]').click();
  await expect(sheet.locator('.story-grid')).toHaveCount(1);
  await expect(sheet.locator('.story-hero strong')).toHaveText(sameMonth?'3':'2');
  await expect(sheet.locator('.story-grid .trained')).toHaveCount(sameMonth?2:1);
  await sheet.locator('[data-story-next]').click();
  await expect(sheet.locator('.story-week > div')).toHaveCount(7);
  await page.keyboard.press('ArrowRight');
  await expect(sheet.locator('.story-favorite')).toContainText('Bench Press');
  await sheet.locator('[data-story-next]').click();
  await expect(sheet.locator('.story-hero h3 .icon')).toBeVisible();
  await expect(sheet.locator('.story-hero')).not.toContainText('per workout');
  await expect(sheet.locator('.story-hero strong')).toHaveText(sameMonth?'3':'2');
  expect(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.querySelector('.sheet-body').scrollWidth<=el.querySelector('.sheet-body').clientWidth+1)).toBe(true);
  await sheet.locator('[data-story-share]').click();
  const card=page.locator('.stats-share');
  const canvas=card.locator('canvas');
  await expect(page.locator('.sheet-fullscreen > .stats-share')).toBeVisible();
  await expect(card.locator('.sheet-handle')).toHaveCount(0);
  await expect(canvas).toBeInViewport({ratio:.99});
  await expect(card.locator('[data-recap-download]')).toBeInViewport({ratio:.99});
  const bounds=await card.boundingBox(), image=await canvas.boundingBox();
  expect(bounds.width).toBe(page.viewportSize().width);
  expect(bounds.height).toBe(page.viewportSize().height);
  expect(image.width/image.height).toBeCloseTo(9/16,2);
  await expect(canvas).toHaveAttribute('width','1080');
  await expect(canvas).toHaveAttribute('height','1920');
  const description=await canvas.getAttribute('aria-label');
  expect(description).not.toContain('per workout');
  expect(description).toContain(baseline.rank.name);
  expect(description).toContain(baseline.rank.lp+' LP');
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

test('direct sharing from a month keeps that month selected and never invents a rank',async ({page,baseURL})=>{
  const {baseline,verify}=await start(page,baseURL,390,{unranked:true});
  const month=baseline.date.slice(0,7);
  expect(baseline.rank).toBeNull();
  await page.locator('.cal-month [data-share-stats]').first().click();
  const share=page.locator('.stats-share');
  await expect(share.locator('[data-card-style="'+month+'"]')).toHaveAttribute('aria-pressed','true');
  await expect(share.locator('canvas')).toHaveAttribute('aria-label',/Unranked/);
  const [file]=await Promise.all([page.waitForEvent('download'),share.locator('[data-recap-download]').click()]);
  expect(file.suggestedFilename()).toBe('gym-stats-'+month+'.png');
  expect(await file.failure()).toBeNull();
  await verify();
});

test('New Year exports just the previous year, keeping All time and December separate',async ({page,baseURL})=>{
  await page.clock.setFixedTime(new Date(2027,0,1,11));
  await start(page,baseURL,390);
  await page.evaluate(async()=>{
    const {state,currentStrengthStats}=await import('/js/state.js');
    const sample=state.logs['2026-12-31'][0];
    state.logs={'2024-02-29':[sample],'2025-11-12':[sample],
      '2026-12-01':[sample],'2026-12-05':[sample],'2026-12-11':[sample],
      '2026-12-19':[sample],'2026-12-31':Array(5).fill(sample),'2027-01-01':[sample]};
    currentStrengthStats().history=Object.keys(state.logs).map((date,i)=>({date,w:[110,124,125,133,120,150,151,225][i]}));
  });
  await page.locator('[data-stats-tab=analytics]').click();
  await page.locator('[data-stats-tab=calendar]').click();
  await page.locator('[data-open-journey]').click();
  const sheet=page.locator('.calendar-story');
  await expect(sheet.locator('[data-story-period=year]')).toHaveAttribute('aria-pressed','true');
  await expect(sheet.locator('.story-hero strong')).toHaveText('9');
  await expect(sheet.locator('.story-year .story-grid > span')).toHaveCount(365);
  await expect(sheet.locator('.story-year .trained')).toHaveCount(5);
  await sheet.locator('[data-story-share]').click();
  const card=page.locator('.stats-share');
  await expect(card.locator('canvas')).toHaveAttribute('aria-label',/2026 · 9 workouts · 1 day best streak/);
  await expect(card.locator('[data-card-style$="-journey"]')).toHaveCount(0);
  await expect(card.locator('[data-recap-download]')).toBeEnabled();
  await page.keyboard.press('Escape');
  await sheet.locator('[data-story-period=journey]').click();
  await expect(sheet.locator('.story-hero strong')).toHaveText('11');
  await expect(sheet.locator('.story-journey li b')).toHaveText(['1','1','9']);
  await expect(sheet.locator('.story-journey')).toContainText('29 Feb 2024');
  await sheet.locator('[data-story-next]').click();
  await expect(sheet.locator('.story-milestone')).toHaveCount(2);
  await expect(sheet.locator('.story-milestone').last()).toContainText('31 Dec 2026');
  await sheet.locator('[data-story-share]').click();
  await expect(card.locator('canvas')).toHaveAttribute('aria-label',/2026 · 9 workouts/);
  await expect(card.locator('canvas')).not.toHaveAttribute('aria-label',/2024|2025|2027/);
  await expect(card.locator('[data-recap-download]')).toBeEnabled();
  await page.keyboard.press('Escape');
  await sheet.locator('[data-story-period=month]').click();
  await expect(sheet.locator('[data-story-day]')).toHaveCount(5);
  await expect(sheet.locator('[data-story-ladder]')).toContainText('2 rank-ups');
  await sheet.locator('[data-story-ladder]').click();
  const ups=page.locator('.story-history');
  await expect(ups.locator('li b')).toHaveText(['Bronze 2','Bronze 3']);
  await expect(ups.locator('li time')).toHaveText(['19 Dec','1 Dec']);
  await expect(ups).not.toContainText('LP');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeVisible();
});

test('direct year sharing uses a prepared file, supports cancellation and closes on account change',async ({page,baseURL})=>{
  const {baseline,verify}=await start(page,baseURL,390,{years:true});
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
  await share.getByRole('button',{name:'Rank ladder'}).click();
  const ladder = page.locator('.rank-info-sheet');
  await expect(ladder.locator('.current')).toContainText(baseline.rank.name);
  await verify();
  await page.evaluate(async()=>{
    const {account}=await import('/js/cloud/sync.js');
    account.user={id:'someone-else'};
    window.dispatchEvent(new Event('gym:account'));
    account.user=null;
  });
  await expect(share).toHaveCount(0);
  await expect(ladder).toHaveCount(0);
});

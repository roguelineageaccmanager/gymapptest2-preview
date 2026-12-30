import {test,expect} from '@playwright/test';

// Use a local session so neither real credentials nor real OS alerts are needed.
test('a signed-in phone gets one recap per month and opens the correct story',async({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  const user={id:'00000000-0000-4000-8000-000000000033',email:'fixture@example.invalid',
    user_metadata:{username:'fixture'},app_metadata:{},created_at:'2023-01-01T10:00:00Z'};
  await page.context().route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin) return route.abort();
    if(url.pathname==='/cloud-config.js') return route.fulfill({contentType:'text/javascript',
      body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock"};'});
    if(url.pathname.startsWith('/auth/')) return route.fulfill({json:url.pathname.endsWith('/token') ?
      {user,access_token:'synthetic',refresh_token:'synthetic',token_type:'bearer',expires_in:3600} : user});
    if(url.pathname.startsWith('/rest/')) return route.fulfill({json:url.pathname.endsWith('/profiles')?[{id:user.id,username:'fixture'}]:[]});
    return route.continue();
  });
  await page.context().routeWebSocket(/.*/,socket=>socket.close());
  await page.clock.setFixedTime(new Date(2026,11,1,11));
  await page.goto('/');
  await page.locator('#authForm [name=email]').fill(user.email);
  await page.locator('#authForm [name=password]').fill('synthetic-only');
  await page.locator('#authForm [type=submit]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  await page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    const {emit}=await import('/js/core/store.js');
    state.logs={'2026-11-30':[{day:'Private program',exercises:[]}]};
    state.settings.quietStart='';
    emit('gym:logs-updated');
  });
  const alert=page.locator('#toast');
  await expect(alert).toContainText('November recap');
  await alert.getByRole('button',{name:'View'}).click();
  await expect(page.locator('[data-story-period=month][aria-pressed=true]')).toHaveText('November');
  await page.keyboard.press('Escape');
  await page.clock.setFixedTime(new Date(2027,0,1,11));
  await page.evaluate(async()=>{
    window.delivered=[];
    Object.defineProperty(globalThis,'Notification',{value:{permission:'granted'},configurable:true});
    Object.defineProperty(navigator.serviceWorker,'getRegistration',{value:async()=>({
      showNotification:async(_,alert)=>window.delivered.push(alert),
    })});
    const {emit}=await import('/js/core/store.js');
    const {setRecapAlerts}=await import('/js/ui/recap-alerts.js');
    setRecapAlerts(false);
    emit('gym:day-changed');
  });
  const recheck=()=>page.evaluate(async()=>{(await import('/js/core/store.js')).emit('gym:day-changed');});
  await page.waitForTimeout(1100);
  expect(await page.evaluate(()=>window.delivered)).toEqual([]);
  await page.evaluate(async()=>{(await import('/js/ui/recap-alerts.js')).setRecapAlerts(true);});
  await recheck();
  await expect.poll(()=>page.evaluate(()=>window.delivered.length)).toBe(1);
  await recheck();
  await page.waitForTimeout(1100);
  const alerts=await page.evaluate(()=>window.delivered);
  expect(alerts).toHaveLength(1);
  expect(alerts[0].data).toEqual({target:'recap',period:'2026-12',recipientId:user.id});
  expect(alerts[0].body).toContain('2026 training recap');
  expect(JSON.stringify(alerts)).not.toContain('Private program');
  await page.evaluate(data=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
    data:{...data,type:'gym:open-recap'},
  })),alerts[0].data);
  await expect(page.locator('.calendar-story [data-story-period=year][aria-pressed=true]')).toHaveText('2026');
  await expect(page.locator('.story-year .trained')).toHaveCount(1);
});

import {test,expect} from '@playwright/test';

test.beforeEach(async ({page,baseURL})=>{
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
  const user = {id:'00000000-0000-4000-8000-000000000022',email:'fixture@example.invalid',user_metadata:{username:'fixture'},app_metadata:{}};
  await page.context().route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/cloud-config.js') return route.fulfill({contentType:'text/javascript',body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock"};'});
    if (url.pathname.startsWith('/auth/')) return route.fulfill({json:url.pathname.endsWith('/token') ?
      {user,access_token:'synthetic',refresh_token:'synthetic',token_type:'bearer',expires_in:3600} : user});
    if (url.pathname.startsWith('/rest/')) return route.fulfill({json:url.pathname.endsWith('/profiles')?[{id:user.id,username:'fixture',public_profile:true}]:[]});
    return route.continue();
  });
  await page.context().routeWebSocket(/.*/,socket=>socket.close());
  page.on('pageerror',error=>{throw error;});
  await page.goto('/');
  await page.locator('#authForm [name=email]').fill(user.email);
  await page.locator('#authForm [name=password]').fill('synthetic-only');
  await page.locator('#authForm [name=password]').press('Enter');
  await expect(page.locator('#page-today')).toBeVisible();
});

const settings = page=>page.evaluate(async()=> (await import('/js/state.js')).state.settings);
test('Graz, German, interruption, weight preview and switching gyms at 320px',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  const open = ()=>page.locator('#page-today [data-open-settings]').click();
  const dialog = page.getByRole('dialog');
  const save = ()=>dialog.locator('[type=submit]').click();
  await open();
  await page.locator('[data-pref=setup]').click();
  await dialog.locator('[name=language]').selectOption('de');
  await save();
  await dialog.locator('[name=locationId]').selectOption('fitinn-liebenau');
  await dialog.locator('summary').first().click();
  await dialog.locator('[name=pass][value=fitinn-liebenau]').check();
  await dialog.locator('summary').last().click();
  await dialog.locator('[name=custom]').fill('3.75 7.5');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await save();
  await expect(dialog.locator('[name=ageGroup]')).toBeVisible();
  await page.reload();
  await open();
  await expect(page.locator('html')).toHaveAttribute('lang','de-AT');
  await page.getByText('Einrichtung fortsetzen').click();
  for(const key of ['ageGroup','experience','splitStatus']){
    await expect(dialog.locator('[name='+key+']')).toBeVisible();
    await save();
  }
  await dialog.locator('[name=trial]').fill('17');
  await dialog.locator('[name=entry]').selectOption('scroll');
  await expect(dialog.locator('[name=trial]')).toHaveValue('17');
  await save();
  await dialog.locator('[name=privacy]').selectOption('private');
  await save();
  await expect(dialog.locator('[name=dietExperience]')).toBeVisible();
  await save();
  await dialog.locator('[name=themeChoice]').selectOption('ultra-white-glass');
  await save();
  await expect(dialog).toHaveCount(0);
  for(const id of ['injoy-nord','fitinn-liebenau']){
    await page.locator('[data-pref=gym]').click();
    await dialog.locator('[name=locationId]').selectOption(id);
    await save();
    await expect(dialog).toHaveCount(0);
    expect((await settings(page)).gymPlates).toEqual(id==='injoy-nord'?undefined:[3.75,7.5]);
  }
  expect(await settings(page)).toMatchObject({setupStep:9,weightPicker:true,passLocations:['fitinn-liebenau'],glassSurfaces:true});
});

for (const [profile,width] of [['returning',390],['beginner',320],['existing split',430]]) {
test(profile+' logs food before targets, then checks the Clear Glass summary',async({page})=>{
  await page.setViewportSize({width,height:780});
  if (profile !== 'returning') {
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-pref=setup]').click();
    const sheet=page.getByRole('dialog');
    const next=()=>sheet.locator('[type=submit]').click();
    for(const key of ['language','locationId','ageGroup','experience','splitStatus','entry','privacy','dietExperience','themeChoice']){
      const input=sheet.locator('[name='+key+']');
      await expect(input).toBeVisible();
      if(key==='experience') await input.selectOption(profile==='beginner'?'new':'experienced');
      if(key==='splitStatus') await input.selectOption(profile==='beginner'?'none':'existing');
      if(key==='entry') await input.selectOption(profile==='beginner'?'type':'scroll');
      await next();
    }
    await expect(sheet).toHaveCount(0);
    await page.locator('[data-settings-back]').click();
  }
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.locator('[data-diet-action=add]').first().click();
  await page.locator('[data-food-method=manual]').click();
  await page.locator('[name=food]').fill('Test oats');
  await page.locator('[name=kcal]').fill('210');
  await page.getByRole('button',{name:'Log food'}).click();
  await expect(page.locator('#page-diet')).toContainText('Test oats');
  await page.locator('[data-diet-goals]').click();
  await page.locator('[name=trainingCarbs]').fill('240');
  await page.locator('[name=restCarbs]').fill('150');
  await page.getByRole('button',{name:'Save goals'}).click();
  await expect(page.locator('[data-macro=carbs]')).toContainText('150 g');
  await page.locator('.nav-btn[data-page=today]').click();
  await page.evaluate(async()=>{
    const {state,saveSettings}=await import('/js/state.js');
    Object.assign(state.settings,{glassSurfaces:true,clearBackgrounds:true,keepOutlines:true});
    saveSettings();
    (await import('/js/ui/theme.js')).applyTheme();
  });
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Plank');
  await page.locator('[data-quick-pick]').first().click();
  await page.getByRole('button',{name:'Confirm exercise'}).click();
  await page.locator('.work-sets .r').first().fill('30');
  await page.locator('.work-sets .d').first().check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await page.reload();
  const card = page.locator('.hero-card.done');
  await expect(card).toContainText('1 completed set');
  await expect(card.locator('.post-stats')).toBeVisible();
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('.nav-btn[data-page=diet]').click();
  await expect(page.locator('[data-macro=carbs]')).toContainText('240 g');
  await expect(page.locator('#page-diet')).toContainText('Test oats');
});

}

test('Social shares a location only after an explicit selection',async({page})=>{
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-pref=gym]').click();
  await page.getByRole('dialog').locator('[name=locationId]').selectOption('injoy-ost');
  await page.getByRole('dialog').locator('[type=submit]').click();
  await expect(page.locator('[data-pref=gym]')).toContainText('INJOY Graz Ost');
  await page.locator('[data-settings-back]').click();
  await page.locator('.nav-btn[data-page=crew]').click();
  await page.locator('[data-crew-tab=dates]').click();
  await page.locator('[data-gd-new="0"]').click();
  const select=page.getByRole('dialog').locator('[name=locationId]');
  await expect(select).toHaveValue('');
  await expect(select.locator('option[value=injoy-ost]')).toContainText('my gym');
  await select.selectOption('injoy-ost');
  const sent=page.waitForRequest(r=>r.method()==='POST' && new URL(r.url()).pathname==='/rest/v1/gym_dates');
  await page.getByRole('button',{name:/Post: I’m going now/}).click();
  expect((await sent).postDataJSON().gym).toBe('INJOY Graz Ost');
});

test('disabling updates retains gym date alerts and quiet hours survive reload',async({page})=>{
  await page.evaluate(async()=>{
    const {state,saveSettings}=await import('/js/state.js');
    Object.defineProperty(Notification,'permission',{get:()=> 'granted'});
    Object.assign(state.settings,{updateAlerts:true,dateAlerts:true});
    saveSettings();
  });
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=privacy]').click();
  await page.locator('[data-alert-time=quietStart]').fill('22:00');
  await page.locator('[data-alert-time=quietEnd]').fill('07:30');
  const sent=page.waitForRequest(r=>r.method()==='POST' && new URL(r.url()).pathname==='/rest/v1/chat_push_settings');
  await page.locator('[data-update-alerts]').uncheck();
  expect((await sent).postDataJSON()).toMatchObject({date_alerts:true,update_alerts:false});
  await expect.poll(async()=> (await settings(page)).updateAlerts).toBe(false);
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  expect(await settings(page)).toMatchObject({dateAlerts:true,updateAlerts:false,quietStart:'22:00',quietEnd:'07:30'});
});

import {test,expect} from '@playwright/test';
import {mockWebKitPresence} from './mock-presence.js';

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
  await mockWebKitPresence(page);
  page.on('pageerror',error=>{throw error;});
  await page.goto('/');
  await page.locator('#authForm [name=email]').fill(user.email);
  await page.locator('#authForm [name=password]').fill('synthetic-only');
  await page.locator('#authForm [name=password]').press('Enter');
  await expect(page.locator('#page-today')).toBeVisible();
});

const settings = page=>page.evaluate(async()=> (await import('/js/state.js')).state.settings);

async function chooseGym(page,id) {
  const parent=page.getByRole('dialog');
  await parent.locator('[data-choose-gym]').click();
  await page.locator('.gym-picker-sheet button[data-gym-id="'+id+'"]').click();
  await expect(parent.locator('input[name=locationId]')).toHaveValue(id);
}

test('gym setup keeps counted lb plates separate from the kg list at another location',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.evaluate(async () => {
    const {state,saveSettings}=await import('/js/state.js');
    Object.assign(state.settings,{locationId:'injoy-nord',gymPlates:[10],
      loadEquipment:{'injoy-nord':{unit:'lb',plates:[5],counts:{5:4}}},
      plateInventories:{'fitinn-liebenau':[15]}});
    saveSettings();
  });
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-pref=gym]').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('Available plates (lb)',{exact:true}).click();
  await expect(dialog.locator('.saved-plates li')).toHaveText('4 × 5 lb');
  await expect(dialog.locator('[name=custom]')).toHaveCount(0);
  await chooseGym(page,'fitinn-liebenau');
  await expect(dialog.getByRole('checkbox',{name:'15 kg',exact:true})).toBeChecked();
  await dialog.locator('[type=submit]').click();
  await expect(dialog).toHaveCount(0);
  expect(await settings(page)).toMatchObject({gymPlates:[15],plateInventories:{'injoy-nord':[10]},
    loadEquipment:{'injoy-nord':{unit:'lb',plates:[5],counts:{5:4}}}});
});

for(const [language,width] of [['en',320],['de',390]]) {
  test('gym search, membership and unsaved plate changes stay independent in '+language,async({page})=>{
    await page.setViewportSize({width,height:740});
    await page.evaluate(async language=>{
      const {state,saveSettings}=await import('/js/state.js');
      Object.assign(state.settings,{language,locationId:'fitinn-liebenau',passLocations:[]});
      saveSettings();
    },language);
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-pref=gym]').click();
    const parent=page.locator('.preferences-sheet');
    const trigger=parent.locator('[data-choose-gym]');
    const location=parent.locator('input[name=locationId]');
    const chooser=page.locator('.gym-picker-sheet');
    const search=chooser.locator('[type=search]');
    const results=chooser.locator('button[data-gym-id]:not([data-gym-id=""]):visible');
    await expect(trigger).toContainText('FITINN Graz Liebenau');
    await trigger.click();
    const active = chooser.locator('.gym-result[aria-pressed=true]');
    await expect(active).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await search.fill('gosting');
    await expect(results).toHaveCount(1);
    await expect(results).toContainText('INJOY Graz Nord');
    await search.fill('Ivica-Osim');
    await expect(results).toHaveCount(1);
    await expect(results).toContainText('FITINN Graz Liebenau');
    await search.fill('zzzzzz');
    await expect(results).toHaveCount(0);
    await search.fill('Gösting');
    await expect(results).toHaveCount(1);
    expect(await chooser.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await results.click();
    await expect(trigger).toContainText('INJOY Graz Nord');
    await expect(location).toHaveValue('injoy-nord');
    await parent.locator('summary').first().click();
    await expect(parent.locator('[name=pass]:checked')).toHaveCount(0);
    const pass=parent.locator('[name=pass][value=injoy-ost]');
    await pass.check();
    await expect(location).toHaveValue('injoy-nord');
    await parent.locator('summary').last().click();
    const custom=parent.locator('[name=custom]');
    const plate=parent.locator('.plate-option').first();
    await plate.locator('input').check();
    await expect(plate).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await plate.locator('input').uncheck();
    await custom.fill('3.75');
    for (const dismiss of ['Escape','Back']) {
      await trigger.click();
      await search.fill('Liebenau');
      if (dismiss==='Escape') await page.keyboard.press('Escape');
      else await page.goBack();
      await expect(chooser).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(location).toHaveValue('injoy-nord');
      await expect(custom).toHaveValue('3.75');
      await expect(pass).toBeChecked();
    }
    await trigger.click();
    await chooser.locator('button[data-gym-id="fitinn-liebenau"]').click();
    const confirm=page.getByRole('dialog',{name:language==='de'?'Studio wechseln':'Switch gym'});
    await confirm.getByRole('button',{name:language==='de'?'Abbrechen':'Cancel'}).click();
    await expect(location).toHaveValue('injoy-nord');
    await expect(trigger).toContainText('INJOY Graz Nord');
    await expect(custom).toHaveValue('3.75');
    expect(await settings(page)).toMatchObject({locationId:'fitinn-liebenau',passLocations:[]});
    await parent.locator('[type=submit]').click();
    await expect(parent).toHaveCount(0);
    expect(await settings(page)).toMatchObject({locationId:'injoy-nord',passLocations:['injoy-ost'],gymPlates:[3.75]});
    await page.locator('[data-pref=gym]').click();
    await chooseGym(page,'');
    await parent.locator('[type=submit]').click();
    await expect(parent).toHaveCount(0);
    expect(await settings(page)).toMatchObject({locationId:'',passLocations:['injoy-ost'],plateInventories:{'injoy-nord':[3.75]}});
  });
}

test('Graz, German, interruption, weight preview and switching gyms at 320px',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  const open = ()=>page.locator('#page-today [data-open-settings]').click();
  const dialog = page.getByRole('dialog');
  const save = ()=>dialog.locator('[type=submit]').click();
  await open();
  await page.locator('[data-pref=setup]').click();
  await dialog.locator('[name=language]').selectOption('de');
  await save();
  await chooseGym(page,'fitinn-liebenau');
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
  await dialog.locator('[name=themeChoice]').selectOption('ultra-white');
  await dialog.locator('[name=glassLook]').check();
  await save();
  await expect(dialog).toHaveCount(0);
  for(const id of ['injoy-nord','fitinn-liebenau']){
    await page.locator('[data-pref=gym]').click();
    await chooseGym(page,id);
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
      const input=sheet.locator(key==='locationId'?'[data-choose-gym]':'[name='+key+']');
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
  await chooseGym(page,'injoy-ost');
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

async function mockPushPhone(page) {
  await page.evaluate(async () => {
    const { state, saveSettings } = await import('/js/state.js');
    Object.assign(state.settings, { updateAlerts: false, dateAlerts: false, quietStart: '22:30', quietEnd: '06:00' });
    saveSettings();
    const log = window.mockPush = { permission: 'default', prompts: 0, subscriptions: 0, removed: 0, messages: [] };
    Object.defineProperty(Notification, 'permission', { get: () => log.permission });
    Notification.requestPermission = async () => { log.prompts++; return log.permission = 'granted'; };
    let active;
    const pushManager = {
      getSubscription: async () => active,
      subscribe: async options => {
        log.subscriptions++;
        log.options = options;
        const keys = { auth: 'fixture-auth', p256dh: 'fixture-key' };
        active = { toJSON: () => ({ endpoint: 'https://push.example.invalid/fixture', keys }),
          unsubscribe: async () => { active = null; log.removed++; return true; } };
        return active;
      },
    };
    navigator.serviceWorker.getRegistration = async () => ({
      scope: new URL('./', location.href).href, active: { postMessage: message => log.messages.push(message) }, pushManager,
    });
  });
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=privacy]').click();
}

test('Preview web push registers one subscription, keeps social preferences independent and revokes on sign-out',async({page})=>{
  const registrations = [], removals = [];
  await page.route('**/rest/v1/rpc/register_preview_push',route=>{
    registrations.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.route('**/rest/v1/chat_push_devices?*',route=>{
    if(route.request().method()==='DELETE') removals.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await mockPushPhone(page);
  const requests = page.locator('[data-request-alerts]'), dates = page.locator('[data-date-alerts]');
  await expect(requests).not.toBeChecked();
  await requests.check();
  await expect.poll(()=>registrations.length).toBe(1);
  expect(registrations[0]).toMatchObject({
    request_alerts:true, date_alerts:null, update_alerts:null, quiet_start:'22:30', quiet_end:'06:00',
    quiet_zone:expect.any(String), device_token:expect.stringMatching(/^wp1_[a-zA-Z0-9_-]+$/),
  });
  const token = JSON.parse(Buffer.from(registrations[0].device_token.slice(4),'base64url').toString());
  expect(token).toEqual({endpoint:'https://push.example.invalid/fixture',keys:{auth:'fixture-auth',p256dh:'fixture-key'}});
  await dates.check();
  await expect.poll(()=>registrations.at(-1)).toMatchObject({request_alerts:true,date_alerts:true,update_alerts:null});
  await requests.uncheck();
  await expect.poll(()=>registrations.at(-1)).toMatchObject({request_alerts:false,date_alerts:true,update_alerts:null});
  await page.locator('[data-alert-time=quietStart]').fill('21:00');
  await expect.poll(()=>registrations.at(-1)).toMatchObject({quiet_start:'21:00',date_alerts:true});
  expect(await page.evaluate(()=>window.mockPush)).toMatchObject({prompts:1,subscriptions:1,removed:0,options:{userVisibleOnly:true,applicationServerKey:expect.any(String)}});
  await page.evaluate(async()=> (await import('/js/cloud/sync.js')).signOut({force:true}));
  await expect.poll(()=>removals.length).toBe(1);
  expect(removals[0]).toContain(registrations[0].device_id);
  expect(await page.evaluate(()=>window.mockPush)).toMatchObject({removed:1,messages:[{type:'gym:clear-alerts'}]});
});

test('Preview push fails closed without a migrated backend and retries without another permission prompt',async({page})=>{
  let attempts = 0, legacy = 0;
  await page.route('**/rest/v1/rpc/register_chat_push',route=>{legacy++;return route.fulfill({status:204});});
  await page.route('**/rest/v1/rpc/register_preview_push',route=>++attempts===1 ?
    route.fulfill({status:404,json:{code:'PGRST202'}}) : route.fulfill({status:204}));
  await mockPushPhone(page);
  const requests = page.locator('[data-request-alerts]');
  await requests.click();
  await expect(page.locator('#toast')).toContainText('In-app alerts only until the notification server is updated.');
  await expect(requests).not.toBeChecked();
  expect(legacy).toBe(0);
  await requests.click();
  await expect.poll(()=>attempts).toBe(2);
  await expect(requests).toBeEnabled();
  await expect(requests).toBeChecked();
  expect(await page.evaluate(()=>window.mockPush)).toMatchObject({prompts:1,subscriptions:1});
  await requests.uncheck();
  await expect.poll(()=>page.evaluate(()=>window.mockPush.removed)).toBe(1);
});

test('Preview notifications respect browser permission and the recovered phone worker scope',async({page})=>{
  const registrations = [];
  await page.route('**/rest/v1/rpc/register_preview_push',route=>{
    registrations.push(route.request().postDataJSON());
    return route.fulfill({ status:204 });
  });
  await mockPushPhone(page);
  const alerts = page.locator('[data-update-alerts]');
  await page.evaluate(()=> { window.mockPush.permission='denied'; });
  await alerts.click();
  await expect(page.locator('#toast')).toContainText('Notifications are blocked.');
  await expect(alerts).not.toBeChecked();
  await page.evaluate(()=>{
    window.mockPush.permission='granted';
    history.replaceState(history.state,'','/phone-app.html');
  });
  // The registration at / must never substitute for the recovered worker.
  await alerts.click();
  await expect(page.locator('#toast')).toContainText('offline setup');
  await expect(alerts).not.toBeChecked();
  expect(registrations).toHaveLength(0);
  expect(await page.evaluate(()=>window.mockPush)).toMatchObject({prompts:0,subscriptions:0});
  await page.evaluate(()=>{
    const original = navigator.serviceWorker.getRegistration;
    navigator.serviceWorker.getRegistration=async url=>{
      const registration = await original();
      if (new URL(url).pathname.startsWith('/phone')) registration.scope = location.origin + '/phone';
      return registration;
    };
  });
  await alerts.check();
  await expect.poll(()=>registrations.at(-1)).toMatchObject({update_alerts:true,date_alerts:null,request_alerts:null});
  await expect(alerts).toBeEnabled();
  await page.evaluate(async()=>{
    const {account}=await import('/js/cloud/sync.js');
    const {emit}=await import('/js/core/store.js');
    account.user=null;
    account.ready=false;
    emit('gym:account');
  });
  await expect.poll(()=>page.evaluate(()=>window.mockPush.removed)).toBeGreaterThan(0);
});

test('disabling updates retains gym date alerts and quiet hours survive reload',async({page})=>{
  await page.evaluate(async()=>{
    const {state,saveSettings}=await import('/js/state.js');
    const {write}=await import('/js/core/store.js');
    write('gymUpdatePushInstall',{id:crypto.randomUUID(),key:'1'.repeat(64)}); // existing pre-migration installation
    // Mobile WebKit can omit Notification entirely outside an installed app.
    window.Notification ??= class {};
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

async function openManualFood(page,meal,name) {
  await page.locator(`[data-meal="${meal}"] [data-diet-action=add]`).click();
  await page.locator('[data-food-method=manual]').click();
  await page.locator('.food-editor [name=food]').fill(name);
}

for(const [width,theme,language] of [[320,'graphite','en'],[390,'ultra-white-glass','de'],[430,'midnight','en']]){
  test('manual food entry, dated summary and goals at '+width,async({page})=>{
    await page.setViewportSize({width,height:760});
    await page.evaluate(async({theme,language})=>{
      const {state,saveSettings}=await import('/js/state.js');
      const {applyAppearance,THEME_SETS}=await import('/js/domain/appearance.js');
      applyAppearance(state.settings,THEME_SETS.find(t=>t.id===theme).appearance);
      state.settings.language=language;
      saveSettings();
      (await import('/js/ui/theme.js')).applyTheme();
    },{theme,language});
    await page.locator('.nav-btn[data-page=diet]').click();
    const sheet=page.getByRole('dialog');
    const submit=()=>sheet.locator('[type=submit]').click();
    const fits=async locator=>expect(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await fits(page.locator('#page-diet'));
    await openManualFood(page,'Lunch','Oats');
    await submit();
    await expect(sheet.locator('.form-error')).toHaveText(language==='de'?'Kalorien eingeben.':'Enter calories.');
    await sheet.locator('[name=kcal]').fill('325');
    await sheet.locator('[name=protein]').fill('12.5');
    await fits(sheet.locator('.sheet-body'));
    await submit();
    await expect(page.locator('[data-meal=Lunch]')).toContainText('Oats');
    await expect(page.locator('[data-macro=protein]')).toContainText('13 g');
    await expect(page.locator('[data-macro=carbs]')).toContainText('–');
    await page.locator('[data-diet-goals]').click();
    await sheet.locator('[name=restCarbs]').fill('155');
    await sheet.locator('[name=water]').fill('0');
    await submit();
    await expect(sheet.locator('.form-error')).not.toBeEmpty();
    await sheet.locator('[name=water]').fill('1900');
    await fits(sheet.locator('.sheet-body'));
    await submit();
    await expect(page.locator('[data-macro=carbs]')).toContainText('155 g');
    await expect(page.getByRole('button',{name:/Last 7 days|Letzte 7 Tage/})).toHaveCount(0);
    await page.locator('[data-diet-action=prev]').click();
    await expect(page.locator('[data-diet-goals]')).toHaveCount(0);
    await openManualFood(page,'Dinner','Soup');
    await sheet.locator('[name=kcal]').fill('180');
    await submit();
    await expect(page.locator('.meal-row')).toHaveCount(1);
    await page.locator('#toast .toast-action').click();
    await expect(page.locator('.meal-row')).toHaveCount(0);
    await page.reload();
    await page.locator('.nav-btn[data-page=diet]').click();
    await expect(page.locator('[data-meal=Lunch]')).toContainText('Oats');
    await page.locator('#diet-tab-Checklist').click();
    await expect(page.locator('.water-total')).toContainText(/1\D?900/);
    await fits(page.locator('#diet-panel'));
  });
}

test('food JSON restores dated carb targets and preserves newer goals on reimport',async({page})=>{
  await page.locator('.nav-btn[data-page=diet]').click();
  const sheet=page.getByRole('dialog');
  await openManualFood(page,'Breakfast','Toast');
  await sheet.locator('[name=kcal]').fill('120');
  await sheet.locator('[type=submit]').click();
  await page.locator('[data-diet-goals]').click();
  await sheet.locator('[name=trainingCarbs]').fill('250');
  await sheet.locator('[name=restCarbs]').fill('150');
  await sheet.locator('[type=submit]').click();
  await page.locator('#page-diet [data-open-settings]').click();
  await page.locator('[data-settings-section=backup]').click();
  await page.locator('[data-key=food-backup] summary').click();
  const download=page.waitForEvent('download');
  await page.locator('[data-diet-action=json]').click();
  const file=await (await download).path();
  const before=await page.evaluate(async()=>{
    const store=await import('/js/core/store.js');
    const key='dietDiary:'+(await import('/js/cloud/sync.js')).account.user.id;
    const history=store.read(key+':goals:history',null);
    for(const suffix of ['',':goals',':goals:history']) store.remove(key+suffix);
    return history;
  });
  const restore=async()=>{
    await page.locator('[data-diet-import]').setInputFiles(file);
    await expect(page.locator('#toast')).toContainText('Food backup imported.');
  };
  await restore();
  const snapshot=()=>page.evaluate(async()=>{
    const {read}=await import('/js/core/store.js');
    const key='dietDiary:'+(await import('/js/cloud/sync.js')).account.user.id;
    return {goals:read(key+':goals',{}),history:read(key+':goals:history',{}),count:read(key,[]).length};
  });
  expect(before).toHaveProperty('0000-00-00');
  expect(await snapshot()).toEqual({goals:{trainingCarbs:250,restCarbs:150},history:before,count:1});
  await page.evaluate(async()=>{
    const {write}=await import('/js/core/store.js');
    const key='dietDiary:'+(await import('/js/cloud/sync.js')).account.user.id;
    write(key+':goals',{protein:90});
    (await import('/js/core/dom.js')).toast('New goal');
  });
  await restore();
  expect(await snapshot()).toEqual({goals:{protein:90},history:before,count:1});
});

test('a failed goal save rolls back history and water and keeps edits for retry',async({page})=>{
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.locator('[data-diet-goals]').click();
  const sheet=page.getByRole('dialog');
  await sheet.locator('[name=water]').fill('1800');
  await sheet.locator('[name=protein]').fill('100');
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value){
      if(name.endsWith(':goals')){
        Storage.prototype.setItem=original;
        throw new DOMException('Synthetic quota failure','QuotaExceededError');
      }
      return original.call(this,name,value);
    };
  });
  await sheet.locator('[type=submit]').click();
  await expect(sheet.locator('.form-error')).toContainText('Could not save goals');
  expect(await page.evaluate(async()=>{
    const {read}=await import('/js/core/store.js');
    const key='dietDiary:'+(await import('/js/cloud/sync.js')).account.user.id;
    return [':goals',':goals:history',':water:goal'].map(suffix=>read(key+suffix,null));
  })).toEqual([null,null,null]);
  await expect(sheet.locator('[name=protein]')).toHaveValue('100');
  await sheet.locator('[type=submit]').click();
  await expect(page.locator('[data-macro=protein]')).toContainText('100 g');
});

test('Account details stay on their own settings page and Back returns to the profile controls',async({page})=>{
  await page.setViewportSize({width:320,height:680});
  await page.locator('#page-today [data-open-settings]').click();
  const root = page.locator('#page-settings');
  await expect(root).not.toContainText('fixture@example.invalid');
  await expect(root.locator('.profile-edit-actions button')).toHaveCount(2);
  const account = root.getByRole('button',{name:'Account settings'});
  await account.click();
  await expect(root.locator('[data-account-email]')).toHaveText('fixture@example.invalid');
  await expect(root.getByRole('button',{name:'Change password'})).toBeVisible();
  await expect(root.getByRole('button',{name:'Delete account'})).toBeVisible();
  await root.locator('[data-settings-back]').click();
  await expect(account).toBeFocused();
  await expect(root).not.toContainText('fixture@example.invalid');
});

test('Settings search opens profiles and locates rank and weigh-in controls without opting in',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  await page.locator('#page-today [data-open-settings]').click();
  const search = page.locator('[data-search-settings]');
  const results = page.locator('[data-search-results]');
  const before = await settings(page);
  for (const [query,target] of [['rankings','#exerciseBoardName'],['weigh-in','[data-training-pref="weighInReminder"]']]) {
    await search.fill(query);
    await results.getByRole('button').first().click();
    await expect(page.locator(target)).toBeFocused();
    await page.locator('[data-settings-back]').click();
  }
  await search.fill('profile');
  await results.getByRole('button',{name:'View my profile'}).click();
  await expect(page.locator('.member-profile-sheet .profile-identity')).toContainText('fixture');
  await page.keyboard.press('Escape');
  await expect(page.locator('.member-profile-sheet')).toHaveCount(0);
  expect((await settings(page)).weighInReminder).toBe(before.weighInReminder);
  expect((await settings(page)).leaderboardExercises).toEqual(before.leaderboardExercises);
});

test('search locates presets without applying them, and glass works on a small phone',async({page})=>{
  await page.setViewportSize({width:320,height:680});
  await page.locator('#page-today [data-open-settings]').click();
  const search=page.locator('[data-search-settings]');
  await search.fill('Sprache');
  await page.locator('[data-settings-jump]').first().click();
  const language = page.locator('#page-settings [name=language]');
  await expect(language).toHaveCount(2);
  await page.getByRole('radio',{name:'Deutsch (Österreich)'}).check();
  await expect(page.locator('html')).toHaveAttribute('lang','de-AT');
  await page.getByRole('radio',{name:'English'}).check();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await page.locator('#page-settings [data-settings-back]').click();
  await search.fill('blue');
  await expect(page.locator('[data-find-theme=skyline]')).toContainText('Blue');
  await search.fill('skyline');
  await expect(page.locator('[data-find-theme=skyline]')).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:theme-changed')));
  await expect(search).toHaveValue('skyline');
  await page.locator('[data-find-theme=skyline]').click();
  const skyline=page.locator('[data-theme-set=skyline]');
  await expect(skyline).toBeFocused();
  await expect(skyline).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.theme-grid')).toHaveCount(1);
  await expect(page.locator('[data-theme-set]')).toHaveCount(12);
  const glass=page.locator('[data-glass-look]');
  const root=page.locator('html');
  await expect(glass).toBeChecked();
  await glass.uncheck();
  await page.locator('[data-theme-set=volt]').click();
  await expect(glass).not.toBeChecked();
  await expect(root).toHaveAttribute('data-keep-outlines','');
  await glass.check();
  await expect(glass).toBeChecked();
  await skyline.click();
  await expect(skyline).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#toastStack .toast-action')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-glass-surfaces','');
  const outlines = page.locator('[data-wallpaper-toggle=keepOutlines]');
  await page.locator('[data-customize-tab=background]').click();
  await expect(outlines).toBeChecked();
  await outlines.uncheck();
  await page.locator('[data-customize-tab=theme]').click();
  await page.locator('[data-theme-set=ultra-white]').click();
  await expect(root).not.toHaveAttribute('data-keep-outlines','');
  await skyline.click();
  await expect(skyline).toHaveAttribute('aria-pressed','true');
  await expect(skyline).not.toHaveCSS('box-shadow','none');
  await glass.uncheck();
  await expect(page.locator('html')).not.toHaveAttribute('data-glass-surfaces','');
  await expect(page.locator('[data-current-theme]')).toHaveText('Blue');
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await expect(page.locator('html')).not.toHaveAttribute('data-keep-outlines','');
  await page.reload();
  await expect(root).not.toHaveAttribute('data-keep-outlines','');
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=appearance]').click();
  await expect(skyline).toHaveAttribute('aria-pressed','true');
  expect(await page.locator('#page-settings').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('meal undo sits above navigation, and unranked names wrap at 320px',async({page})=>{
  await page.setViewportSize({width:320,height:680});
  await page.locator('.nav-btn[data-page=diet]').click();
  await openManualFood(page,'Lunch','Sandwich');
  const sheet=page.getByRole('dialog');
  await sheet.locator('[name=kcal]').fill('210');
  await sheet.locator('[type=submit]').click();
  const undo=page.locator('#toast .toast-action');
  await expect(undo).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>{
    const rect=q=>document.querySelector(q).getBoundingClientRect();
    const box=rect('#toast');
    return box.top>rect('#page-diet .top').bottom && box.bottom<=rect('#bottomNav').top;
  })).toBe(true);
  await undo.click();
  await page.locator('.nav-btn[data-page=stats]').click();
  const names=page.locator('.muscle-unranked-names');
  await expect(names).toBeVisible();
  expect(await names.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('carb cycling previews scheduled days, respects skipped workouts and restores daily fallback',async({page})=>{
  await page.setViewportSize({width:320,height:680});
  await page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    const {ymd,addDays,parseYmd}=await import('/js/core/dates.js');
    state.schedule=Array(7).fill('sample');
    state.bypass[ymd(addDays(parseYmd(ymd()),1))]=true;
  });
  await page.locator('.nav-btn[data-page=diet]').click();
  const button=page.locator('[data-carb-cycle]');
  await button.click();
  const dialog=page.getByRole('dialog');
  const days=dialog.locator('[data-cycle-week] > div');
  await expect(days).toHaveCount(7);
  await dialog.locator('[name=carbs]').fill('180');
  await dialog.locator('[name=trainingCarbs]').fill('220');
  await expect(days.first()).toContainText('220 g');
  await expect(days.nth(1)).toContainText('180 g');
  await dialog.locator('[name=restCarbs]').fill('155');
  await expect(days.nth(1)).toContainText('155 g');
  await dialog.locator('[type=submit]').click();
  await expect(button).toContainText('220 g');
  await button.click();
  await dialog.locator('[data-clear-cycle]').click();
  await expect(days.first()).toContainText('180 g');
  await dialog.locator('[type=submit]').click();
  await expect(page.locator('[data-macro=carbs]')).toContainText('180 g');
});

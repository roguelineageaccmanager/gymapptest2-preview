import { devices, test, expect } from '@playwright/test';
import { mockWebKitPresence } from './mock-presence.js';
import { THEME_SETS } from '../../js/domain/appearance.js';

// Exercise the real confirmation and sign-in views with a loopback-only SDK.
async function enter(page, baseURL, signup = true, options = {}) {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  const old = new Date(Date.now() - 3 * 86400000).toISOString();
  const user = {id:'00000000-0000-4000-8000-000000000033',email:'fixture@example.invalid',
    user_metadata:{username:'fixture'},app_metadata:{},created_at:old,
    email_confirmed_at:signup ? new Date().toISOString() : old};
  const photos = [];
  if (options.preferences) user.user_metadata.tracker_preferences = {values:options.preferences};
  await page.context().route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/cloud-config.js') return route.fulfill({contentType:'text/javascript',body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock"};'});
    if (url.pathname === '/auth/v1/user' && route.request().method() === 'PUT') {
      user.user_metadata.tracker_preferences = route.request().postDataJSON().data.tracker_preferences;
    }
    if (url.pathname === '/rest/v1/profile_pictures') {
      if (route.request().method() === 'GET') return route.fulfill({json:photos.slice(-1)});
      if (options.failUpload) return route.fulfill({status:503,json:{}});
      photos.push(route.request().postDataJSON());
      return route.fulfill({status:204});
    }
    if (url.pathname.startsWith('/auth/')) return route.fulfill({json:url.pathname.endsWith('/token') ?
      {user,access_token:'synthetic',refresh_token:'synthetic',token_type:'bearer',expires_in:3600} : user});
    if (url.pathname.startsWith('/rest/')) return route.fulfill({json:url.pathname.endsWith('/profiles')?[{id:user.id,username:'fixture',public_profile:true}]:[]});
    return route.continue();
  });
  await page.context().routeWebSocket(/.*/,socket=>socket.close());
  await mockWebKitPresence(page);
  page.on('pageerror',error=>{throw error;});
  await page.goto('/');
  if (options.theme) await page.getByRole('button',{name:options.theme,exact:true}).click();
  if (options.theme) {
    await page.locator('[data-entry-glass]').setChecked(!!options.glass);
    const appearance = await page.evaluate(async ()=>(await import('/js/ui/theme.js')).previewEntryPalette().appearance);
    user.user_metadata.tracker_preferences = {values:{...appearance,...options.preferences}};
  }
  const form = page.locator('#authForm');
  if (signup) await page.locator('[data-auth-mode=signup]').click();
  await form.locator('[name=email]').fill(user.email);
  const password = form.locator('[name=password]');
  await password.fill('synthetic-only');
  if (signup) {
    await form.locator('[name=username]').fill('fixture');
    await form.locator('.consent').click();
    await form.locator('[type=submit]').click();
    await expect(form).toContainText('Check your email');
    await expect(page.locator('.welcome-setup')).toHaveCount(0);
    await password.fill('synthetic-only');
  }
  await password.press('Enter');
  await expect(page.locator('#page-today')).toBeVisible();
  return {photos,user};
}

test('Gemini reconnects without a reload and keeps food edits local until confirmed',async({page,baseURL},info)=>{
  await page.setViewportSize({width:320,height:680});
  const sent=[];
  let ready=false;
  await page.route('**/cloud-config.js',route=>route.fulfill({contentType:'text/javascript',
    body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock",foodVision:true};'}));
  await page.route('**/functions/v1/food-vision',route=>{
    const request=route.request();
    if(request.method()==='GET') return route.fulfill({json:{ready}});
    const payload=request.postDataJSON();
    sent.push(payload);
    const result=payload.mode==='label' ? {readable:true,kcal:340,protein:12,basis:'100g'} :
      {reply:'Please review the estimate.',update_estimate:true,items:[{name:'Rolled oats',grams:50,kcal_100g:340,protein_100g:12,carbs_100g:55,fat_100g:7}]};
    return route.fulfill({json:{result}});
  });
  await enter(page,baseURL,false);
  const add=page.locator('[data-meal=Breakfast] [data-diet-action=add]');
  await page.locator('.nav-btn[data-page=diet]').click();
  await add.click();
  await expect(page.locator('[data-gemini-state=disconnected]')).toBeVisible();
  await expect(page.locator('[data-food-method=search]')).toHaveCount(0);
  await expect(page.locator('[data-food-method=manual]')).toBeEnabled();
  await page.screenshot({path:info.outputPath('gemini-disconnected.png'),scale:'css',animations:'disabled'});
  await page.locator('[data-food-method=chat]').click();
  await expect(page.locator('[data-food-toast]')).toHaveText('This is unavailable right now');
  await page.context().setOffline(true);
  for(const method of ['chat','barcode','meal','label']) {
    await page.locator('[data-food-method='+method+']').click();
    await expect(page.locator('[data-food-toast]')).toHaveText('No internet connection');
    await expect(page.locator('.food-sheet')).toHaveCount(0);
  }
  await page.screenshot({path:info.outputPath('food-offline-toast.png'),scale:'css',animations:'disabled'});
  await page.context().setOffline(false);
  expect(sent).toHaveLength(0);
  await expect(page.locator('[data-refresh-gemini]')).toBeVisible();
  ready=true;
  await page.locator('[data-refresh-gemini]').click();
  const chat=page.locator('[data-food-method=chat]');
  await expect(chat).toBeVisible();
  await page.screenshot({path:info.outputPath('gemini-connected.png'),scale:'css',animations:'disabled'});
  const history=page.locator('[data-chat-history]');
  await expect(history).toHaveCount(0);
  await chat.click();
  await expect(page.locator('.meal-chat-sheet [data-chat-history]')).toHaveCount(0);
  await expectFullScreen(page.locator('.meal-chat-sheet'),page.viewportSize());
  await page.locator('[data-chat-pick-photo]').click();
  await expect(page.locator('[data-chat-gallery]')).toBeVisible();
  await expect(page.locator('[data-chat-camera]')).toBeVisible();
  await page.screenshot({path:info.outputPath('gemini-photo.png'),scale:'css',animations:'disabled'});
  const choose=page.waitForEvent('filechooser');
  await page.locator('[data-chat-gallery]').click();
  await (await choose).setFiles([]);
  await expect(page.locator('[data-chat-tools]')).toBeHidden();
  await page.locator('#mealChatMessage').fill('50g rolled oats');
  await page.context().setOffline(true);
  await page.locator('[data-chat-send]').click();
  await expect(page.locator('[data-food-toast]')).toHaveText('No internet connection');
  await expect(page.locator('#mealChatMessage')).toHaveValue('50g rolled oats');
  await page.context().setOffline(false);
  await expect(page.locator('[data-chat-send]')).toBeEnabled();
  await page.screenshot({path:info.outputPath('gemini-chat.png'),scale:'css'});
  expect(sent).toHaveLength(0);
  await page.locator('[data-chat-send]').click();
  await expect(page.locator('.food-sheet [name=food]')).toHaveValue('Rolled oats');
  expect(sent).toMatchObject([{mode:'chat',context:'',image:''}]);
  await expect(page.locator('#page-diet')).not.toContainText('Rolled oats');
  const estimate=page.locator('[data-food-total]');
  await expect(estimate).toContainText('170 kcal');
  await expect(page.locator('[data-food-list]')).toBeHidden();
  await page.screenshot({path:info.outputPath('gemini-reply.png'),scale:'css',animations:'disabled'});
  await estimate.click();
  await page.locator('.food-sheet [name=portions]').fill('60');
  await expect(estimate).toContainText('204 kcal');
  await estimate.click();
  await expect(page.locator('[data-chat-send]')).toBeVisible();
  await page.getByRole('button',{name:'Log meal',exact:true}).click();
  await expect(page.locator('#page-diet')).toContainText('Rolled oats');

  await add.click();
  await chat.click();
  await page.locator('#mealChatMessage').fill('Same oats');
  await page.locator('#mealChatMessage').press('Enter');
  await expect(estimate).toBeVisible();
  expect(sent[1].context).toContain('Rolled oats');
  await page.locator('#mealChatMessage').fill('Change to 60 grams');
  await page.locator('[data-chat-send]').click();
  await expect(page.locator('.meal-chat-user')).toHaveCount(2);
  await expect(page.locator('.meal-chat-typing')).toHaveCount(0);
  expect(sent[2].context).toContain('Rolled oats');
  expect(sent[2].turns).toHaveLength(3);
  await page.locator('.meal-chat-sheet [data-sheet-close]').click();
  await page.locator('.food-add-sheet [data-sheet-close]').click();
  await page.locator('#page-diet [data-open-settings]').click();
  await page.locator('[data-settings-section=privacy]').click();
  await expect(history).toBeChecked();
  await page.screenshot({path:info.outputPath('gemini-settings.png'),scale:'css',animations:'disabled'});
  await history.uncheck();
  const back=page.locator('#page-settings [data-settings-back]');
  await back.click();
  await page.locator('[data-settings-section=privacy]').click();
  await expect(history).not.toBeChecked();
  await back.click();
  await expect(page.locator('[data-settings-section=privacy]')).toBeVisible();
  await back.click();
  await add.click();
  await chat.click();
  await page.locator('#mealChatMessage').fill('Another portion');
  await page.locator('[data-chat-send]').click();
  await expect(estimate).toBeVisible();
  expect(sent[3].context).toBe('');
  await page.locator('.meal-chat-sheet [data-sheet-close]').click();
  await expect(history).toHaveCount(0);
  await page.locator('[data-food-method=label]').click();
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=240; c.height=120;
    c.getContext('2d').fillRect(20,20,60,45);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('[data-package-file]').setInputFiles({name:'label.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await expect(page.locator('[data-read-package]')).toHaveCount(0);
  await expect(page.locator('[data-read-gemini]')).toBeVisible();
  await expect(page.locator('[data-rotate-package]')).toBeVisible();
  await page.locator('[data-crop-package]').click();
  const canvas=page.locator('canvas.package-crop-photo');
  const {width,height}=await canvas.boundingBox();
  await canvas.click({position:{x:width*.25,y:height*.25}});
  await canvas.click({position:{x:width*.75,y:height*.75}});
  await expect.poll(()=>canvas.evaluate(c=>c.width)).toBeLessThan(130);
  expect(sent).toHaveLength(4);
  await page.locator('[data-read-gemini]').click();
  await expect(page.locator('.food-sheet [name=kcal]')).toHaveValue('340');
  expect(sent).toHaveLength(5);
  expect(sent[4].mode).toBe('label');
  const size=await page.evaluate(async data=>{
    const image=new Image();
    image.src='data:image/jpeg;base64,'+data;
    await image.decode();
    return [image.naturalWidth,image.naturalHeight];
  },sent[4].image);
  expect(size).toEqual(await canvas.evaluate(c=>[c.width,c.height]));
  await page.locator('.food-editor [data-sheet-close]').click();
  await page.locator('[data-food-method=meal]').click();
  await page.locator('[data-package-file]').setInputFiles({name:'meal.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('[data-read-gemini]').click();
  await expect(page.locator('.food-editor [name=food]')).toHaveValue('Rolled oats');
  expect(sent[5]).toMatchObject({mode:'meal',context:''});
});

for(const [width,theme] of [[390,'Purple'],[430,'White']]){
  test('Gemini keeps the composer in reach at '+width,async({page,baseURL},info)=>{
    await page.setViewportSize({width,height:820});
    await page.route('**/cloud-config.js',route=>route.fulfill({contentType:'text/javascript',
      body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock",foodVision:true};'}));
    let turns=0;
    await page.route('**/functions/v1/food-vision',route=>{
      if(route.request().method()==='GET') return route.fulfill({json:{ready:true}});
      const result=++turns===1 ? {reply:'How much milk did you use?',update_estimate:false,items:[]} :
        {reply:'That comes to about 245 calories. I used semi-skimmed milk.',update_estimate:true,items:[
          {name:'Rolled oats',grams:50,kcal_100g:340,protein_100g:12},
          {name:'Milk',grams:150,kcal_100g:50,protein_100g:3.4}]};
      return route.fulfill({json:{result}});
    });
    await enter(page,baseURL,false,{theme,glass:width===430,preferences:{clearBackgrounds:false}});
    await page.locator('.nav-btn[data-page=diet]').click();
    await page.locator('[data-meal=Breakfast] [data-diet-action=add]').click();
    await page.locator('[data-food-method=chat]').click();
    const box=page.locator('#mealChatMessage'), send=page.locator('[data-chat-send]');
    const capture=async name=>page.screenshot({path:info.outputPath(name+'.png'),scale:'css',animations:'disabled'});
    await box.fill('50 g oats with milk');
    await send.click();
    await expect(page.locator('[data-chat-log]')).toContainText('How much milk');
    await box.fill('About 150 ml');
    await send.click();
    await expect(page.locator('[data-food-total]')).toContainText('245 kcal');
    await expect(send).toBeInViewport();
    await capture('conversation');
    await page.setViewportSize({width,height:414});
    await box.fill('One more thing. '.repeat(22));
    await expect(send).toBeInViewport({ratio:0.99});
    await expect(page.locator('[data-chat-pick-photo]')).toBeInViewport({ratio:0.99});
    const sheet=page.locator('.meal-chat-sheet');
    expect(await sheet.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await capture('short-screen');
  });
}

test('Gemini scans meals and barcodes only on request, with retry and review',async({page,baseURL},info)=>{
  await page.setViewportSize({width:390,height:844});
  const sent=[];
  await page.route('**/cloud-config.js',route=>route.fulfill({contentType:'text/javascript',
    body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock",foodVision:true};'}));
  await page.route('**/functions/v1/food-vision',route=>{
    const req=route.request();
    if(req.method()==='GET') return route.fulfill({json:{ready:true}});
    const body=req.postDataJSON();
    sent.push(body);
    if(sent.length===1)return route.fulfill({status:503,json:{error:'unavailable'}});
    return route.fulfill({json:{result:body.mode==='barcode'?(sent.length===4
      ? {found:true,digits:'3017620422003',name:'Milk',label:{basis:'100ml',readable:true,kcal:46,package_ml:250}}
      : {found:true,digits:'4006381333931'}):
      {items:[{name:'Oats',grams:50,kcal_100g:340,protein_100g:12,carbs_100g:55,fat_100g:7},
        {name:'Blueberries',grams:30,kcal_100g:55,protein_100g:.5,carbs_100g:12,fat_100g:0}]}}});
  });
  let lookups=0;
  await page.route('https://world.openfoodfacts.org/**',route=>{lookups++;return route.abort();});
  await enter(page,baseURL,false,{theme:'Purple',preferences:{clearBackgrounds:false}});
  const breakfast=page.locator('[data-meal=Breakfast]'),add=breakfast.locator('[data-diet-action=add]');
  const snap=name=>page.screenshot({path:info.outputPath(name+'.png'),scale:'css',animations:'disabled'});
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=240;c.height=180;
    c.getContext('2d').fillRect(30,40,120,40);
    return c.toDataURL().split(',')[1];
  });
  const attach=()=>page.locator('[data-package-file]').setInputFiles({name:'meal.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  const scan=page.locator('[data-read-gemini]'),editor=page.locator('.food-editor');
  await page.locator('.nav-btn[data-page=diet]').click();
  await add.click();
  await page.locator('[data-food-method=meal]').click();
  await expect(page.locator('[data-package-camera]')).toBeVisible();
  await snap('meal-scanner');
  await attach();
  await page.context().setOffline(true);
  await scan.click();
  await expect(editor.locator('[data-food-toast]')).toHaveText('No internet connection');
  await expect(editor.locator('[data-package-preview]')).toBeVisible();
  await page.context().setOffline(false);
  await editor.locator('[data-scan-note]').fill('No sugar');
  await expect(scan).toBeEnabled();
  await expect(editor.locator('[type=submit]')).toBeHidden();
  expect(sent).toHaveLength(0);
  await scan.click();
  await expect(editor.locator('[data-package-status]')).toContainText('Try again');
  await expect(scan).toBeEnabled();
  await expect(editor.locator('[data-package-preview]')).toBeVisible();
  await scan.click();
  await expect(editor.locator('fieldset')).toHaveCount(2);
  expect(sent.map(x=>x.mode)).toEqual(['meal','meal']);
  expect(sent[1].note).toBe('No sugar');
  await expect(breakfast.locator('[data-edit-food]')).toHaveCount(0);
  await editor.locator('[name=portions]').first().fill('75');
  await editor.locator('[type=submit]').click();
  await expect(breakfast.locator('[data-edit-food]')).toHaveCount(2);
  await expect(breakfast).toContainText('75 g');
  await add.click();
  await expect(page.locator('[data-food-method=meal]')).toBeVisible();
  await snap('picker-with-foods');
  await page.locator('[data-food-method=meal]').click();
  await attach();
  await scan.click();
  await expect(editor.locator('fieldset')).toHaveCount(2);
  expect(sent[2].context).toContain('Blueberries');
  await editor.locator('[data-sheet-close]').click();
  await page.locator('[data-food-method=barcode]').click();
  await attach();
  await expect(scan).toBeVisible();
  expect(sent).toHaveLength(3);
  await scan.click();
  await expect(editor.locator('[name=food]')).toHaveValue('Milk');
  expect(lookups).toBe(0);
  expect(sent[3]).toMatchObject({mode:'barcode',context:''});
  await expect(editor.locator('[name=portions]')).toHaveValue('250');
  await expect(editor.locator('[data-row-total]')).toContainText('115 kcal');
  await attach();
  await expect(editor.locator('[type=submit]')).toBeHidden();
  await scan.click();
  await expect(editor.locator('[data-barcode-label]')).toBeVisible();
  await expect(editor.locator('[name=food]')).toHaveValue('');
  await expect(editor.locator('[name=kcal]')).toHaveValue('');
  await editor.locator('[name=food]').fill('Granola');
  await editor.locator('[data-barcode-label]').click();
  let code='3017620422003';
  await page.route('**/functions/v1/food-vision',route=>{
    if(route.request().method()==='GET')return route.fulfill({json:{ready:true}});
    const body=route.request().postDataJSON();
    sent.push(body);
    return route.fulfill({json:{result:{name:'Cereal',basis:'100g',barcode:code,readable:true,kcal:340,protein:12}}});
  });
  await attach();
  await scan.click();
  await expect(editor.locator('[data-package-status]')).toContainText('different barcode');
  await expect(editor.locator('[type=submit]')).toBeHidden();
  code='4006381333931';
  await scan.click();
  await expect(editor.locator('[name=food]')).toHaveValue('Granola');
  await expect(editor.locator('[name=kcal]')).toHaveValue('340');
  expect(sent[6]).toMatchObject({mode:'label',context:''});
  await expect(editor.locator('[data-save-favorite]')).toBeChecked();
  await editor.locator('[type=submit]').click();
  await expect(breakfast).toContainText('Granola');
  await add.click();
  await page.locator('[data-food-method=label]').click();
  await attach();
  await scan.click();
  await expect(editor.locator('[name=food]')).toHaveValue('Cereal');
  await attach();
  await expect(editor.locator('[type=submit]')).toBeHidden();
  await expect(editor.locator('[data-enter-values]')).toHaveCount(0);
  await expect(editor.locator('[name=food]')).toHaveCount(0);
  expect(lookups).toBe(0);
});

for (const [width,preset,clear,outlines] of [[320,'ultra-white-glass',true,true],[390,'graphite',true,true],[430,'volt',true,false]]) {
  test('Gemini reviews drink volume, nutrition and macro score before logging at '+width,async({page,baseURL},info)=>{
    await page.setViewportSize({width,height:width===320?680:844});
    const requests=[];
    const juice={name:'Orange juice',ml:1000,kcal_100ml:45,protein_100ml:.7,carbs_100ml:10.4,fat_100ml:.2};
    const oats={name:'Oats with milk',grams:250,kcal_100g:152,protein_100g:6.4,carbs_100g:23.2,fat_100g:3.6};
    await page.route('**/cloud-config.js',route=>route.fulfill({contentType:'text/javascript',
      body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock",foodVision:true};'}));
    await page.route('**/functions/v1/food-vision',route=>{
      if(route.request().method()==='GET') return route.fulfill({json:{ready:true}});
      const req=route.request().postDataJSON();
      requests.push(req);
      const result=req.mode==='label' ? {name:'Orange juice',basis:'serving',serving_amount:250,serving_unit:'ml',package_ml:1000,
        readable:true,kcal:112.5,protein:1.75,carbs:26,fat:.5,salt:0,fiber:-1} :
        req.mode==='meal' ? {items:[oats,{...juice,ml:200}]} :
          {reply:'Please review the portion.',update_estimate:true,items:[requests.length===1 ? oats : juice]};
      return route.fulfill({json:{result}});
    });
    const preferences={...THEME_SETS.find(p=>p.id===preset).appearance,clearBackgrounds:clear,keepOutlines:outlines};
    await enter(page,baseURL,false,{preferences});
    await page.evaluate(async()=>{
      const {write}=await import('/js/core/store.js');
      const {diaryOwnerKey}=await import('/js/ui/daily-goals.js');
      write(diaryOwnerKey()+':goals',{kcal:2600,protein:180,carbs:280,fat:80});
    });
    const snap=async name=>{
      const sheet=page.locator('.sheet-backdrop.open:not(.closing) .sheet-body').last();
      expect(await sheet.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({path:info.outputPath(width+'-'+name+'.png'),scale:'css',animations:'disabled'});
    };
    const diary=()=>page.evaluate(async()=>{
      const {read}=await import('/js/core/store.js');
      const {diaryOwnerKey}=await import('/js/ui/daily-goals.js');
      return read(diaryOwnerKey(),[]);
    });
    const add=page.locator('[data-meal=Breakfast] [data-diet-action=add]');
    await page.locator('.nav-btn[data-page=diet]').click();
    await add.click();
    await expect(page.locator('[data-food-method]:enabled')).toHaveCount(5);
    await snap('picker');
    await page.locator('[data-food-method=chat]').click();
    const box=page.locator('#mealChatMessage'), total=page.locator('[data-food-total]');
    await box.fill('Oats with milk, 250 g');
    await box.press('Enter');
    await expect(total).toContainText('380 kcal');
    await expect(total.locator('[data-estimate-macros] b')).toHaveText(['16 g','58 g','9 g']);
    await expect(total.locator('[data-estimate-score]')).toContainText('82/100');
    await expect(total.locator('.meal-estimate-edit')).toBeVisible();
    await snap('estimate');
    await total.click();
    await page.locator('.diet-values summary').first().click();
    await expect(page.locator('[name=carbs]')).toHaveValue('23.2');
    await expect(page.locator('.diet-food-fields > .field > span .icon')).toHaveCount(2);
    await expect(page.locator('[data-estimate-macro=carbs] .icon')).toHaveCount(1);
    const expectGrouped=async selector=>{
      const group=page.locator(selector).first();
      await expect(group).toHaveCSS('outline-style',outlines?'solid':'none');
      if(clear)await expect(group).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    };
    await expectGrouped('.meal-chat-result');
    await expectGrouped('.diet-food-fields');
    await snap('edit');
    await total.click();
    await box.fill('Actually one litre of orange juice instead');
    await box.press('Enter');
    await expect(total).toContainText('450 kcal');
    await expect(total).toContainText('1 L');
    await total.click();
    await expect(page.locator('[name=portions]')).toHaveValue('1000');
    await page.locator('[data-food-amount="250"]').click();
    await expect(page.locator('[data-food-amount="250"]')).toHaveAttribute('aria-pressed','true');
    await expect(total).toContainText('113 kcal');
    await expect(total.locator('[data-estimate-macros] b')).toHaveText(['1.8 g','26 g','0.5 g']);
    await snap('drink');
    await total.click();
    expect(await diary()).toHaveLength(0);
    await page.locator('.meal-chat-sheet [type=submit]').click();
    await expect(add).toBeVisible();
    const [logged]=await diary();
    expect(logged).toMatchObject({name:'Orange juice',portions:2.5,mlPerServing:100,carbs:10.4});
    expect(logged).not.toHaveProperty('gramsPerServing');
    const png=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
    const attach=()=>page.locator('[data-package-file]').setInputFiles({name:'carton.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await add.click();
    await page.locator('[data-food-method=meal]').click();
    await attach();
    await page.locator('[data-scan-note]').fill('200 ml from a 1 L carton');
    expect(requests).toHaveLength(2);
    await page.locator('[data-read-gemini]').click();
    await expect(total).toContainText('470 kcal');
    expect(requests[2]).toMatchObject({mode:'meal',note:'200 ml from a 1 L carton'});
    await expect(page.locator('fieldset[data-ml="100"] [name=portions]')).toHaveValue('200');
    const editor=page.locator('.food-editor');
    await expectGrouped('.scan-estimate');
    await expectGrouped('.diet-food-fields');
    await expect(editor.locator('.sheet-head')).toBeInViewport({ratio:.99});
    await expect(total).toBeInViewport({ratio:.99});
    const save=editor.locator('[type=submit]');
    await expect(save).toBeInViewport({ratio:.99});
    const button=await save.boundingBox();
    expect(page.viewportSize().height-button.y-button.height).toBeLessThan(42);
    const entries=editor.locator('.diet-food-fields');
    for(const entry of await entries.all()){
      const remove=await entry.locator('[data-remove-food]').boundingBox();
      const favorite=await entry.locator('.food-favorite-toggle').boundingBox();
      expect(Math.abs(remove.y-favorite.y)).toBeLessThan(2);
      expect(favorite.x).toBeGreaterThan(remove.x+remove.width);
    }
    const another=editor.locator('[data-extra-food]');
    await expect(another).toBeInViewport({ratio:.99});
    expect((await another.boundingBox()).y).toBe(button.y);
    await snap('scan');
    await editor.locator('.sheet-body').evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await expect(entries.last().locator('[data-remove-food]')).toBeInViewport({ratio:.99});
    expect((await save.boundingBox()).y).toBe(button.y);
    await snap('scan-bottom');
    await another.click();
    await expect(entries).toHaveCount(3);
    await expect(entries.last().locator('[name=food]')).toBeFocused();
    await entries.last().locator('[data-remove-food]').click();
    await expect(entries).toHaveCount(2);
    await entries.last().locator('[data-save-favorite]').check();
    await entries.first().locator('[data-remove-food]').click();
    await expect(entries).toHaveCount(1);
    await expect(entries.locator('[data-save-favorite]')).toBeChecked();
    await expect(total).toContainText('90 kcal');
    await page.locator('.food-editor [data-sheet-close]').click();
    await page.locator('[data-food-method=label]').click();
    await attach();
    await page.locator('[data-read-gemini]').click();
    await expect(page.locator('[name=portions]')).toHaveValue('250');
    await expect(page.locator('[name=carbs]')).toHaveValue('10.4');
    await expect(page.locator('[name=fiber]')).toHaveValue('');
    await expect(page.locator('[name=saltGrams]')).toHaveValue('0');
    await page.locator('[data-food-amount="1000"]').click();
    await expect(page.locator('[data-row-total]')).toContainText('450 kcal');
    expect(requests[3]).toMatchObject({mode:'label',context:''});
    expect(await diary()).toHaveLength(1);
  });
}

async function expectFullScreen(dialog,{width,height},y=0) {
  await expect(dialog.locator('.sheet-handle')).toHaveCount(0);
  await expect(dialog).toHaveCSS('border-radius','0px');
  expect(await dialog.boundingBox()).toEqual({x:0,y,width,height});
  const overflow = await dialog.evaluate(el=>[el,el.querySelector('.sheet-body')].map(node=>node.scrollWidth-node.clientWidth));
  expect(overflow).toEqual([0,0]);
}

for (const width of [320,390,430]) {
  test('new account quick setup at ' + width,async({page,baseURL},info)=>{
    await page.setViewportSize({width,height:width === 320 ? 568 : 820});
    const {photos,user} = await enter(page,baseURL,true,{theme:width===320 ? 'Purple' : width===430 ? 'White' : null,glass:width===430});
    const dialog = page.locator('.sheet-backdrop.open:not(.closing) .welcome-setup');
    const capture = async step=>{
      await expect(dialog.locator('.welcome-progress .on')).toHaveCount(step);
      await expect(dialog.locator('button[type=submit]')).toBeInViewport();
      await page.screenshot({path:info.outputPath('setup-' + step + '.png'),scale:'css',animations:'disabled'});
      await expectFullScreen(dialog, page.viewportSize());
      const action = await dialog.locator('button[type=submit]').boundingBox();
      expect(page.viewportSize().height - action.y - action.height).toBeLessThan(42);
    };
    const next = () => dialog.locator('[type=submit]').click();
    await dialog.locator('[data-choose-gym]').click();
    await page.locator('.gym-picker-sheet input[type=search]').fill('injoy');
    await expectFullScreen(page.locator('.gym-picker-sheet'), page.viewportSize());
    await page.locator('[data-gym-id="injoy-nord"]').click();
    await expect(dialog.locator('[data-choose-gym]')).toBeFocused();
    await expect(dialog.locator('[data-address]')).toHaveText('Wiener Straße 343');
    await dialog.locator('[value=lb]').check();
    await capture(1);
    await next();
    await expect(dialog.locator('[name=plateUnit][value=lb]')).toBeChecked();
    await dialog.locator('[name=plateUnit][value=kg]').check();
    await dialog.locator('[name=plate][value="20"]').check();
    await dialog.locator('[name=plate][value="5"]').check();
    await dialog.locator('[name=custom]').fill('3.75');
    const legend = await dialog.locator('.welcome-choice legend').boundingBox();
    const controls = await dialog.locator('.welcome-choice > div').boundingBox();
    expect(legend.x + legend.width).toBeLessThanOrEqual(controls.x);
    expect(Math.abs(legend.y + legend.height / 2 - controls.y - controls.height / 2)).toBeLessThan(2);
    await capture(2);
    await next();
    await expect(dialog.locator('[data-choose-picture]')).toBeVisible();
    await capture(3);
    await dialog.locator('[data-sheet-close]').click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await page.locator('#page-today [data-open-settings]').click();
    await expect(dialog).toHaveCount(0);
    await page.locator('[data-pref=welcome]').click();
    await dialog.getByRole('button',{name:'Back',exact:true}).click();
    await expect(dialog.locator('[name=plate][value="20"]')).toBeChecked();
    await expect(dialog.locator('[name=custom]')).toHaveValue('3.75');
    await dialog.getByRole('button',{name:'Back',exact:true}).click();
    await expect(dialog.locator('[name=locationId]')).toHaveValue('injoy-nord');
    await expect(dialog.locator('[value=lb]')).toBeChecked();
    await next();
    await expect(dialog.locator('[name=plateUnit][value=kg]')).toBeChecked();
    await next();
    await dialog.getByRole('button',{name:'Skip for now'}).click();
    expect(photos).toHaveLength(0);
    await expect(dialog.locator('[name=experience]')).toHaveCount(3);
    await dialog.locator('[value=regular]').check();
    await dialog.locator('[value=existing]').check();
    await capture(4);
    await next();
    await dialog.locator('[value=scroll]').check();
    const warmup = await page.evaluate(async()=> (await import('/js/state.js')).state.settings.autoWarmup);
    await expect(dialog.locator('[name=autoWarmup]')).toHaveCount(0);
    await dialog.locator('[name=restTimers]').uncheck();
    await capture(5);
    await next();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-pref=welcome]')).toHaveCount(0);
    const settings = await page.evaluate(async()=> (await import('/js/state.js')).state.settings);
    expect(settings).toMatchObject({locationId:'injoy-nord',weightUnit:'lb',experience:'regular',splitStatus:'existing',
      weightPicker:true,restTimers:false,quickSetupDone:true,gymPlates:[3.75,5,20]});
    expect(settings.autoWarmup).toBe(warmup);
    expect(settings.passLocations || []).toEqual([]);
    expect(settings.setupStep || 0).toBe(0);
    await expect.poll(()=>user.user_metadata.tracker_preferences?.values?.quickSetupDone).toBe(true);
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
}

test('existing account skips quick setup on a new device',async({page,baseURL})=>{
  await enter(page,baseURL,false);
  await page.locator('#page-today [data-open-settings]').click();
  await expect(page.locator('[data-pref=setup]')).toBeVisible();
  await expect(page.locator('[data-pref=welcome]')).toHaveCount(0);
  await expect(page.locator('.welcome-setup')).toHaveCount(0);
});

// The file is generated in the test browser. No real account or image is used.
const welcome = page => page.locator('.sheet-backdrop.open:not(.closing) .welcome-setup');
const advance = page => welcome(page).locator('button[type=submit]').click();
async function choosePicture(page) {
  const data = await page.evaluate(()=>{
    const canvas = document.createElement('canvas');
    canvas.width = 380;
    canvas.height = 220;
    const c = canvas.getContext('2d');
    c.fillStyle = '#5b58bd';
    c.fillRect(0,0,380,220);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const picker = page.waitForEvent('filechooser');
  await welcome(page).locator('[data-choose-picture]').click();
  await (await picker).setFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await expect(welcome(page).locator('[data-preview] img')).toBeVisible();
}

test('home plates use native pounds and a picture is uploaded only after confirmation',async ({page,baseURL})=>{
  const {photos,user} = await enter(page,baseURL);
  await welcome(page).locator('[data-other-gym]').click();
  await advance(page);
  await welcome(page).locator('[name=plateUnit][value=lb]').check();
  await welcome(page).locator('[name=plate][value="45"]').check();
  const custom = welcome(page).locator('[name=custom]');
  await custom.fill('0');
  await advance(page);
  await expect(welcome(page).locator('.form-status')).toContainText('0.1');
  await custom.fill('12.5');
  await welcome(page).locator('[name=plateUnit][value=kg]').check();
  await expect(custom).toHaveValue('');
  await welcome(page).locator('[name=plateUnit][value=lb]').check();
  await expect(custom).toHaveValue('12.5');
  await advance(page);
  await choosePicture(page);
  expect(photos).toHaveLength(0);
  await welcome(page).getByRole('button',{name:'Save photo'}).click();
  await expect(welcome(page).locator('[name=experience]')).toHaveCount(3);
  expect(photos).toHaveLength(1);
  expect(photos[0].user_id).toBe(user.id);
  expect(photos[0].image_data).toMatch(/^data:image\/jpeg;base64,/);
  const settings = await page.evaluate(async()=>(await import('/js/state.js')).state.settings);
  expect(settings).toMatchObject({weightUnit:'kg',locationId:'',loadEquipment:{other:{unit:'lb',plates:[12.5,45]}}});
  expect(JSON.stringify(settings)).not.toContain('base64');
  await welcome(page).getByRole('button',{name:'Back',exact:true}).click();
  await expect(welcome(page).locator('[data-preview] img')).toHaveAttribute('src',photos[0].image_data);
  await advance(page);
  await expect(welcome(page).locator('[name=experience]')).toHaveCount(3);
  expect(photos).toHaveLength(1);
});

test('plate skip keeps the inventory unset and a failed photo can be discarded',async ({page,baseURL})=>{
  const {photos} = await enter(page,baseURL,true,{failUpload:true});
  await advance(page);
  await welcome(page).getByRole('button',{name:'Skip for now'}).click();
  await welcome(page).locator('[data-profile-picture-file]').setInputFiles({
    name:'broken.png',mimeType:'image/png',buffer:Buffer.from('bad file'),
  });
  await expect(welcome(page).locator('.form-status')).toContainText('JPEG');
  await choosePicture(page);
  await advance(page);
  await expect(welcome(page).locator('.form-status')).toContainText('Photo not saved');
  await welcome(page).locator('[data-discard-picture]').click();
  await welcome(page).getByRole('button',{name:'Skip for now'}).click();
  await expect(welcome(page).locator('[name=experience]')).toHaveCount(3);
  expect(photos).toHaveLength(0);
  const settings = await page.evaluate(async()=>(await import('/js/state.js')).state.settings);
  expect(settings.gymPlates).toBeUndefined();
  expect(settings.loadEquipment).toBeUndefined();
});

test('new device respects an account that already finished before first sync',async ({page,baseURL})=>{
  await enter(page,baseURL,true,{preferences:{quickSetupDone:true}});
  await expect.poll(()=>page.evaluate(async()=>(await import('/js/state.js')).state.settings.quickSetupDone)).toBe(true);
  await page.locator('#page-today [data-open-settings]').click();
  await expect(page.locator('[data-pref=setup]')).toBeVisible();
  await expect(page.locator('[data-pref=welcome]')).toHaveCount(0);
  await expect(welcome(page)).toHaveCount(0);
});

test('German setup keeps counted plates, equipment and display units separate',async ({page,baseURL})=>{
  const stock = {unit:'lb',plates:[25,45],counts:{25:2,45:4},bar:45};
  await page.setViewportSize({width:320,height:568});
  await enter(page,baseURL,true,{preferences:{language:'de',locationId:'injoy-nord',loadEquipment:{'injoy-nord':stock}}});
  await expect(welcome(page).locator('h2')).toHaveText('Wo trainierst du?');
  await advance(page);
  await expect(welcome(page).locator('.saved-plates')).toContainText('45 lb');
  await advance(page);
  await expect(welcome(page).locator('[data-choose-picture]')).toContainText('Foto auswählen');
  const settings = await page.evaluate(async()=>(await import('/js/state.js')).state.settings);
  expect(settings.loadEquipment['injoy-nord']).toEqual(stock);
  expect(settings.weightUnit).toBe('kg');
});

test('changing a kg plate list leaves the gym’s pound bar and rack alone',async ({page,baseURL})=>{
  const profile = {unit:'lb',bar:45,dumbbellRack:[15,20]};
  await enter(page,baseURL,true,{preferences:{weightUnit:'lb',locationId:'injoy-nord',gymPlates:[5,10],loadEquipment:{'injoy-nord':profile}}});
  await advance(page);
  await expect(welcome(page).locator('[name=plate][value="5"]')).toBeChecked();
  await welcome(page).locator('[name=plate][value="20"]').check();
  await advance(page);
  await expect(welcome(page).locator('[data-choose-picture]')).toBeVisible();
  const settings = await page.evaluate(async()=>(await import('/js/state.js')).state.settings);
  expect(settings.gymPlates).toEqual([5,10,20]);
  expect(settings.loadEquipment['injoy-nord']).toEqual(profile);
});

test('older setup checkpoints still resume at training and workout tools',async ({page,baseURL})=>{
  const {user} = await enter(page,baseURL,false);
  await page.evaluate(async id=>{
    const {writeText} = await import('/js/core/store.js');
    writeText('welcome:' + id,'step-1');
  },user.id);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-pref=welcome]').click();
  await expect(welcome(page).locator('[name=experience]')).toHaveCount(3);
  await advance(page);
  await expect(welcome(page).locator('[name=restTimers]')).toBeVisible();
});

test.describe('full-screen setup with a phone keyboard',()=>{
  test.use({userAgent:devices['iPhone 13'].userAgent,reducedMotion:'reduce'});
  for (const [width,height,top,bottom,side,visible] of [[390,844,47,34,0,340],[844,390,0,21,47,185]]) {
    test('search and plate entry stay above the keyboard at '+width,async ({page,baseURL},info)=>{
      await page.setViewportSize({width,height});
      await enter(page,baseURL);
      const dialog = welcome(page);
      await expect(dialog).toBeVisible();
      await page.evaluate(({top,bottom,side})=>{
        const style = document.documentElement.style;
        style.setProperty('--safe-t',top+'px');
        style.setProperty('--safe-b',bottom+'px');
        style.setProperty('--ios-side-inset',side+'px');
      },{top,bottom,side});
      const keyboard = async (open)=>{
        const h = open ? visible : height;
        await page.evaluate(({h,offset})=>{
          const viewport = window.visualViewport;
          Object.defineProperty(viewport,'height',{configurable:true,value:h});
          Object.defineProperty(viewport,'offsetTop',{configurable:true,value:offset});
          viewport.dispatchEvent(new Event('resize'));
        },{h,offset:open ? 12 : 0});
        await expect(page.locator('html')).toHaveCSS('--view-height',h+'px');
      };
      const header = await dialog.locator('.sheet-head').boundingBox();
      const footer = await dialog.locator('.sheet-actions').boundingBox();
      expect(header.y).toBeGreaterThanOrEqual(top);
      expect(footer.y + footer.height).toBeLessThanOrEqual(height-bottom);
      await dialog.locator('[data-choose-gym]').tap();
      const search = page.locator('.gym-picker-sheet');
      const field = search.locator('[type=search]');
      await field.fill('injoy');
      await keyboard(true);
      await expectFullScreen(search,{width,height:visible},12);
      const back = await search.locator('[data-sheet-close]').boundingBox();
      const input = await field.boundingBox();
      const result = search.locator('[data-gym-id]').first();
      const first = await result.boundingBox();
      await page.screenshot({path:info.outputPath('search.png'),scale:'css'});
      expect(back.x).toBeGreaterThanOrEqual(side);
      expect(back.y).toBeGreaterThanOrEqual(top);
      expect(back.x + back.width <= input.x || back.y + back.height <= input.y).toBe(true);
      expect(first.y + first.height).toBeLessThanOrEqual(visible+12);
      await result.tap();
      await keyboard(false);
      await expect(dialog.locator('[data-choose-gym]')).toBeFocused();
      await advance(page);
      const custom = dialog.locator('[name=custom]');
      await custom.fill('3.75');
      await keyboard(true);
      await expectFullScreen(dialog,{width,height:visible},12);
      await expect(custom).toBeInViewport({ratio:1});
      const size = await custom.boundingBox();
      const submit = await dialog.locator('button[type=submit]').boundingBox();
      await page.screenshot({path:info.outputPath('custom.png'),scale:'css'});
      expect(size.y).toBeGreaterThanOrEqual(top);
      expect(size.y + size.height).toBeLessThanOrEqual(submit.y);
      expect(submit.y + submit.height).toBeLessThanOrEqual(visible+12);
      await keyboard(false);
      await advance(page);
      await expect(dialog.locator('[data-choose-picture]')).toBeVisible();
    });
  }
});

test('Gemini keeps a failed photo and message for retry, then waits for meal confirmation',async({page,baseURL})=>{
  const sent=[];
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  await page.route('**/cloud-config.js',route=>route.fulfill({contentType:'text/javascript',
    body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock",foodVision:true};'}));
  await page.route('**/functions/v1/food-vision',async route=>{
    const request=route.request();
    if(request.method()==='GET') return route.fulfill({json:{ready:true}});
    sent.push(request.postDataJSON());
    if(sent.length===1){
      await pending;
      return route.fulfill({status:503,json:{error:'unavailable'}});
    }
    return route.fulfill({json:{result:{reply:'Review your toast.',update_estimate:true,
      items:[{name:'Rye toast',grams:40,kcal_100g:250,protein_100g:8,carbs_100g:48,fat_100g:3}]}}});
  });
  await enter(page,baseURL,false);
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.locator('[data-meal=Breakfast] [data-diet-action=add]').click();
  await page.locator('[data-food-method=chat]').click();
  const message=page.locator('#mealChatMessage'), send=page.locator('[data-chat-send]');
  const preview=page.locator('[data-chat-preview]'), attachment=page.locator('[data-chat-attachment]');
  const diary=()=>page.evaluate(async()=>{
    const {foodOn}=await import('/js/ui/diet.js');
    const {ymd}=await import('/js/core/dates.js');
    return foodOn(ymd()).map(row=>row.name);
  });
  const png=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=96; canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#be8749';
    ctx.fillRect(20,8,56,48);
    return canvas.toDataURL().split(',')[1];
  });
  const text='One slice of rye toast';
  await message.fill(text);
  await page.locator('[data-chat-file]').setInputFiles({name:'toast.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await expect(attachment).toBeVisible();
  await expect(preview).toHaveJSProperty('naturalWidth',96);
  expect(sent).toHaveLength(0);
  try{
    await send.click();
    await expect.poll(()=>sent.length).toBe(1);
    await expect(send).toBeDisabled();
    await expect(page.locator('[data-chat-pick-photo]')).toBeDisabled();
  }finally{release();}
  await expect(send).toBeEnabled();
  await expect(page.locator('[data-chat-status]')).toBeVisible();
  await expect(message).toHaveValue(text);
  await expect(attachment).toBeVisible();
  await expect(preview).toHaveJSProperty('naturalWidth',96);
  expect(sent).toMatchObject([{mode:'chat',turns:[{role:'user',text}],image:expect.stringMatching(/^\/9j\//)}]);
  expect(await diary()).toEqual([]);
  await send.click();
  await expect(page.locator('.food-sheet [name=food]')).toHaveValue('Rye toast');
  expect(sent).toEqual([sent[0],sent[0]]);
  await expect(attachment).toBeHidden();
  await expect(message).toHaveValue('');
  const photo=page.locator('[data-chat-log] .meal-chat-user img');
  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty('naturalWidth',96);
  await expect(page.getByRole('button',{name:'Log meal',exact:true})).toBeEnabled();
  expect(await diary()).toEqual([]);
  await page.locator('.meal-chat-sheet [data-sheet-close]').click();
  await expect(page.locator('.food-add-sheet')).toBeVisible();
  expect(await diary()).toEqual([]);
});

import { test, expect } from '@playwright/test';

// Exercise the real confirmation and sign-in views with a loopback-only SDK.
async function enter(page, baseURL, signup = true) {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  const old = new Date(Date.now() - 3 * 86400000).toISOString();
  const user = {id:'00000000-0000-4000-8000-000000000033',email:'fixture@example.invalid',
    user_metadata:{username:'fixture'},app_metadata:{},created_at:old,
    email_confirmed_at:signup ? new Date().toISOString() : old};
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
}

for (const width of [320,390,430]) {
  test('new account quick setup at ' + width,async({page,baseURL},info)=>{
    await page.setViewportSize({width,height:width === 320 ? 568 : 820});
    await enter(page,baseURL);
    const dialog = page.locator('.sheet-backdrop.open:not(.closing) .welcome-setup');
    const capture = async step=>{
      await expect(dialog.locator('.welcome-progress .on')).toHaveCount(step);
      await expect(dialog.locator('button[type=submit]')).toBeInViewport();
      expect(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth && el.querySelector('.sheet-body').scrollWidth <= el.clientWidth)).toBe(true);
      await page.screenshot({path:info.outputPath('setup-' + step + '.png'),scale:'css',animations:'disabled'});
    };
    const next = () => dialog.locator('[type=submit]').click();
    await dialog.locator('[name=locationId]').selectOption('injoy-nord');
    await expect(dialog.locator('[data-address]')).toHaveText('Wiener Straße 343');
    await dialog.locator('[value=lb]').check();
    await capture(1);
    await next();
    await expect(dialog.locator('[name=experience]')).toHaveCount(3);
    await dialog.locator('[data-sheet-close]').click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await page.locator('#page-today [data-open-settings]').click();
    await expect(dialog).toHaveCount(0);
    await page.locator('[data-pref=welcome]').click();
    await dialog.getByRole('button',{name:'Back',exact:true}).click();
    await expect(dialog.locator('[name=locationId]')).toHaveValue('injoy-nord');
    await expect(dialog.locator('[value=lb]')).toBeChecked();
    await next();
    await dialog.locator('[value=regular]').check();
    await dialog.locator('[value=existing]').check();
    await capture(2);
    await next();
    await dialog.locator('[value=scroll]').check();
    const warmup = await page.evaluate(async()=> (await import('/js/state.js')).state.settings.autoWarmup);
    await expect(dialog.locator('[name=autoWarmup]')).toHaveCount(0);
    await dialog.locator('[name=restTimers]').uncheck();
    await capture(3);
    await next();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-pref=welcome]')).toHaveCount(0);
    const settings = await page.evaluate(async()=> (await import('/js/state.js')).state.settings);
    expect(settings).toMatchObject({locationId:'injoy-nord',weightUnit:'lb',experience:'regular',splitStatus:'existing',
      weightPicker:true,restTimers:false});
    expect(settings.autoWarmup).toBe(warmup);
    expect(settings.passLocations || []).toEqual([]);
    expect(settings.setupStep || 0).toBe(0);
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

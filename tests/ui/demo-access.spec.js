import { expect, test } from '@playwright/test';

const demo = '00000000-0000-4000-8000-000000000075';

// Model both shells on loopback. The regular shell can share a browser origin
// with Preview, including previously created accounts and bookmarked URLs.
async function localShell(page, baseURL, remove = '') {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.routeWebSocket(/.*/, socket => socket.close());
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/cloud-config.js') return route.fulfill({
      contentType:'text/javascript', body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock"};',
    });
    if (remove && url.pathname === '/index.html') {
      const response = await route.fetch();
      const body = (await response.text()).replace(remove, '');
      return route.fulfill({response,body});
    }
    return route.continue();
  });
}

for (const [width, missing, remove] of [
  [320,'Preview module', /<script[^>]+src="dev-panel\.js[^"]*"><\/script>/],
  [390,'Preview frame marker', ' data-preview-frame'],
]) {
  test('sign-in is required without the ' + missing + ' even for saved demo links', async ({page,baseURL}) => {
    await page.setViewportSize({width,height:740});
    await localShell(page,baseURL,remove);
    await page.addInitScript(id => {
      for (const phone of ['A','B']) localStorage.setItem('gymTrackerDemoIndex:' + phone, JSON.stringify([{id,name:'Sample'}]));
      window.demoReads = [];
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        if (key.startsWith('gymTrackerDemo')) window.demoReads.push(key);
        return read.call(this,key);
      };
    }, demo);
    await page.goto('/index.html?preview-phone=b&demo-account=' + demo);
    await expect(page.locator('#authForm')).toBeVisible();
    await expect(page.locator('#bottomNav')).toBeHidden();
    await expect(page.locator('#previewEntryDemo, #previewEntryTest')).toHaveCount(0);
    const result = await page.evaluate(async () => {
      const store = await import('/js/core/store.js');
      const { demoViewer } = await import('/js/cloud/demo-social.js');
      const { cloudConfigured } = await import('/js/cloud/client.js');
      store.savePreviewDemoAccount({id:crypto.randomUUID(),name:'Unexpected'});
      store.emit('gym:preview-tools');
      return {
        profile:store.previewDemoProfile, accounts:store.previewDemoAccounts(), viewer:demoViewer(),
        second:store.secondPreviewPhone, configured:cloudConfigured(), reads:window.demoReads,
        saved:JSON.parse(localStorage['gymTrackerDemoIndex:A']).length,
      };
    });
    expect(result).toEqual({profile:null,accounts:[],viewer:null,second:false,configured:true,reads:[],saved:1});
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#authForm')).toBeVisible();
  });
}

test('Preview rejects unknown profiles and keeps a started demo local across reloads', async ({page,baseURL}) => {
  await page.setViewportSize({width:430,height:840});
  await localShell(page,baseURL);
  await page.goto('/index.html?demo-account=' + demo);
  await expect(page.locator('#authForm')).toBeVisible();
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  const id = new URL(page.url()).searchParams.get('demo-account');
  expect(id).toBeTruthy();
  expect(id).not.toBe(demo);
  await page.reload();
  await expect(page.locator('#bottomNav')).toBeVisible();
  expect(await page.evaluate(async () => {
    const { previewDemoProfile } = await import('/js/core/store.js');
    const { cloudConfigured } = await import('/js/cloud/client.js');
    return [previewDemoProfile?.id, cloudConfigured()];
  })).toEqual([id,false]);
});

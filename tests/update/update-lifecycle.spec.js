import { test as base, expect } from '@playwright/test';
import { build, server, legacy, environment, scopePath, sibling, version, workerReady, manualCheck,
  openOffer, applyOffer, decline, expectRevision } from './fixture.js';

const test = base.extend({
  // Playwright requires an object pattern even when the fixture has no dependencies.
  // eslint-disable-next-line no-empty-pattern
  site: async ({}, use) => {
    const site = await server(build('A'));
    try { await use(site); } finally { await site.close(); }
  },
});

async function open(page, site) {
  await page.goto(site.url);
  await workerReady(page);
  await expectRevision(page, 'A');
}

test('fresh install, scoped offline reopen, and current version has no offer', async ({ page, context, site }) => {
  await open(page, site);
  await manualCheck(page);
  await expect(page.getByText('You have the latest version.', { exact: true })).toBeVisible();
  await expect(page.locator('#updateBanner')).toBeHidden();
  await context.setOffline(true);
  await page.reload();
  await expectRevision(page, 'A');
  await workerReady(page);
  await expect(page.locator('#loadingScreen')).toHaveCount(0);
});

for (const method of ['open', 'match']) {
  test('an online cache ' + method + ' failure falls back once for app files and artwork', async ({ page, context, site }) => {
    await open(page, site);
    // Fault only the active worker, after its verified installation.
    await context.serviceWorkers()[0].evaluate(method => {
      const storage = method === 'open' ? self.caches : Cache.prototype;
      storage[method] = async () => { throw new Error('Cache unavailable'); };
    }, method);
    for (const path of ['js/version.js', 'assets/guide/positions/leg-extension-1.webp']) {
      const status = await page.evaluate(async path => {
        const response = await fetch(path + '?cache-failure', {cache:'no-store'});
        return response.status;
      }, path);
      expect(status).toBe(200);
      expect(site.requests.filter(r => r.path === path && r.query.has('cache-failure'))).toHaveLength(1);
    }
  });
}

test('foreground visibility event checks for a deployment staged while hidden', async ({ page, site }) => {
  await page.clock.install();
  await open(page, site);
  const checks = () => site.requests.filter(r => r.query.has('check')).length;
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const before = checks();
  site.publish(build('B'));
  await page.clock.fastForward(61000);
  expect(checks()).toBe(before);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('#updateBanner')).toBeVisible();
  expect(checks()).toBe(before + 1);
});

test('same installed profile postpones B, detects C, and launches offline with its data', async ({ page, context, site }) => {
  await open(page, site);
  const firstCache = await page.evaluate(async () => (await caches.keys()).find(key => key.includes('@')));
  expect(firstCache).toBeTruthy();
  await page.evaluate(() => {
    localStorage.setItem('test-workout-history', '[{"weight":87.5}]');
    localStorage.setItem('test-pending-meal', '{"savedLocally":true}');
    sessionStorage.setItem('test-session', 'keep');
  });
  const b = build('B');
  site.publish(b);
  await manualCheck(page);
  await openOffer(page);
  await decline(page);
  const checks = site.requests.filter(r => r.query.has('check')).length;
  await page.evaluate(() => {
    for (let i = 0; i < 10; i++) dispatchEvent(new CustomEvent('gym:check-update', { detail: { manual: true } }));
  });
  await expect.poll(() => site.requests.filter(r => r.query.has('check')).length).toBe(checks + 1);
  await expect(page.locator('#updateBanner')).toBeHidden();
  await expectRevision(page, 'A');

  site.publish(build('C', { display: environment === 'production' ? '5.10.0' : version }));
  await manualCheck(page);
  await openOffer(page);
  await applyOffer(page);
  await expectRevision(page, 'C');
  await workerReady(page);
  await expect.poll(() => page.evaluate(async key => (await caches.keys()).includes(key), firstCache)).toBe(false);
  expect(await page.evaluate(() => [localStorage.getItem('test-workout-history'),
    localStorage.getItem('test-pending-meal'), sessionStorage.getItem('test-session')]))
    .toEqual(['[{"weight":87.5}]', '{"savedLocally":true}', 'keep']);
  await manualCheck(page);
  await expect(page.getByText('You have the latest version.', { exact: true })).toBeVisible();
  await expect(page.locator('#updateBanner')).toBeHidden();
  await context.setOffline(true);
  await page.reload();
  await expectRevision(page, 'C');
  site.publish(build('D', { display: environment === 'production' ? '6.0.0' : version }));
  await context.setOffline(false);
  await openOffer(page); // The reconnect event checks without the manual test hook.
  await decline(page);
});

test('a waiting worker that fails to acknowledge activation leaves the app usable', async ({ page, site }) => {
  await open(page, site);
  site.publish(build('B', { ignoresActivation: true }));
  await manualCheck(page);
  await openOffer(page);
  await applyOffer(page);
  await expect(page.locator('#toast').getByText('Could not apply the update. Try again when online.')).toBeVisible();
  await expectRevision(page, 'A');
  expect(await page.evaluate(() => document.body.inert)).toBe(false);
  site.publish(build('C'));
  await manualCheck(page);
  await openOffer(page);
  await applyOffer(page);
  await expectRevision(page, 'C');
});

test('offline, timed-out, missing, malformed and cross-environment metadata preserve startup', async ({ page, context, site }) => {
  await open(page, site);
  await context.setOffline(true);
  await manualCheck(page);
  await expect(page.getByText('Could not check for updates.', { exact: true })).toBeVisible();
  await expect(page.getByText('Could not check for updates.', { exact: true })).not.toBeVisible();
  await context.setOffline(false);
  await manualCheck(page);
  await expect(page.getByText('You have the latest version.', { exact: true })).toBeVisible();
  let mode = 'slow';
  site.override(async ({ path, query }) => {
    if (path !== 'Version' || !query.has('check')) return;
    if (mode === 'slow') {
      await new Promise(resolve => setTimeout(resolve, 8500));
      return { status: 503, body: '' };
    }
    if (mode === 'missing') return { status: 404, body: '' };
    if (mode === 'malformed') return { body: '{not JSON' };
    if (mode === 'wrong-environment') return { body: JSON.stringify(build('bad', {env:sibling}).identity) };
  });
  for (const next of ['slow', 'missing', 'malformed', 'wrong-environment']) {
    mode = next;
    const before = site.requests.filter(r => r.query.has('check')).length;
    await manualCheck(page);
    await expect.poll(() => site.requests.filter(r => r.query.has('check')).length).toBe(before + 1);
    // A second manual call joins the same request while the slow case times out.
    if (mode === 'slow') await manualCheck(page);
    await expect(page.getByText('Could not check for updates.', { exact: true })).toBeVisible();
    await expectRevision(page, 'A');
    await expect(page.locator('#updateBanner')).toBeHidden();
    // Give the latest check its own observable completion before changing modes.
    await expect(page.getByText('Could not check for updates.', { exact: true })).not.toBeVisible();
  }
});

test('another app tab blocks activation and preserves the old shell and that tab’s input', async ({ page, context, site }) => {
  await open(page, site);
  const other = await context.newPage();
  await other.goto(site.url);
  await workerReady(other);
  await other.evaluate(() => { document.querySelector('#session').dataset.unsavedTestNote = 'typed in the other tab'; });
  site.publish(build('B'));
  await page.bringToFront();
  await manualCheck(page);
  await openOffer(page);
  await applyOffer(page);
  await expect(page.getByText('Finish in other Gym Tracker windows, close them, then try again.')).toBeVisible();
  await expectRevision(page, 'A');
  await expectRevision(other, 'A');
  await expect(other.locator('#session')).toHaveAttribute('data-unsaved-test-note', 'typed in the other tab');
  await other.close();
  await openOffer(page);
  await applyOffer(page);
  await expectRevision(page, 'B');
});

test('interrupted and mismatched shell installs keep A, then complete B activates', async ({ page, context, site }) => {
  const a = build('A');
  const b = build('B');
  await open(page, site);
  site.publish(b);
  for (const mode of ['unavailable module', 'old HTML', 'old module']) {
    site.override(({ path }) => {
      if (mode === 'unavailable module' && path === 'js/update-fixture-optional.js') return { status: 503, body: '' };
      if (mode === 'old HTML' && path === 'index.html') return { body: a.file(path) };
      if (mode === 'old module' && path === 'js/version.js') return { body: a.file(path) };
    });
    await manualCheck(page);
    await expect(page.getByText('Could not check for updates.', { exact: true })).toBeVisible();
    await expect(page.locator('#updateBanner')).toBeHidden();
    await expectRevision(page, 'A');
    expect(await page.evaluate(async () => !(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
    await expect(page.getByText('Could not check for updates.', { exact: true })).not.toBeVisible();
  }

  await context.setOffline(true);
  await page.reload();
  await expectRevision(page, 'A');
  site.override(null);
  await context.setOffline(false);
  await manualCheck(page);
  await openOffer(page);
  await applyOffer(page);
  await expectRevision(page, 'B');
});

test('defers manual apply while a workout editor is open or storage reports an unsaved write', async ({ page, site }) => {
  await open(page, site);
  await page.evaluate(async () => {
    document.querySelector('#session').hidden = false;
    document.querySelector('#session').dataset.unsavedTestNote = 'value entered before starting';
    dispatchEvent(new CustomEvent('gym:active-changed'));
    await (await import('./js/native.js')).installLatestUpdate();
  });
  await expect(page.getByText('Finish and save your workout before updating.')).toBeVisible();
  site.publish(build('B'));
  await manualCheck(page);
  await expect(page.locator('#updateBanner')).toBeHidden();
  await expect(page.locator('#session')).toHaveAttribute('data-unsaved-test-note', 'value entered before starting');
  await page.evaluate(async () => {
    document.querySelector('#session').hidden = true;
    dispatchEvent(new CustomEvent('gym:storage-error', { detail: { key: 'gymDrafts' } }));
    await (await import('./js/native.js')).installLatestUpdate();
  });
  await expect(page.getByText('Finish and save your workout before updating.')).toBeVisible();
  await expectRevision(page, 'A');
});

test('republishing the current build while another waits preserves its verified cache', async ({ page, context, site }) => {
  const a = build('A');
  await open(page, site);
  site.publish(build('B'));
  await manualCheck(page);
  await expect(page.locator('#updateBanner')).toBeVisible();
  site.publish(a);
  site.override(({ path }) => path === 'js/version.js' ? { status: 503, body: '' } : null);
  await manualCheck(page);
  await expect(page.getByText('You have the latest version.', { exact: true })).toBeVisible();
  await expect(page.locator('#updateBanner')).toBeHidden();
  const start = site.requests.filter(r => r.query.get('install') === a.identity.build).length;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await expect.poll(() => site.requests.filter(r => r.query.get('install') === a.identity.build).length).toBe(start + 1);
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).installing?.state || 'settled')).toBe('settled');
  await context.setOffline(true);
  await page.reload();
  await expectRevision(page, 'A');
});

test('production and preview share an origin without replacing the other environment’s cache', async ({ page, context, site }) => {
  await open(page, site);
  const siblingScope = sibling === 'preview' ? '/gymapptest2-preview/' : '/gymapptest2/';
  const second = build('S', { env: sibling });
  site.publish(second, siblingScope);
  const other = await context.newPage();
  await other.goto(site.origin + siblingScope);
  await workerReady(other);
  await expectRevision(other, 'S');
  const siblingKey = await other.evaluate(async build => (await caches.keys()).find(key => key.includes(build)), second.identity.build);
  expect(siblingKey).toBeTruthy();
  await page.bringToFront();
  const b = build('B');
  site.publish(b);
  await manualCheck(page);
  await openOffer(page);
  await applyOffer(page);
  await expectRevision(page, 'B');
  expect(await page.evaluate(async key => (await caches.keys()).includes(key), siblingKey)).toBe(true);
  await context.setOffline(true);
  await other.reload();
  await expectRevision(other, 'S');
  expect(await other.evaluate(async () => (await navigator.serviceWorker.getRegistration()).scope))
    .toBe(site.origin + siblingScope);
});

test('production older published display version receives no upgrade offer', async ({ page, site }) => {
  test.skip(environment !== 'production', 'Preview intentionally offers the published preview build across display versions.');
  await open(page, site);
  site.publish(build('older', { display: '5.5.10' }));
  await manualCheck(page);
  await expect(page.getByText('You have the latest version.', { exact: true })).toBeVisible();
  await expect(page.locator('#updateBanner')).toBeHidden();
  await expectRevision(page, 'A');
});

test('legacy installed worker upgrades through recovery without deleting stored data', async ({ page, context, site }) => {
  const root = process.env.GYM_UPDATE_LEGACY_REPO;
  test.skip(!root, 'Set GYM_UPDATE_LEGACY_REPO to an unmodified snapshot of the prior deployed repo.');
  site.publish(legacy(root));
  await page.goto(site.url);
  await page.evaluate(async () => navigator.serviceWorker.register((await import('./js/core/dom.js')).scriptURL('sw.js'), {
    scope: './', updateViaCache: 'none',
  }));
  await workerReady(page);
  const prefix = environment === 'preview' ? 'preview-tracker-' : 'tracker-';
  const suffix = '@' + encodeURIComponent(scopePath);
  const shellKeys = () => page.evaluate(async prefix => (await caches.keys()).filter(key => key.startsWith(prefix)), prefix);
  const installed = await shellKeys();
  expect(installed).toHaveLength(1);
  const [old] = installed;
  await page.evaluate(() => localStorage.setItem('test-user-data', 'untouched'));
  const next = build('B');
  site.publish(next);

  // The legacy protocol also had a hidden-page caller. A waiting replacement
  // must not take over just because that legacy caller sends skip-waiting.
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  const waiting = () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  await expect.poll(waiting).toBe(true);
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting.postMessage('skip-waiting'));
  await expect.poll(waiting).toBe(true);

  const recovery = environment === 'preview' ? 'refresh-preview.html' : 'refresh-app.html';
  // This navigation explicitly leaves the old app. Chromium can now either
  // activate naturally or allow the recovery UI to request activation.
  await page.goto(site.url + recovery);
  await page.getByRole('button', { name: 'Check and refresh' }).click();
  async function checkRecoveredApp() {
    await expect(page.locator('meta[name=test-revision]')).toHaveAttribute('content', 'B');
    const app = environment === 'preview' ? await (await page.locator('iframe').elementHandle()).contentFrame() : page;
    await expectRevision(app, 'B');
    await workerReady(app);
    await expect(app.locator('#loadingScreen')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('test-user-data'))).toBe('untouched');
  }
  await checkRecoveredApp();
  // Only a shell explicitly owned by this scope may be removed. Earlier
  // unscoped caches can belong to another installation on the same origin.
  const current = prefix + next.identity.version + '-' + next.identity.build + suffix;
  await expect.poll(shellKeys).toEqual(old.endsWith(suffix) ? [current] : [old, current]);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).scope)).toBe(site.origin + scopePath);
  await context.setOffline(true);
  await page.reload();
  await checkRecoveredApp();
});

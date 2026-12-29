import { test, expect } from '@playwright/test';
import { build, server, workerReady } from './fixture.js';

test('closed Preview receives social alerts, replaces retries and clears on logout', async ({ context, page }) => {
  const site = await server(build('closed-push'));
  try {
    await context.grantPermissions(['notifications'], { origin: site.origin });
    // CDP drives the browser's push service without registering a real user.
    const empty = await context.newPage();
    const cdp = await context.newCDPSession(empty);
    let registrationId;
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const current = registrations.find(r => r.scopeURL === site.url && !r.isDeleted);
      if (current) registrationId = current.registrationId;
    });
    await cdp.send('ServiceWorker.enable');
    await page.goto(site.url);
    await workerReady(page);
    await expect.poll(() => registrationId).toBeTruthy();
    await page.close();
    expect(context.pages().map(p => p.url())).toEqual(['about:blank']);
    const recipientId = 'c30161cf-2302-409f-958c-4a1ac22d8017';
    const requestId = 'a30161cf-2302-409f-958c-4a1ac22d8017';
    const dateId = 'b30161cf-2302-409f-958c-4a1ac22d8017';
    const send = data => cdp.send('ServiceWorker.deliverPushMessage', {
      origin: site.origin, registrationId, data: JSON.stringify({ ...data, recipientId }),
    });
    const read = () => context.serviceWorkers()[0].evaluate(async () =>
      (await self.registration.getNotifications()).map(n => ({ title: n.title, tag: n.tag, data: n.data, icon: n.icon })));
    const request = { target: 'requests', requestId, title: 'Sam', body: 'Sent you a friend request', icon: 'https://example.org/unsafe' };
    await send(request);
    await expect.poll(read).toEqual([{ title: 'Sam', tag: 'gym-preview-requests-' + requestId, icon: site.url + 'icon-192.png',
      data: { target: 'requests', requestId, recipientId } }]);
    await send({ ...request, title: 'Sam Lee' });
    // CDP returns after enqueueing. Wait until Chrome has replaced the first
    // notification before delivering a separate event through the simulator.
    await expect.poll(async () => (await read()).map(n => n.title)).toEqual(['Sam Lee']);
    await send({ target: 'dates', dateId, title: 'Taylor', body: 'Invited you to the gym' });
    await expect.poll(async () => (await read()).map(n => n.title).sort()).toEqual(['Sam Lee', 'Taylor']);
    expect(context.pages()).toHaveLength(1);
    const primary = await context.newPage();
    await primary.goto(site.url);
    await workerReady(primary);
    await primary.evaluate(() => navigator.serviceWorker.controller.postMessage({ type: 'gym:clear-alerts' }));
    await expect.poll(read).toEqual([]);
  } finally { await site.close(); }
});

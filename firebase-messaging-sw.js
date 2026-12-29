// Imported synchronously at worker startup, including when there are no open tabs.
(() => {
  const base = new URL('./', self.registration.scope);
  const fallback = new URL('icon-192.png', base).href;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const fields = new Map([['dates', 'dateId'], ['requests', 'requestId'], ['updates', 'announcementId']]);
  const prefix = 'gym-preview-';

  function primary(client) {
    const url = new URL(client.url);
    return url.origin === base.origin && ['', 'index.html', 'phone-app.html', 'phone.html'].some(file => url.pathname === base.pathname + file)
      && !url.searchParams.has('demo-account') && url.searchParams.get('preview-phone') !== 'b';
  }

  self.addEventListener('push', event => {
    let push;
    try { push = event.data?.json(); } catch { return; }
    const field = fields.get(push?.target);
    if (!field || !uuid.test(push[field]) || !uuid.test(push.recipientId)) return;
    const icon = typeof push.icon === 'string' && push.icon.startsWith('https://okllgncansrwqabmxhlc.supabase.co/functions/v1/preview-push?avatar=')
      ? push.icon : fallback;
    const tag = prefix + push.target + '-' + push[field];
    const data = { target: push.target, [field]: push[field], recipientId: push.recipientId };
    event.waitUntil(self.registration.showNotification(String(push.title || 'Gym Tracker').slice(0, 80), {
      body: String(push.body || '').slice(0, 200), icon, tag, data, renotify: false,
    }));
  });

  async function openTarget(data) {
    const { target, recipientId } = data;
    const message = { type: 'gym:open-' + target, recipientId };
    const field = fields.get(target);
    if (target !== 'updates') message[field] = data[field];
    const windows = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(primary);
    const client = windows.find(c => new URL(c.url).pathname !== base.pathname + 'phone.html') || windows[0];
    if (client) {
      try {
        client.postMessage(message);
        await client.focus().catch(() => {});
        return;
      } catch { /* The tab closed between enumeration and delivery. */ }
    }
    const url = new URL('phone.html', base);
    url.searchParams.set('open', target);
    url.searchParams.set('recipientId', recipientId);
    if (target !== 'updates') url.searchParams.set(field, data[field]);
    await self.clients.openWindow(url.href);
  }

  self.addEventListener('notificationclick', event => {
    const { tag, data } = event.notification;
    const field = fields.get(data?.target);
    if (!tag?.startsWith(prefix) || !field || !uuid.test(data[field]) || !uuid.test(data.recipientId)) return;
    event.notification.close();
    event.waitUntil(openTarget(data));
  });

  self.addEventListener('message', event => {
    if (event.data?.type !== 'gym:clear-alerts' || !event.source?.url || !primary(event.source)) return;
    event.waitUntil(self.registration.getNotifications().then(alerts => {
      for (const alert of alerts) if (alert.tag.startsWith(prefix)) alert.close();
    }));
  });
})();

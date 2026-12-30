// Imported synchronously at worker startup, including when there are no open tabs.
(() => {
  const base = new URL('./', self.registration.scope);
  const fallback = new URL('icon-192.png', base).href;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const fields = new Map([['dates', 'dateId'], ['requests', 'requestId'], ['friends', 'friendId'], ['updates', 'announcementId']]);
  const prefix = 'gym-preview-';
  const sender = 'https://okllgncansrwqabmxhlc.supabase.co/functions/v1/preview-push';

  async function notificationIcon(push) {
    if (typeof push.icon === 'string' && push.icon.startsWith(sender + '?avatar=')) return push.icon;
    if (!push.friendPhoto || !['dates', 'friends'].includes(push.target)) return fallback;
    try {
      const subscription = await self.registration.pushManager.getSubscription();
      if (!subscription) return fallback;
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(new URL(subscription.endpoint).href));
      const phone = btoa(String.fromCharCode(...new Uint8Array(digest)));
      // Private grants stay out of URLs, notification metadata and the app cache.
      const event = push.acceptanceId ? { acceptance: push.acceptanceId } : { date: push.dateId };
      const response = await fetch(sender + '?friend-photo=1', {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
        body: JSON.stringify({ ...push.friendPhoto, phone, recipient: push.recipientId, ...event }),
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) return fallback;
      const image = await response.text();
      if (image.length <= 100000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)) return image;
    } catch { /* A missing picture must never suppress the invitation. */ }
    return fallback;
  }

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
    if (push.acceptanceId != null && (!uuid.test(push.acceptanceId) || !['friends','dates'].includes(push.target))) return;
    const tag = prefix + (push.acceptanceId ? 'accepted-' + push.acceptanceId : push.target + '-' + push[field]);
    const data = { target: push.target, [field]: push[field], recipientId: push.recipientId };
    event.waitUntil(notificationIcon(push).then(icon => self.registration.showNotification(String(push.title || 'Gym Tracker').slice(0, 80), {
      body: String(push.body || '').slice(0, 200), icon, tag, data, renotify: false,
    })));
  });

  async function openTarget(data) {
    const { target, recipientId } = data;
    const message = { type: 'gym:open-' + target, recipientId };
    const field = target === 'recap' ? 'period' : fields.get(target);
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
    // Local reminders only. Remote pushes still use the UUID allowlist above.
    const recap = data?.target === 'recap' && typeof data.period === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(data.period) && tag === prefix + 'recap-' + data.period;
    if (!tag?.startsWith(prefix) || (!recap && (!field || !uuid.test(data[field]))) || !uuid.test(data.recipientId)) return;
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

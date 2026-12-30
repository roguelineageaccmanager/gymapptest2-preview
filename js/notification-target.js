// Notification clicks can only open an existing view. Never interpret a push
// payload as a URL, a query selector or permission to respond to an invitation.
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const views = new Map([['dates', 'dateId'], ['requests', 'requestId'], ['friends', 'friendId'], ['updates', null], ['recap', null]]);
const fields = ['open', 'dateId', 'requestId', 'friendId', 'recipientId'];

export function notificationTarget(data) {
  const open = [...views.keys()].find(view => data?.type === 'gym:open-' + view);
  if (!open) return null;
  const target = { open };
  if (open === 'recap') {
    if (!data.recipientId || typeof data.period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.period)) return null;
    target.period = data.period;
  }
  for (const key of ['recipientId', views.get(open)]) {
    if (!key || data[key] == null) continue;
    if (typeof data[key] !== 'string' || !uuid.test(data[key])) return null;
    target[key] = data[key].toLowerCase();
  }
  return target;
}

// Remove one-shot parameters on both the preview wrapper and the app. Keep
// sign-in callbacks, the selected phone and the preview build unchanged.
export function takeNotificationTarget() {
  const url = new URL(location.href);
  const open = url.searchParams.get('open');
  if (!views.has(open)) return null;
  const target = notificationTarget({
    type: 'gym:open-' + open,
    period: url.searchParams.get('period'),
    dateId: url.searchParams.get('dateId'),
    requestId: url.searchParams.get('requestId'),
    friendId: url.searchParams.get('friendId'),
    recipientId: url.searchParams.get('recipientId'),
  });
  for (const field of fields) url.searchParams.delete(field);
  if (open === 'recap') url.searchParams.delete('period');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return target;
}

export function watchNotificationTaps(handle) {
  const workers = ['sw.js', 'firebase-messaging-sw.js'].map(file => new URL(file, location.href).pathname);
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.source) {
      if (!event.source.scriptURL) return;
      const source = new URL(event.source.scriptURL);
      if (source.origin !== location.origin || !workers.includes(source.pathname)) return;
    }
    const target = notificationTarget(event.data);
    if (target) handle(target);
  });
}

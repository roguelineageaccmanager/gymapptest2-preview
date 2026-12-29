import { gymDatePayload, updatePayload } from '../chat-push/fcm.mjs';

const key = /^[a-zA-Z0-9_-]+$/;
export function subscriptionFor(token) {
  // Subscriptions are supplied by the device. Never post to an arbitrary URL,
  // follow a redirect or forward any database credentials to a push provider.
  if (typeof token !== 'string' || token.length > 4096 || !token.startsWith('wp1_')) return null;
  try {
    const { endpoint, keys } = JSON.parse(atob(token.slice(4).replaceAll('-', '+').replaceAll('_', '/')));
    if (typeof endpoint !== 'string' || typeof keys?.auth !== 'string' || typeof keys.p256dh !== 'string'
      || keys.auth.length !== 22 || !key.test(keys.auth) || keys.p256dh.length !== 87 || !key.test(keys.p256dh)) return null;
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || url.pathname === '/') return null;
    const host = url.hostname;
    const allowed = (host === 'fcm.googleapis.com' && /^\/(fcm\/send|wp)\/.+/.test(url.pathname))
      || host.endsWith('.push.services.mozilla.com') || host.endsWith('.push.apple.com') || host.endsWith('.notify.windows.com');
    if (!allowed) return null;
    return { endpoint: url.href, keys: { auth: keys.auth, p256dh: keys.p256dh }, expirationTime: null };
  } catch { return null; }
}

const plain = value => String(value || '').trim().replace(/^@+\s*/, '').slice(0, 40);
export function payloadFor(row, recipientId, icon = '', now = Date.now()) {
  if (row.acceptance_id) return {
    acceptanceId: row.acceptance_id, recipientId, icon,
    title: plain(row.display_name) || plain(row.username) || 'A friend',
    ...(row.date_id
      ? { target: 'dates', dateId: row.date_id, body: 'Accepted your gym invite' }
      : { target: 'friends', friendId: row.sender_id, body: 'Accepted your friend request' }),
  };
  if (row.request_id) return {
    target: 'requests', requestId: row.request_id, recipientId, icon,
    title: plain(row.display_name) || plain(row.username) || 'Someone',
    body: 'Sent you a friend request',
  };
  const { message } = row.date_id ? gymDatePayload(row, '', now) : updatePayload(row, '');
  return { ...message.data, ...message.notification, recipientId, icon };
}

export async function deliver(device, row, icon, build, send) {
  if (!device.preview) return 'skip';
  const subscription = subscriptionFor(device.token);
  if (!subscription) return 'skip';
  const data = payloadFor(row, device.recipient_id, icon);
  const topic = (row.acceptance_id || row.request_id || row.date_id || row.announcement_id).replaceAll('-', '');
  const options = { topic, ttl: row.date_id ? 1800 : 86400, urgency: row.announcement_id ? 'normal' : 'high' };
  try {
    const payload = await build({ data, options }, subscription);
    const response = await send(subscription.endpoint, { ...payload, redirect: 'error', signal: AbortSignal.timeout(8000) });
    await response.body?.cancel();
    if (response.ok) return 'sent';
    if (response.status === 404 || response.status === 410) return 'expired';
    if (response.status === 400 || response.status === 413) return 'skip';
  } catch { /* Leave the lease to retry a transient failure. */ }
  return 'retry';
}

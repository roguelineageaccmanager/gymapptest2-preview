import { buildPushPayload } from 'npm:@block65/webcrypto-web-push@2.0.0';
import { avatarIdentity, avatarLink } from '../chat-push/avatar.mjs';
import { deliver } from './delivery.mjs';
import { friendPhotoGrant, readFriendPhoto } from './friend-photo.mjs';

const project = 'https://okllgncansrwqabmxhlc.supabase.co';
const env = (key: string) => Deno.env.get(key) || '';
const webhook = env('PREVIEW_PUSH_WEBHOOK');
const vapid = {
  subject: 'https://roguelineageaccmanager.github.io/gymapptest2-preview/',
  publicKey: env('PREVIEW_VAPID_PUBLIC'), privateKey: env('PREVIEW_VAPID_PRIVATE'),
};
async function authorized(value: string | null) {
  if (!value || webhook.length < 32) return false;
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(value), digest(webhook)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}
async function database(route: string, method = 'GET', body?: object) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetch(project + '/rest/v1/' + route, {
    method, redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Queue unavailable');
  if (method === 'GET' || method === 'POST') return response.json();
  await response.body?.cancel();
}

async function photo(url: URL) {
  const id = await avatarIdentity(url, webhook);
  if (!id) return new Response(null, { status: 403 });
  const profiles = await database('profiles?id=eq.' + id + '&public_profile=is.true&select=id');
  if (!profiles.length) return new Response(null, { status: 404 });
  const rows = await database('profile_pictures?user_id=eq.' + id + '&select=image_data');
  const image = rows[0]?.image_data;
  if (typeof image !== 'string' || image.length > 100000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)) {
    return new Response(null, { status: 404 });
  }
  return new Response(Uint8Array.from(atob(image.split(',')[1]), c => c.charCodeAt(0)), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff' },
  });
}

type Device = { id: string, token: string, recipient_id: string, preview: boolean };
type Job = {
  request_id?: string, date_id?: string, announcement_id?: string, device_id?: string, acceptance_id?: string,
  sender_id?: string, public_profile?: boolean, devices: Device[],
};

// The only data source for a send is the service-role queue, never an HTTP body.
async function processBatch() {
  const claim = (name: string, batch_size: number) => database('rpc/claim_' + name + '_pushes', 'POST', { batch_size });
  const [requests, dates, updates, acceptances] = await Promise.all([
    claim('friend_request', 20), claim('gym_date', 10), claim('announcement', 5), claim('acceptance', 20),
  ]);
  const jobs: Job[] = [];
  // Both of these queues lease one row per receiving installation. Each
  // acceptance has its own ID so separate guests never replace one another.
  for (const row of [...requests, ...acceptances.map(row => ({ ...row, acceptance_id: row.id }))]) jobs.push({ ...row, devices: [
    { id: row.device_id, token: row.token, recipient_id: row.recipient_id, preview: true },
  ] });
  if (dates.length) {
    const ids = dates.map((row: Job) => row.date_id).join(',');
    const hosts = await database('gym_dates?id=in.(' + ids + ')&select=id,host_id,invite_only,host:profiles!gym_dates_host_id_fkey(display_name,public_profile)');
    for (const row of dates) {
      const host = hosts.find((d: {id: string}) => d.id === row.date_id);
      jobs.push({ ...row, sender_id: host?.host_id, invite_only: host?.invite_only, ...host?.host });
    }
  }
  jobs.push(...updates);
  const ids = [...new Set(jobs.filter(j => j.public_profile && j.sender_id).map(j => j.sender_id))];
  const photos = ids.length ? await database('profile_pictures?user_id=in.(' + ids.join(',') + ')&select=user_id') : [];
  const visible = new Set(photos.map((p: {user_id: string}) => p.user_id));
  const counts = { sent: 0, expired: 0, retry: 0, skip: 0 };
  for (const job of jobs) {
    const icon = job.public_profile && visible.has(job.sender_id)
      ? await avatarLink(project + '/functions/v1/preview-push', job.sender_id, webhook) : '';
    let retry = false;
    const devices = job.devices.filter(d => d.preview);
    for (let i = 0; i < devices.length; i += 8) {
      await Promise.all(devices.slice(i, i + 8).map(async device => {
        const result = await deliver(device, job, icon, async (message, sub) => {
          const grant = await friendPhotoGrant(job, device, sub.endpoint, webhook);
          if (grant) message.data.friendPhoto = grant;
          return buildPushPayload(message, sub, vapid);
        }, fetch);
        counts[result]++;
        if (result === 'retry') retry = true;
        if (result === 'expired') await database('chat_push_devices?id=eq.' + device.id + '&token=eq.' + encodeURIComponent(device.token), 'DELETE');
      }));
    }
    if (retry) continue;
    const route = job.acceptance_id ? 'acceptance_push_queue?id=eq.' + job.acceptance_id
      : job.request_id ? 'friend_request_push_queue?request_id=eq.' + job.request_id + '&device_id=eq.' + job.device_id
      : job.date_id ? 'gym_date_push_queue?date_id=eq.' + job.date_id : 'announcement_push_queue?announcement_id=eq.' + job.announcement_id;
    await database(route, 'PATCH', { delivered_at: new Date().toISOString() });
  }
  return counts;
}

async function health() {
  // Exercise the runtime's actual VAPID + payload implementation with a throwaway
  // receiver. No message is sent and no queue entry is claimed by this probe.
  const test = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const p256dh = encode(new Uint8Array(await crypto.subtle.exportKey('raw', test.publicKey)));
  const auth = encode(crypto.getRandomValues(new Uint8Array(16)));
  const request = await buildPushPayload({ data: 'health' }, {
    endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh, auth }, expirationTime: null,
  }, vapid);
  if (!request.body) throw new Error('Web Push unavailable');
  await database('friend_request_push_queue?select=request_id&limit=0');
  await database('acceptance_push_queue?select=id&limit=0');
  return { ready: true, publicKey: vapid.publicKey };
}

Deno.serve(async request => {
  if (env('SUPABASE_URL') !== project || webhook.length < 32) return new Response(null, { status: 503 });
  const url = new URL(request.url);
  try {
    if (request.method === 'GET' && url.searchParams.has('avatar')) return await photo(url);
    if (request.method === 'POST' && url.searchParams.has('friend-photo')) {
      const input = await request.json().catch(() => null);
      const image = await readFriendPhoto(input, webhook, database);
      return new Response(image, { status: image ? 200 : 404, headers: {
        'Access-Control-Allow-Origin': 'https://roguelineageaccmanager.github.io',
        'Cache-Control': 'private, no-store', 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff',
      } });
    }
    if (request.method !== 'POST' || !await authorized(request.headers.get('x-gym-push-key'))) return new Response(null, { status: 401 });
    return Response.json(url.searchParams.get('health') === '1' ? await health() : await processBatch());
  } catch {
    return Response.json({ error: 'Notification sender unavailable' }, { status: 503 });
  }
});

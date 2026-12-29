export function messagePayload(row, token, avatar = '') {
  if (!row || !/^[0-9a-f-]{36}$/i.test(row.message_id) || typeof token !== 'string') throw new Error('Invalid queued notification');
  const image=/^https:\/\/[a-z]+\.supabase\.co\/functions\/v1\/chat-push\?avatar=/.test(avatar)?avatar:'';
  return { message: { token, notification: { title: row.display_name?String(row.display_name).slice(0,80):'@' + String(row.username).slice(0, 20), body: String(row.body).slice(0, 160),...(image?{image}:{}) },
    data: { target: 'chat', messageId: row.message_id },
    android: { priority: 'HIGH', ttl: '86400s', collapse_key: 'gym_chat', notification: { channel_id: 'gym_chat_messages_v1', tag: 'gym-chat-' + row.message_id, icon: 'ic_workout_notification', sound: 'default', visibility: 'PRIVATE',...(image?{image}:{}) } },
    webpush: { headers: { TTL: '86400', Urgency: 'high' }, notification: { tag: 'gym-chat-' + row.message_id, icon: image||'https://roguelineageaccmanager.github.io/gymapptest2/icon-192.png' }, fcm_options: { link: 'https://roguelineageaccmanager.github.io/gymapptest2/?open=chat' } },
  } };
}
export function invalidDeviceFailure(failure) {
  const details = failure?.error?.details || [];
  return details.some(detail => detail.errorCode === 'UNREGISTERED') ||
    (failure?.error?.status === 'INVALID_ARGUMENT' && /registration token is not (?:a )?valid|not a valid FCM registration token/i.test(failure?.error?.message || ''));
}
const base64url = value => btoa(String.fromCharCode(...new Uint8Array(value))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
export async function firebaseAccessToken(service, request = fetch, now = Date.now()) {
  if (!/^[a-z0-9-]+$/.test(service.project_id || '') || !/^[^\s]+@[^\s]+\.iam\.gserviceaccount\.com$/.test(service.client_email || '') || !service.private_key?.includes('BEGIN PRIVATE KEY')) throw new Error('Firebase sender is not configured');
  const encoder = new TextEncoder(), time = Math.floor(now / 1000);
  const encoded = value => base64url(encoder.encode(JSON.stringify(value)));
  const unsigned = encoded({ alg: 'RS256', typ: 'JWT' }) + '.' + encoded({ iss: service.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: time, exp: time + 3600 });
  const bytes = Uint8Array.from(atob(service.private_key.replace(/-----[^-]+-----|\s/g, '')), char => char.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', bytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned));
  const response = await request('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + base64url(signature) }), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Firebase sender authentication failed');
  const result = await response.json();
  if (typeof result.access_token !== 'string') throw new Error('Firebase sender authentication failed');
  return result.access_token;
}

// An app update post: opens the app on Announcements → Updates.
export function updatePayload(row, token) {
  if (!row || !/^[0-9a-f-]{36}$/i.test(row.announcement_id) || typeof token !== 'string') throw new Error('Invalid queued update');
  const version = /^\d{1,3}(\.\d{1,3}){1,2}$/.test(row.version || '') ? row.version : '';
  const title = version ? 'Gym Tracker ' + version + ' is out' : 'New Gym Tracker update';
  const body = String(row.title || 'Tap to see what’s new').slice(0, 120);
  return { message: { token, notification: { title, body },
    data: { target: 'updates', announcementId: row.announcement_id },
    android: { priority: 'NORMAL', ttl: '604800s', collapse_key: 'gym_updates', notification: { channel_id: 'gym_app_updates', tag: 'gym-update', icon: 'ic_workout_notification', visibility: 'PUBLIC' } },
    webpush: { headers: { TTL: '604800', Urgency: 'normal' }, notification: { tag: 'gym-update', icon: 'https://roguelineageaccmanager.github.io/gymapptest2/icon-192.png' }, fcm_options: { link: 'https://roguelineageaccmanager.github.io/gymapptest2/?open=updates' } },
  } };
}

// A friend's gym date. Times are relative ("in 45 min"), so no time zone is needed.
export function gymDatePayload(row, token, now = Date.now(), avatar = '') {
  if (!row || !/^[0-9a-f-]{36}$/i.test(row.date_id) || typeof token !== 'string') throw new Error('Invalid queued gym date');
  const minutes = Math.round((Date.parse(row.starts_at) - now) / 60000);
  const when = minutes <= 5 ? 'now' : minutes < 60 ? 'in ' + minutes + ' min' : minutes < 20 * 60 ? 'in ' + Math.round(minutes / 60) + ' h' : minutes < 44 * 60 ? 'tomorrow' : 'in ' + Math.round(minutes / 1440) + ' days';
  const image = /^https:\/\/[a-z]+\.supabase\.co\/functions\/v1\/chat-push\?avatar=/.test(avatar) ? avatar : '';
  const plain = value => String(value || '').trim().replace(/^@+\s*/, '').slice(0,40);
  const title = plain(row.display_name) || plain(row.host_username) || 'A friend';
  const invitation = row.invite_only ? 'Invited you to the gym ' + when : when === 'now' ? 'At the gym now' : 'Going to the gym ' + when;
  const body = [invitation, String(row.gym || '').slice(0, 60), String(row.workout || '').slice(0, 40), 'Tap to join'].filter(Boolean).join(' · ');
  return { message: { token, notification: { title, body, ...(image ? {image} : {}) },
    data: { target: 'dates', dateId: row.date_id },
    android: { priority: 'HIGH', ttl: '21600s', collapse_key: 'gym_dates', notification: { channel_id: 'gym_dates', tag: 'gym-date-' + row.date_id, icon: 'ic_workout_notification', sound: 'default', visibility: 'PRIVATE', ...(image ? {image} : {}) } },
    webpush: { headers: { TTL: '21600', Urgency: 'high' }, notification: { tag: 'gym-date-' + row.date_id, icon: image || 'https://roguelineageaccmanager.github.io/gymapptest2/icon-192.png' }, fcm_options: { link: 'https://roguelineageaccmanager.github.io/gymapptest2/?open=dates' } },
  } };
}

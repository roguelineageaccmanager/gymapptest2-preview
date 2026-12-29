import { avatarProof, verifyAvatarProof } from '../chat-push/avatar.mjs';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const audience = (device, recipient, eventId, phone, accepted) =>
  [accepted ? 'preview-acceptance-photo' : 'preview-date-photo',device,recipient,eventId,phone].join('|');

// Only the encrypted payload carries this grant. The worker must also supply
// the fingerprint from its own subscription, which is not part of the grant.
export async function friendPhotoGrant(job, device, endpoint, secret, now = Date.now()) {
  const eventId = job.acceptance_id || job.date_id;
  if (!eventId || !job.sender_id || job.public_profile !== false || !device.preview) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  const phone = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const scope = audience(device.id, device.recipient_id, eventId, phone, !!job.acceptance_id);
  return { installation: device.id, ...await avatarProof(job.sender_id, secret, now, scope) };
}

export async function readFriendPhoto(input, secret, database, now = Date.now()) {
  const { installation, recipient, date, acceptance, phone, avatar } = input || {};
  if (!!date === !!acceptance) return null;
  const eventId = acceptance || date;
  if (![installation, recipient, eventId, avatar].every(v => typeof v === 'string' && uuid.test(v))
      || typeof phone !== 'string' || !/^[a-zA-Z0-9+/]{43}=$/.test(phone)) return null;
  const scope = audience(installation, recipient, eventId, phone, !!acceptance);
  const sender = await verifyAvatarProof(input, secret, now, scope);
  if (!sender) return null;
  const image = acceptance
    ? await database('rpc/preview_acceptance_push_photo', 'POST', { sender, recipient, installation, acceptance })
    : await database('rpc/preview_friend_push_photo', 'POST', { sender, recipient, installation, gym_date: date });
  return typeof image === 'string' && image.length <= 100000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image) ? image : null;
}

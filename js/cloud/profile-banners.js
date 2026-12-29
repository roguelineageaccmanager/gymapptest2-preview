import { supabase, requestProfileBanners, requestRankDetails } from './client.js';
import { account } from './sync.js';
import { memberSummaries } from './social.js';
import { emit } from '../core/store.js';
import { isHex } from '../domain/theme.js';

let owner = null;
let revision = 0;
const banners = new Map();
const stamps = new Map(); // user id -> updated_at of the banner we hold
export const validBannerImage = value => typeof value === 'string' && value.length <= 180000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value);
export function cleanBanner(value) {
  return value && isHex(value.color) && (value.image_data == null || validBannerImage(value.image_data))
    && (value.avatar_color == null || isHex(value.avatar_color))
    ? { color: value.color.toLowerCase(), image_data: value.image_data || null, avatar_color: value.avatar_color?.toLowerCase() || null } : null;
}
function reset() {
  const id = account.user?.id || null;
  if (owner !== id) { owner = id; banners.clear(); stamps.clear(); revision++; }
  return id;
}
export function profileBanner(id) { reset(); return banners.get(id) || null; }
async function sessionFor(id) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !account.ready || data.session?.user.id !== id || account.user?.id !== id) throw new Error('The account changed. Try again.');
  return data.session;
}
export async function loadProfileBanners(ids) {
  const id = reset();
  if (!id || !supabase || !account.ready) return;
  const wanted = [...new Set([id, ...ids])].filter(x => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 100);
  const started = revision;
  try {
    // Ask only when each banner last changed; download images just for the ones that did.
    const session = await sessionFor(id);
    const times = await requestProfileBanners(session, wanted, undefined, 'user_id,updated_at');
    if (account.user?.id !== id || started !== revision) return;
    const latest = new Map(times.map(row => [row.user_id, row.updated_at]));
    const changed = wanted.filter(key => latest.has(key) && (!latest.get(key) || !stamps.has(key) || stamps.get(key) !== latest.get(key)));
    let dirty = false;
    for (const key of wanted) if (!latest.has(key) && banners.has(key)) { banners.delete(key); stamps.delete(key); dirty = true; }
    if (changed.length) {
      const rows = await requestProfileBanners(session, changed);
      if (account.user?.id !== id || started !== revision) return;
      changed.forEach(key => { banners.delete(key); stamps.delete(key); });
      for (const row of rows) { const banner = cleanBanner(row); if (banner) { banners.set(row.user_id, banner); stamps.set(row.user_id, row.updated_at); } }
      dirty = true;
    }
    if (dirty) emit('gym:banners');
  } catch { /* Keep the default banner when offline or on an older server. */ }
}
export async function saveProfileBanner(banner, expectedUser) {
  const id = reset(), safe = banner === null ? null : cleanBanner(banner);
  if (!id || id !== expectedUser || (banner !== null && !safe)) throw new Error('Choose a valid banner for this account.');
  await requestProfileBanners(await sessionFor(id), null, safe);
  if (account.user?.id !== id) return;
  revision++;
  if (safe) banners.set(id, safe); else banners.delete(id);
  stamps.delete(id); // the server's new time is unknown, so the next load re-reads it
  emit('gym:banners');
}
export async function loadMemberProfile(userId) {
  const id = reset();
  if (!id || !/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('This profile is unavailable.');
  const session = await sessionFor(id);
  const { data:rows, error } = await memberSummaries([userId],session);
  if (account.user?.id !== id) throw new Error('The account changed.');
  if (error) throw new Error('Could not load this profile. Try again.');
  const row = rows.find(row => row.user_id === userId);
  if (!row) return null;
  // The leaderboard table enforces friend access and score-sharing. A
  // workout count in the legacy summary is not an access check.
  const details = await requestRankDetails(session, userId).catch(() => ({ rank_details_failed: true }));
  if (account.user?.id !== id) throw new Error('The account changed.');
  return { ...row, ...details };
}
export async function prepareBannerImage(file) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Choose a JPEG, PNG or WebP under 10 MB.');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 256;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 768, 256);
    const scale = Math.max(768 / bitmap.width, 256 / bitmap.height);
    const width = 768 / scale, height = 256 / scale;
    ctx.drawImage(bitmap, (bitmap.width - width) / 2, (bitmap.height - height) / 2, width, height, 0, 0, 768, 256);
    for (const quality of [0.82, 0.65, 0.45]) {
      const result = canvas.toDataURL('image/jpeg', quality);
      if (validBannerImage(result)) return result;
    }
    throw new Error('This image could not be resized. Try another one.');
  } finally { bitmap.close(); }
}

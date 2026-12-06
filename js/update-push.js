// Phone notifications when a new app update is posted (Settings → App update
// notifications). The phone registers its Firebase token with the server; the
// sender then notifies it for every post in Announcements → Updates.
import { supabase, requestChatPush } from './cloud/client.js';
import { account } from './cloud/sync.js';
import { state, saveSettings } from './state.js';
import { read, write, listen } from './core/store.js';
import { webPushBridge, webPushState } from './web-push.js';

const INSTALL_KEY = 'gymUpdatePushInstall';
export const updateAlertsOn = () => state.settings.updateAlerts === true;
const native = () => !!window.Capacitor?.isNativePlatform?.();
function nativePlugin(name) {
  const c = window.Capacitor;
  try { return c?.Plugins?.[name] || (c?.isPluginAvailable?.(name) ? c.registerPlugin(name) : null); } catch { return null; }
}
/** Whether this phone or browser can get notifications, and why not. */
export function updateAlertsSupport() {
  if (native()) return nativePlugin('ChatPush') ? { supported: true, hint: '' } : { supported: false, hint: 'Update the app to get notifications.' };
  return webPushState();
}
// One random id and secret per installation, so only this phone can move its token.
function installation() {
  let install = read(INSTALL_KEY, null);
  if (!/^[0-9a-f-]{36}$/i.test(install?.id || '') || !/^[0-9a-f]{64}$/.test(install?.key || '')) {
    const key = [...crypto.getRandomValues(new Uint8Array(32))].map(n => n.toString(16).padStart(2, '0')).join('');
    install = { id: crypto.randomUUID(), key };
    write(INSTALL_KEY, install);
  }
  return install;
}
async function session(owner) {
  const { data } = await supabase.auth.getSession();
  if (!owner || account.user?.id !== owner || data.session?.user.id !== owner) throw new Error('Sign in first.');
  return data.session;
}
// Web: the permission prompt must start straight from the tap, before any await.
function askPermission() {
  if (native()) return nativePlugin('WorkoutStatus')?.requestPermission?.().then(r => r?.enabled !== false) ?? Promise.resolve(true);
  return webPushBridge.requestPermissions().then(r => r.receive === 'granted');
}
async function deviceToken() {
  if (native()) return (await nativePlugin('ChatPush').register())?.token;
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, value) => { if (!done) { done = true; fn(value); } };
    webPushBridge.addListener('registration', t => finish(resolve, t.value));
    webPushBridge.addListener('registrationError', () => finish(reject, new Error('Could not turn on notifications.')));
    setTimeout(() => finish(reject, new Error('Notifications took too long. Try again.')), 20000);
    webPushBridge.register();
  });
}
async function register(owner) {
  const token = await deviceToken();
  if (!token) throw new Error('Could not turn on notifications.');
  const s = await session(owner), install = installation();
  await requestChatPush(s, 'register', { device_id: install.id, device_token: token, device_key: install.key });
  await requestChatPush(s, 'settings', { user_id: owner, update_alerts: true });
}
/** Turns update notifications on or off. Call straight from the switch's change. Returns an error message or ''. */
export async function setUpdateAlerts(on) {
  const owner = account.user?.id;
  if (!owner || !account.ready) return 'Sign in to get update notifications.';
  try {
    if (on) {
      const support = updateAlertsSupport();
      if (!support.supported) return support.hint;
      if (!await askPermission()) return 'Notifications are blocked. Allow them for Gym Tracker in your phone settings.';
      await register(owner);
    } else {
      const s = await session(owner), install = read(INSTALL_KEY, null);
      await requestChatPush(s, 'settings', { user_id: owner, update_alerts: false });
      if (/^[0-9a-f-]{36}$/i.test(install?.id || '')) await requestChatPush(s, 'remove', { device_id: install.id });
      if (native()) await nativePlugin('ChatPush')?.unregister?.().catch(() => {}); else await webPushBridge.unregister().catch(() => {});
    }
    state.settings.updateAlerts = on; saveSettings();
    return '';
  } catch (error) { return error?.message && !/fetch|network/i.test(error.message) ? error.message : 'Could not change notifications. Check your connection.'; }
}
// Tokens can change: refresh this phone's registration once per signed-in start, without prompting.
let refreshedFor = null;
async function refresh() {
  const owner = account.user?.id;
  if (!updateAlertsOn() || !owner || !account.ready || refreshedFor === owner) return;
  refreshedFor = owner;
  try {
    if (!native() && (typeof Notification === 'undefined' || Notification.permission !== 'granted')) return;
    await register(owner);
  } catch { refreshedFor = null; }
}
export function initUpdatePush() {
  listen('gym:account', refresh);
  window.addEventListener('online', refresh);
  refresh();
}

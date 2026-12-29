// Push is tied to the signed-in phone. A browser grant alone (e.g. for a meal
// reminder) is not consent to receive Preview social notifications.
import { supabase, requestChatPush } from './cloud/client.js';
import { account, onBeforeSignOut } from './cloud/sync.js';
import { state, saveSettings } from './state.js';
import { read, write, listen } from './core/store.js';
import { webPushBridge, webPushState, simulatedPhone } from './web-push.js';
import { isPreviewSite } from './version.js';

const INSTALL_KEY = 'gymUpdatePushInstall', ASKED_KEY = 'gymPushAsked';
const native = () => !!window.Capacitor?.isNativePlatform?.();
export const previewWeb = () => !native() && isPreviewSite();
// Only an existing legacy installation can inherit the old synced settings.
// Fresh Preview installations require a separate opt-in for each alert.
function flags() {
  const allowed = native() || (!simulatedPhone() && globalThis.Notification?.permission === 'granted');
  if (!previewWeb()) {
    const updates = allowed && state.settings.updateAlerts !== false;
    return { update_alerts: updates, date_alerts: allowed && (state.settings.dateAlerts ?? updates) };
  }
  const install = read(INSTALL_KEY, null);
  const legacy = install?.id && !Object.hasOwn(install, 'owner');
  const saved = account.user && install?.owner === account.user.id ? install : null;
  return {
    update_alerts: allowed && (legacy ? state.settings.updateAlerts : saved?.update_alerts) || null,
    date_alerts: allowed && (legacy ? state.settings.dateAlerts ?? state.settings.updateAlerts : saved?.date_alerts) || null,
    request_alerts: allowed && saved?.request_alerts || null,
  };
}
export const updateAlertsOn = () => !!flags().update_alerts;
export const dateAlertsOn = () => !!flags().date_alerts;
export const requestAlertsOn = () => !!flags().request_alerts;
export const anyAlertsOn = () => Object.values(flags()).some(Boolean);
const quietHours = () => ({
  quiet_start: state.settings.quietStart || '', quiet_end: state.settings.quietEnd || '',
  quiet_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
});

function nativePlugin(name) {
  const c = window.Capacitor;
  try { return c?.Plugins?.[name] || (c?.isPluginAvailable?.(name) ? c.registerPlugin(name) : null); } catch { return null; }
}
export function updateAlertsSupport() {
  if (native()) return nativePlugin('ChatPush') ? { supported: true, hint: '' } : { supported: false, hint: 'Update the app to get notifications.' };
  return webPushState();
}
function installation() {
  let install = read(INSTALL_KEY, null);
  if (!/^[0-9a-f-]{36}$/i.test(install?.id || '') || !/^[0-9a-f]{64}$/.test(install?.key || '')) {
    const key = [...crypto.getRandomValues(new Uint8Array(32))].map(n => n.toString(16).padStart(2, '0')).join('');
    install = { id: crypto.randomUUID(), key, owner: null };
    if (!write(INSTALL_KEY, install)) throw new Error('Allow storage on this phone to get notifications.');
  }
  return install;
}
async function session(owner) {
  const { data } = await supabase.auth.getSession();
  if (!owner || account.user?.id !== owner || data.session?.user.id !== owner) throw new Error('Sign in first.');
  return data.session;
}
function askPermission() {
  if (native()) return nativePlugin('WorkoutStatus')?.requestPermission?.().then(r => r?.enabled !== false) ?? Promise.resolve(true);
  return webPushBridge.requestPermissions().then(r => r.receive === 'granted');
}
async function deviceToken() {
  let timer;
  try {
    const push = native() ? nativePlugin('ChatPush') : webPushBridge;
    const result = await Promise.race([
      push.register(),
      // The first browser registration may wait for a push-service connection.
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Notifications took too long. Try again.')), previewWeb() ? 90000 : 20000); }),
    ]);
    if (!result?.token) throw new Error('Could not turn on notifications.');
    return result.token;
  } finally { clearTimeout(timer); }
}

// Serialize refreshes and settings changes. Sign-out interrupts both without
// waiting for a slow request or permission prompt.
let pending = Promise.resolve(), refreshedFor, refreshing, leaving;
function enqueue(action) {
  const result = pending.then(action);
  pending = result.catch(() => {});
  return result;
}
const current = owner => owner && account.ready && account.user?.id === owner && leaving !== owner;
async function register(owner, wanted) {
  if (!current(owner)) throw new Error('Sign in first.');
  const token = await deviceToken();
  const s = await session(owner), install = installation();
  if (!current(owner)) throw new Error('Account changed.');
  const device = { device_id: install.id, device_token: token, device_key: install.key };
  const migrated = previewWeb() && await requestChatPush(s, 'preview', { ...device, ...wanted, ...quietHours() });
  if (!migrated) {
    // A native/FCM token is supported on older installations. Never pass a
    // browser subscription to the Firebase sender, even during a rolling deploy.
    if (token.startsWith('wp1_') || wanted.request_alerts) throw new Error('In-app alerts only until the notification server is updated.');
    await requestChatPush(s, 'register', device);
    await requestChatPush(s, 'settings', { user_id: owner, date_alerts: wanted.date_alerts, update_alerts: wanted.update_alerts });
  }
  if (!current(owner)) {
    await requestChatPush(s, 'remove', { device_id: install.id });
    throw new Error('Account changed.');
  }
  if (!write(INSTALL_KEY, { ...install, owner, ...wanted })) {
    await requestChatPush(s, 'remove', { device_id: install.id });
    throw new Error('Allow storage on this phone to get notifications.');
  }
  refreshedFor = owner;
}
async function unregister(owner, forget = false) {
  const install = read(INSTALL_KEY, null);
  if (simulatedPhone() || !install || (install.owner && install.owner !== owner)) return;
  refreshedFor = null;
  const push = native() ? nativePlugin('ChatPush') : webPushBridge;
  const [local, remote] = await Promise.allSettled([
    push?.unregister?.(),
    session(owner).then(s => requestChatPush(s, 'remove', { device_id: install.id })),
  ]);
  if (remote.status === 'rejected' && (local.status === 'rejected' || !previewWeb())) throw remote.reason;
  if (forget && account.user?.id === owner) write(INSTALL_KEY, { id: install.id, key: install.key, owner: null });
}

async function setAlerts(kind, on) {
  const owner = account.user?.id;
  if (simulatedPhone()) return webPushState().hint;
  if (!current(owner)) return 'Sign in to get notifications.';
  const wanted = { ...flags(), [kind]: on };
  try {
    if (on) {
      const support = updateAlertsSupport();
      if (!support.supported) return support.hint;
      // Start permission directly from the tap. Do not wait on registration.
      if (!await askPermission()) return 'Notifications are blocked. Allow them for Gym Tracker in your phone settings.';
    }
    await enqueue(async () => {
      if (!current(owner)) throw new Error('Account changed.');
      const active = Object.values(wanted).some(Boolean);
      const local = previewWeb() && read(INSTALL_KEY, null)?.owner === owner;
      if (on || (active && local)) {
        await register(owner, wanted);
      } else {
        // Existing legacy installs may still disable alerts before migrating.
        // Preview's RPC stores these choices per phone, never overwrite other phones.
        if (!local) await requestChatPush(await session(owner), 'settings', {
          user_id: owner, update_alerts: !!wanted.update_alerts, date_alerts: !!wanted.date_alerts,
        });
        if (!active) await unregister(owner, true);
      }
      if (!current(owner)) throw new Error('Account changed.');
      if (!previewWeb() || (!on && !local)) {
        state.settings.dateAlerts = !!wanted.date_alerts;
        state.settings.updateAlerts = !!wanted.update_alerts;
        saveSettings();
      }
    });
    return '';
  } catch (error) {
    return error?.message && !/fetch|network/i.test(error.message) ? error.message : 'Could not change notifications. Check your connection.';
  }
}
export const setDateAlerts = on => setAlerts('date_alerts', on);
export const setUpdateAlerts = on => setAlerts('update_alerts', on);
export const setRequestAlerts = on => setAlerts('request_alerts', on);

export function syncPushQuietHours() {
  const owner = account.user?.id;
  if (!previewWeb() || !current(owner) || !anyAlertsOn() || read(INSTALL_KEY, null)?.owner !== owner) return Promise.resolve();
  return enqueue(() => anyAlertsOn() && register(owner, flags())).catch(() => {
    refreshedFor = null;
    throw new Error('Quiet hours saved locally. Reconnect to update notifications.');
  });
}

async function refresh() {
  const owner = account.user?.id;
  if (!current(owner) || !anyAlertsOn() || refreshedFor === owner || refreshing || !updateAlertsSupport().supported) return;
  refreshing = owner;
  try {
    if (native() && !read(ASKED_KEY, false)) { write(ASKED_KEY, true); if (!await askPermission()) return; }
    await enqueue(() => anyAlertsOn() && register(owner, flags()));
  } catch { refreshedFor = null; } // retry on reconnect, resume or worker readiness
  finally {
    refreshing = null;
    if (account.user?.id !== owner) refresh();
  }
}
export function initUpdatePush() {
  let detached;
  onBeforeSignOut(async owner => {
    leaving = owner;
    detached = owner;
    refreshedFor = null;
    try { await unregister(owner); }
    finally { leaving = null; }
  });
  function accountChanged() {
    // Expired sessions and sign-out on another tab skip the local sign-out hook.
    // Stop browser delivery even though there is no longer an authenticated RPC.
    const owner = account.user?.id;
    const previous = read(INSTALL_KEY, null)?.owner;
    if (account.checked && previous && previous !== owner && previous !== detached && previewWeb() && !simulatedPhone()) {
      detached = previous;
      refreshedFor = null;
      void enqueue(() => webPushBridge.unregister()).catch(() => {});
    }
    if (owner === previous && account.ready && !leaving) detached = null;
    refresh();
  }
  listen('gym:account', accountChanged);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  if (previewWeb()) navigator.serviceWorker?.ready?.then(refresh).catch(() => {});
  accountChanged();
}

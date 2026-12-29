import { FIREBASE_WEB_CONFIG, WEB_PUSH_VAPID_KEY, PREVIEW_PUSH_KEY } from './firebase-config.js';
import { webPushEligibility } from './domain/web-push.js';
import { previewDemoProfile, secondPreviewPhone } from './core/store.js';
import { isPreviewSite } from './version.js';

let sdkPromise, messaging;
export const simulatedPhone = () => isPreviewSite() && !!(previewDemoProfile || secondPreviewPhone);
export function webPushState() {
  if (simulatedPhone()) return { supported: false, hint: 'In-app alerts only here. Sign in on the main Preview phone to get alerts while the app is closed.' };
  if (globalThis.Notification?.permission === 'denied') return { supported: false, hint: 'Notifications are blocked. Allow them for Gym Tracker in your phone settings.' };
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const configured = isPreviewSite() ? /^[A-Za-z0-9_-]{87}$/.test(PREVIEW_PUSH_KEY) : /^[A-Za-z0-9_-]{87}$/.test(WEB_PUSH_VAPID_KEY) && !!FIREBASE_WEB_CONFIG.appId;
  return webPushEligibility({ ios, standalone, secure: window.isSecureContext, apis: 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator, configured });
}
async function load() {
  sdkPromise ||= import('../vendor/firebase-messaging.js').catch(error => { sdkPromise = null; throw error; });
  const sdk = await sdkPromise;
  if (!await sdk.isSupported()) throw new Error('This browser does not support web notifications.');
  messaging ||= sdk.getMessaging(sdk.getApps().find(app => app.name === 'gym-tracker-web') || sdk.initializeApp(FIREBASE_WEB_CONFIG, 'gym-tracker-web'));
  return sdk;
}
async function registration() {
  const base = new URL('./', location.href);
  const recovered = isPreviewSite() && location.pathname === base.pathname + 'phone-app.html';
  const scope = recovered ? new URL('phone', base).href : base.href;
  const reg = await navigator.serviceWorker.getRegistration(location.href);
  // Never create another worker or use the broader GitHub Pages registration.
  if (!reg || reg.scope !== scope || !reg.active) throw new Error('Open Gym Tracker again after its offline setup finishes.');
  return reg;
}

const base64url = value => btoa(value).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
async function previewToken(manager) {
  let subscription = await manager.getSubscription();
  const previous = subscription?.options?.applicationServerKey;
  // Only migrate a subscription from the old Firebase key within Preview's own scope.
  if (previous && base64url(String.fromCharCode(...new Uint8Array(previous))) !== PREVIEW_PUSH_KEY) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await manager.subscribe({ userVisibleOnly: true, applicationServerKey: PREVIEW_PUSH_KEY });
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys?.auth) throw new Error('Could not subscribe this browser. Try again.');
  return 'wp1_' + base64url(JSON.stringify({ endpoint, keys }));
}

export const webPushBridge = {
  // Start the permission prompt directly from the user's tap.
  requestPermissions: async () => ({ receive: Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission }),
  register: async () => {
    const support = webPushState();
    if (!support.supported) throw new Error(support.hint);
    const reg = await registration();
    const token = isPreviewSite() ? await previewToken(reg.pushManager)
      : await (await load()).getToken(messaging, { vapidKey: WEB_PUSH_VAPID_KEY, serviceWorkerRegistration: reg });
    return { token };
  },
  unregister: async () => {
    // All simulated phones share the browser's worker with the signed-in primary phone.
    if (simulatedPhone() || !('serviceWorker' in navigator)) return;
    if (sdkPromise && messaging) await (await sdkPromise).deleteToken(messaging).catch(() => {});
    const reg = await registration();
    const scopes = [reg];
    if (isPreviewSite()) {
      // A recovered phone can coexist with the original directory worker.
      const base = new URL('./', location.href);
      const other = reg.scope === base.href ? new URL('phone', base).href : base.href;
      const secondary = await navigator.serviceWorker.getRegistration(other).catch(() => null);
      if (secondary?.scope === other) scopes.push(secondary);
    }
    await Promise.all(scopes.map(async worker => {
      worker.active?.postMessage({ type: 'gym:clear-alerts' });
      const subscription = await worker.pushManager?.getSubscription();
      if (subscription && !await subscription.unsubscribe()) throw new Error('Could not remove browser notifications.');
    }));
  },
};

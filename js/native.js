// Platform glue: Android back button, Android release links, the web update check,
// the "get the app" banner and the offline service worker.
import { $, toast, toastLater, scriptURL } from './core/dom.js';
import { emit, listen, read, KEYS, previewSession } from './core/store.js';
import { handleNativeBack } from './core/router.js';
import { APP_VERSION, isBundledVersion, isPreviewSite } from './version.js';
import { isNewer, parseRelease, releaseIsNewer } from './domain/release.js';
import { refreshPreviewWorker } from './preview-refresh.js';

const APK_REPO = 'roguelineageaccmanager/gymapptest2';
export const APK_URL = `https://github.com/${APK_REPO}/releases/download/latest/rat-tracker.apk`;
const playBuild = document.querySelector('meta[name=android-distribution]')?.content === 'play';
export const androidUpdateLink = () => isNativeApp() ? (playBuild
  ? {title:'Open Google Play', url:'https://play.google.com/store/apps/details?id=com.roguelineage.rattracker'}
  : {title:'Open release page', url:`https://github.com/${APK_REPO}/releases/tag/latest`}) : null;
// Only the Play build sends people elsewhere to update; the GitHub build installs in the app.
export const storeUpdateLink = () => playBuild ? androidUpdateLink() : null;

function plugin(name) {
  const C = window.Capacitor;
  if (!C) return null;
  try { return (C.Plugins && C.Plugins[name]) || (C.registerPlugin ? C.registerPlugin(name) : null); } catch { return null; }
}

export function isNativeApp() {
  return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}

export function nativeCameraAvailable() {
  return isNativeApp() && window.Capacitor.isPluginAvailable?.('ProgressPhoto');
}

export async function takeNativePhoto() {
  const { dataUrl } = await plugin('ProgressPhoto').takePicture();
  if (typeof dataUrl !== 'string' || dataUrl.length > 14 * 1024 * 1024 ||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(dataUrl)) throw Error('Invalid camera picture');
  const bytes = Uint8Array.from(atob(dataUrl.slice('data:image/jpeg;base64,'.length)), char => char.charCodeAt(0));
  return new File([bytes], 'camera.jpg', { type: 'image/jpeg' });
}

// One update banner above every page; tapping it opens the install section.
let offer = null;
/** The update on offer: { title, action, apply, reinstall }, or null. */
export const updateOffer = () => offer;
export async function installLatestUpdate() {
  if (!offer) await (isNativeApp() ? checkApk(true) : isPreviewSite() ? checkPreview(true) : checkWeb(true));
  if (offer) await offer.apply();
}
// Found in the background it waits behind an Undo or an error; asked for, it answers at once.
// No update pill during a workout: installing restarts the app mid-set. It appears once the workout ends.
const workoutRunning = () => { const a = read(KEYS.active, null); return !!a && typeof a === 'object'; };
const announceOffer = () => {
  const banner = $('updateBanner');
  if (!banner) return;
  banner.hidden = workoutRunning();
  const headline = banner.querySelector('.update-text');
  if (headline && offer && !banner.dataset.busy) headline.textContent = offer.title;
  // Tapping the pill installs the update right away; Settings still lists it.
  banner.onclick = async () => {
    if (banner.dataset.busy) return;
    if (!offer) { emit('gym:open-update'); return; }
    banner.dataset.busy = '1';
    const text = banner.querySelector('.update-text');
    const sub = banner.querySelector('.update-sub');
    if (text) text.textContent = 'Updating…';
    if (sub) sub.textContent = 'The app restarts when it’s ready';
    try { await offer.apply(); }
    catch { toast('Could not install the update. Try again from Settings.'); }
    finally { setTimeout(() => { delete banner.dataset.busy; if (text) text.textContent = offer?.title || 'New update available'; if (sub) sub.textContent = 'Tap to install · takes a few seconds'; }, 8000); }
  };
};
function offerUpdate(title, action, onTap, manual = false, show = toast) {
  const first = !offer;
  offer = { title, action, apply: onTap };
  if (first || manual) announceOffer(manual, show);
  emit('gym:update-ready');
}

function offerPreviewUpdate(manual = false) {
  if (offer && !manual) return;
  offerUpdate('New preview update available', 'Install update', async () => {
    await refreshPreviewWorker();
    previewSession.setItem('updateInstalled', '1');
    location.reload();
  }, manual);
}

async function checkPreview(manual) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (!registration) {
      if (manual) toast('Could not check for a preview update in this browser.');
      return;
    }
    if (!registration.waiting && !registration.installing) await registration.update();
    if (navigator.serviceWorker.controller && registration.waiting) offerPreviewUpdate(manual);
    else if (manual && registration.installing) toast('Checking the preview build…');
    else if (manual && offer) announceOffer();
    else if (manual) toast('You have the latest preview build.');
  } catch {
    if (manual) toast('Could not check for preview updates. Are you online?');
  }
}

function watchPreviewUpdates(registration) {
  const checkWaiting = () => {
    if (navigator.serviceWorker.controller && registration.waiting) offerPreviewUpdate();
  };
  const watch = () => {
    registration.installing?.addEventListener('statechange', checkWaiting);
    checkWaiting();
  };
  registration.addEventListener('updatefound', watch);
  watch();
}

async function installedBuild() {
  try {
    const info = await plugin('App')?.getInfo?.();
    return { version: info?.version || APP_VERSION, build: info && /^\d+$/.test(String(info.build)) ? +info.build : null };
  } catch { return { version: APP_VERSION, build: null }; }
}

// GitHub builds update in the app: download the new APK and hand it to Android's installer.
// Builds without the updater plugin fall back to the release page.
function installUpdate() {
  const P = plugin('ApkUpdater');
  if (!P) { window.open(androidUpdateLink().url, '_blank', 'noopener'); return Promise.resolve(); }
  toast('Downloading update…');
  const later = toastLater(); // the download takes a while; the user may be elsewhere by then
  return P.install({ url: APK_URL })
    .then(() => later('Tap Install when Android asks.'))
    .catch((e) => {
      if (e && e.code === 'SIGNATURE_MISMATCH') {
        // Installed from a build signed with another key: Android only allows a fresh install.
        later('This update needs a one-time reinstall. Opening the download page.', { tone: 'error' });
        window.open(androidUpdateLink().url, '_blank', 'noopener');
        return;
      }
      later('Update failed: ' + ((e && e.message) || e), { tone: 'error' });
    });
}

let lastApkCheck = 0;
async function checkApk(manual) {
  if (!manual && Date.now() - lastApkCheck < 10 * 60 * 1000) return;
  if (playBuild) return;
  const toast = toastLater();
  lastApkCheck = Date.now();
  try {
    const r = await fetch(`https://api.github.com/repos/${APK_REPO}/releases/tags/latest`, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
    const rel = r.ok ? parseRelease((await r.json()).name) : null;
    if (rel && isBundledVersion(rel.version) && releaseIsNewer(rel, await installedBuild())) {
      offerUpdate('New update available', 'Install update', installUpdate, manual, toast);
    } else if (manual) { if (offer) announceOffer(true, toast); else toast('You have the latest version.'); }
  } catch { if (manual) toast('Could not check for updates. Are you online?'); }
}

// Activates the new service worker (which reloads the page via controllerchange),
// or simply reloads when there is no service worker.
let updateRequested = false;
async function applyWebUpdate() {
  updateRequested = true;
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  if (!reg) { location.reload(); return; }
  await reg.update().catch(() => {});
  // Prefer a newer copy still downloading over an older one already waiting.
  const sw = reg.installing || reg.waiting;
  if (!sw) { location.reload(); return; }
  const activate = () => sw.postMessage('skip-waiting');
  if (sw.state === 'installed') activate();
  else sw.addEventListener('statechange', () => { if (sw.state === 'installed') activate(); if (sw.state === 'redundant') location.reload(); });
}

async function checkWeb(manual) {
  const toast = toastLater();
  try {
    const r = await fetch('./Version?t=' + Date.now(), { cache: 'no-store' });
    const data = r.ok ? await r.json() : null;
    // Only offer newer versions, so a stale cached file never prompts a downgrade.
    if (data && isBundledVersion(data.version) && isNewer(data.version, APP_VERSION)) {
      offerUpdate('New update available', 'Install update', applyWebUpdate, manual, toast);
    } else if (manual) { if (offer) announceOffer(true, toast); else toast('You have the latest version.'); }
  } catch { if (manual) toast('Could not check for updates. Are you online?'); }
}

export function initNative() {
  const native = isNativeApp();
  const preview = !native && isPreviewSite();
  if (preview && previewSession.getItem('updateInstalled') === '1') {
    previewSession.removeItem('updateInstalled');
    setTimeout(() => toast('Preview updated.'), 700);
  }
  const App = plugin('App');
  if (App && App.addListener) App.addListener('backButton', () => handleNativeBack(() => App.exitApp && App.exitApp()));

  const check = (manual) => native ? checkApk(manual) : preview ? checkPreview(manual) : checkWeb(manual);
  listen('gym:active-changed', () => { const banner = $('updateBanner'); if (offer && banner) banner.hidden = workoutRunning(); });
  window.addEventListener('gym:check-update', (e) => check(!!(e.detail && e.detail.manual)));
  setTimeout(() => check(false), 3000);
  if (!native) setInterval(() => { if (!document.hidden) check(false); }, preview ? 60 * 1000 : 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });

  // Suggest the Android app to Android browser users (once per session).
  const banner = $('installBanner');
  if (!native && /Android/i.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && previewSession.getItem('hideInstall') !== '1') {
    banner.hidden = false;
    $('installClose').onclick = () => { banner.hidden = true; previewSession.setItem('hideInstall', '1'); };
  }

  // Offline support for the web version. The Android app ships its files already.
  if (!native && 'serviceWorker' in navigator && location.protocol === 'https:') {
    // The first install takes control without a reload; only an update the user
    // asked for (applyWebUpdate) reloads the page.
    // The published version controls update offers. Cache refreshes can wait for
    // the existing tabs to close instead of interrupting a workout.
    const workers = navigator.serviceWorker;
    let alreadyControlled = Boolean(workers.controller);
    workers.register(scriptURL('sw.js'), { scope: './', updateViaCache: 'none' })
      .then(registration => { if (preview) watchPreviewUpdates(registration); })
      .catch(() => {});
    workers.addEventListener('controllerchange', () => {
      if (updateRequested) location.reload();
      else if (preview && alreadyControlled && workers.controller) offerPreviewUpdate();
      alreadyControlled = Boolean(workers.controller);
    });
  }
}

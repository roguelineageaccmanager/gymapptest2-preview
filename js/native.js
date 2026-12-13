// Platform glue: Android back button, Android release links, the web update check,
// the "get the app" banner and the offline service worker.
import { $, toast, toastLater } from './core/dom.js';
import { emit, listen, read, KEYS, previewSession } from './core/store.js';
import { handleNativeBack } from './core/router.js';
import { APP_VERSION, isBundledVersion, isPreviewSite } from './version.js';
import { validBuild, parseRelease, releaseIsNewer } from './domain/release.js';
import { createWebUpdates, fetchUpdateMetadata, withTimeout } from './web-update.js';
import { openSheet } from './ui/sheet.js';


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

// Update checks are independent of sign-in, cloud sync and application startup.
let offer = null;
let webUpdates = null;
let checking = null;
let applying = false;
let lastCheck = 0;
let storageError = false;
// A draft may be open before its timer starts, or a storage write may have failed.
const workoutRunning = () => storageError || $('session')?.hidden === false || Boolean(read(KEYS.active, null));
const dismissedKey = 'appUpdateLater:' + new URL('./', location.href).pathname;
let postponed = null;
const dismissal = value => {
  if (value) postponed = value;
  try {
    if (value) previewSession.setItem(dismissedKey, value);
    return previewSession.getItem(dismissedKey) || postponed;
  } catch { return postponed; }
};

/** The update on offer in Settings, including offers postponed from the banner. */
export const updateOffer = () => offer;
export const previewBuilds = () => webUpdates?.builds() || '';

function renderOffer() {
  const banner = $('updateBanner');
  if (!banner) return;
  banner.hidden = !offer || workoutRunning() || offer.id === dismissal();
  if (!offer) return;
  banner.querySelector('.update-text').textContent = offer.title;
  banner.querySelector('.update-sub').textContent = offer.description;
  banner.querySelector('.update-chip').textContent = 'Update';
}

function setOffer(next) {
  if (offer?.id === next?.id) return;
  offer = next;
  renderOffer();
  emit('gym:update-ready');
}

async function installedBuild() {
  try {
    const info = await withTimeout(plugin('App')?.getInfo?.(), 3000);
    const build = /^\d+$/.test(String(info?.build)) ? Number(info.build) : null;
    return { version: info?.version || APP_VERSION, build: validBuild(build) ? build : null };
  } catch { return { version: APP_VERSION, build: null }; }
}

function installApk() {
  if (!window.Capacitor?.isPluginAvailable?.('ApkUpdater')) {
    window.open(androidUpdateLink().url, '_blank', 'noopener');
    return Promise.resolve();
  }
  toast('Downloading update…');
  const later = toastLater();
  return plugin('ApkUpdater').install({ url: APK_URL })
    .then(() => later('Tap Install when Android asks.'))
    .catch(error => {
      const message = error?.code === 'SIGNATURE_MISMATCH'
        ? 'Android couldn’t verify this update for your installed app. Check the release page for help.'
        : 'Could not download the update. Try again when online.';
      later(message, { tone: 'error' });
    });
}

async function findApk() {
  const data = await fetchUpdateMetadata('https://api.github.com/repos/' + APK_REPO + '/releases/tags/latest', {
    Accept: 'application/vnd.github+json',
  });
  const release = parseRelease(data?.name);
  if (data?.tag_name !== 'latest' || data.draft !== false || data.prerelease !== false ||
      !isBundledVersion(release.version) || !Array.isArray(data.assets) ||
      !data.assets.some(asset => asset?.browser_download_url === APK_URL)) {
    throw new Error('Invalid Android release metadata');
  }
  if (!releaseIsNewer(release, await installedBuild())) return null;
  const updater = window.Capacitor?.isPluginAvailable?.('ApkUpdater');
  return {
    id: 'apk:' + release.version + ':' + release.build,
    title: 'Update available',
    description: updater ? 'Download the latest Android version' : 'Get the latest Android version',
    action: updater ? 'Download update' : 'Open release page',
    apply: installApk,
  };
}

async function findWeb() {
  const candidate = await webUpdates.check();
  if (!candidate) return null;
  return {
    id: 'web:' + candidate.published.build,
    title: isPreviewSite() ? 'Preview update available' : 'Update available',
    description: 'Reload with the latest version',
    action: 'Update now',
    apply: both => webUpdates.apply(candidate, both),
  };
}

function checkUpdates(manual = false) {
  const native = isNativeApp();
  if (native ? playBuild || isPreviewSite() : !webUpdates) return Promise.resolve({ unavailable: true });
  if (checking) return checking;
  const delay = native ? 10 * 60 * 1000 : 30000;
  if (!manual && Date.now() - lastCheck < delay) return Promise.resolve({ skipped: true });
  lastCheck = Date.now();
  checking = (native ? findApk() : findWeb()).then(next => {
    setOffer(next);
    return { next };
  }).catch(() => ({ failed: true })).finally(() => { checking = null; });
  return checking;
}

export async function installLatestUpdate(both = false) {
  if (applying) return;
  const finishWorkout = 'Finish and save your workout before updating.';
  if (workoutRunning()) { toast(finishWorkout); return; }
  const notify = toastLater();
  applying = true;
  try {
    // Revalidate so a superseded deployment or release cannot be applied from
    // an old offer retained while the network was unavailable.
    const { next, unavailable, failed } = await checkUpdates(true);
    if (failed || unavailable) { notify('Could not check for updates. Try again when online.'); return; }
    if (!next) { notify('You have the latest version.'); return; }
    if (workoutRunning()) { notify(finishWorkout); return; }
    const result = await next.apply(both === true);
    if (result === 'busy') notify('Finish in other Gym Tracker windows, close them, then try again.');
    if (result === 'workout') notify(finishWorkout);
  } catch {
    notify('Could not apply the update. Try again when online.', { tone: 'error' });
  } finally { applying = false; }
}

let initialized = false;
export function initNative() {
  if (initialized) return;
  initialized = true;
  const native = isNativeApp();
  const preview = isPreviewSite();
  if (preview && previewSession.getItem('updateInstalled') === '1') {
    previewSession.removeItem('updateInstalled');
    setTimeout(() => toast('Preview updated.'), 700);
  }
  const App = plugin('App');
  if (App && App.addListener) App.addListener('backButton', () => handleNativeBack(() => App.exitApp && App.exitApp()));
  if (!native) webUpdates = createWebUpdates(preview ? 'preview' : 'production', workoutRunning);

  if (preview && window.parent !== window) window.updateBothPhones = () => installLatestUpdate(true);
  listen('gym:active-changed', renderOffer);
  listen('gym:storage-error', () => { storageError = true; renderOffer(); });
  window.addEventListener('storage', renderOffer);
  const checkVisible = () => { if (!document.hidden && navigator.onLine) void checkUpdates(); };
  setTimeout(checkVisible, 1500);
  if (webUpdates) setInterval(checkVisible, preview ? 60000 : 5 * 60000);
  document.addEventListener('visibilitychange', checkVisible);
  window.addEventListener('online', () => { lastCheck = 0; checkVisible(); });
  if (native) App?.addListener?.('appStateChange', state => { if (state.isActive) checkVisible(); });
  window.addEventListener('gym:check-update', async event => {
    const manual = Boolean(event.detail?.manual);
    const notify = manual && toastLater();
    const { next, failed, unavailable } = await checkUpdates(manual);
    if (manual) {
      if (next && workoutRunning()) notify('Finish and save your workout before updating.');
      else if (next && next.id === dismissal()) notify('Update available. Choose Update Preview to install.');
      else if (next) renderOffer();
      else notify(failed || unavailable ? 'Could not check for updates.' : 'You have the latest version.');
    }
  });

  const update = $('updateBanner');
  if (preview) document.addEventListener('click', async event => {
    const button = event.target.closest('[data-preview-update]');
    if (!button || applying || button.disabled) return;
    if (workoutRunning()) return toast('Finish and save your workout before updating.');
    button.disabled = true;
    button.textContent = 'Checking...';
    try {
      const result = await checkUpdates(true);
      if (result.next && !workoutRunning()) update.click();
      else toast(result.failed || result.unavailable ? 'Could not check for updates.' :
        result.next ? 'Finish and save your workout before updating.' : 'You have the latest version.');
    } finally {
      button.disabled = false;
      button.textContent = 'Update Preview';
    }
  });
  if (update) update.onclick = async () => {
    const selected = offer;
    if (!selected || applying || workoutRunning()) return;
    const choice = await openSheet({
      title: selected.title,
      actions: [{ label: selected.action, tone: 'primary', value: 'apply' },
        { label: 'Later', tone: 'ghost', value: 'later' }],
    });
    if (choice === 'later') {
      dismissal(selected.id);
      renderOffer();
      // The dismissing button is hidden now. Keep keyboard navigation in the visible view.
      if (document.activeElement === document.body || document.activeElement === update) {
        const target = Array.from(document.querySelectorAll(
          '#accountGate h1, .page.active [data-apply-update], .page.active h1, .nav-btn[aria-current=page]'
        )).find(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
        if (target?.matches('h1')) target.tabIndex = -1;
        target?.focus({preventScroll:true});
      }
    }
    else if (choice === 'apply') await installLatestUpdate();
  };

  // Suggest the Android app to Android browser users (once per session).
  const banner = $('installBanner');
  if (!native && !preview && /Android/i.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && previewSession.getItem('hideInstall') !== '1') {
    banner.hidden = false;
    $('installClose').onclick = () => { banner.hidden = true; previewSession.setItem('hideInstall', '1'); };
  }
}

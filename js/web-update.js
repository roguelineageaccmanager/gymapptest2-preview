// The published manifest identifies the worker that may be offered. A different
// worker can be waiting while Pages is still serving an older or partial deploy.
import { scriptURL } from './core/dom.js';
import { previewSession } from './core/store.js';
import { APP_VERSION } from './version.js';
import { isNewer, validVersion } from './domain/release.js';

export function withTimeout(promise, ms) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Update check timed out')), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

export async function fetchUpdateMetadata(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { cache: 'no-store', headers, signal: controller.signal });
    if (!response.ok) throw new Error('Update metadata is unavailable');
    return await response.json();
  } finally { clearTimeout(timer); }
}

function workerMessage(worker, message) {
  if (!worker) return Promise.resolve(null);
  const channel = new MessageChannel();
  const reply = new Promise((resolve, reject) => {
    channel.port1.onmessage = event => resolve(event.data);
    try { worker.postMessage(message, [channel.port2]); } catch (error) { reject(error); }
  });
  return withTimeout(reply, 3000).finally(() => channel.port1.close());
}

function waitForWorker(worker, state) {
  let change;
  const result = new Promise((resolve, reject) => {
    change = () => {
      if (worker.state === state) resolve();
      else if (worker.state === 'redundant') reject(new Error('Web build could not be installed'));
    };
    worker.addEventListener('statechange', change);
    change();
  });
  return withTimeout(result, state === 'activated' ? 10000 : 45000)
    .finally(() => worker.removeEventListener('statechange', change));
}

export function validWebManifest(data, environment) {
  return data?.environment === environment && validVersion(data.version) &&
    typeof data.build === 'string' && /^[a-f0-9]{16}$/.test(data.build);
}

export function createWebUpdates(environment, workoutRunning) {
  const workers = window.isSecureContext && navigator.serviceWorker;
  if (!workers) return null;
  const preview = environment === 'preview';
  let runningWorker = workers.controller;
  let installed = '';
  let available = '';
  const builds = () => preview ? 'Installed ' + (installed || 'checking…') +
    ' · Available ' + (available || 'unknown') : '';
  function report() {
    for (const el of document.querySelectorAll('[data-preview-builds]')) el.textContent = builds();
  }
  let lockedPair;
  if (preview && window.parent !== window) {
    // The parent coordinates a single deliberate "Update both" action.
    window.lockPreviewPeer = token => {
      if (lockedPair || workoutRunning() || document.body.inert || document.querySelector('.sheet:not([hidden])')) return null;
      document.body.inert = true;
      lockedPair = token;
      return {
        safe: () => lockedPair === token && !workoutRunning(),
        release() { lockedPair = null; document.body.inert = false; },
      };
    };
    workers.addEventListener('message', event => {
      if (event.data?.type === 'gym-confirm-peer' && event.ports[0]) {
        event.ports[0].postMessage(lockedPair && !workoutRunning() ? lockedPair : null);
      }
    });
  }
  workers.addEventListener('controllerchange', () => { runningWorker ||= workers.controller; });
  // Registration and update checks are independent of application startup.
  const base = new URL('./', location.href);
  const separate = preview && location.pathname === base.pathname + 'phone-app.html';
  const expectedScope = separate ? new URL('phone', base).href : base.href;
  // Recovery creates the narrower registration before opening the phone.
  // Never re-register the directory worker from a recovered frame.
  const register = () => separate ? workers.getRegistration(location.href) :
    workers.register(scriptURL('sw.js'), { scope: './', updateViaCache: 'none' });
  let registration = register().catch(() => null);
  const matches = (info, published) => info?.build === published.build &&
    info.version === published.version && info.environment === environment;
  const workerInfo = worker => workerMessage(worker, { type: 'gym-worker-info' }).catch(() => null);

  async function check() {
    if (preview) {
      installed ||= (await workerInfo(runningWorker))?.build || '';
      available = '';
      report();
    }
    let reg = await withTimeout(registration, 10000);
    if (!reg) {
      registration = register().catch(() => null);
      reg = await withTimeout(registration, 10000);
    }
    if (!reg || reg.scope !== expectedScope) throw new Error('Registration unavailable');
    if (!workers.controller && reg.installing) await waitForWorker(reg.installing, 'activated');
    if (!workers.controller) throw new Error('Waiting for first install');
    const url = new URL('Version', reg.scope);
    url.searchParams.set('check', Date.now());
    const published = await fetchUpdateMetadata(url);
    if (!validWebManifest(published, environment)) throw new Error('Invalid web update metadata');
    if (preview) {
      installed ||= (await workerInfo(runningWorker || workers.controller))?.build || 'legacy';
      available = published.build;
      report();
    }
    // Production can explicitly apply the current published build or a newer
    // display version. A production rollback takes effect on a normal relaunch.
    if (environment === 'production' && isNewer(APP_VERSION, published.version)) return null;

    if (matches(await workerInfo(workers.controller), published)) {
      return workers.controller === runningWorker ? null : { published, worker: workers.controller };
    }
    if (!matches(await workerInfo(reg.waiting), published)) {
      await withTimeout(reg.update(), 10000);
      if (reg.installing) await waitForWorker(reg.installing, 'installed');
    }
    const waiting = reg.waiting;
    if (!matches(await workerInfo(waiting), published)) throw new Error('Published web build is still unavailable');
    return { published, worker: waiting };
  }

  async function apply({ worker, published }, both = false) {
    if (workoutRunning()) return 'workout';
    if (document.hidden) return 'busy';
    // The full shell has downloaded by this point. Block new input during the
    // short activation handshake and recheck workout state before reloading.
    const inert = document.body.inert;
    let peerLock;
    let peer;
    let pair;
    if (both && preview) {
      const frames = window.parent.document.querySelectorAll('iframe');
      if (frames.length !== 2 || frames[0].contentWindow !== window) return 'busy';
      peer = frames[1].contentWindow;
      pair = crypto.randomUUID();
      peerLock = peer.lockPreviewPeer?.(pair);
      if (!peerLock) return 'busy';
    }
    document.body.inert = true;
    try {
      if (workers.controller !== worker) {
        const singlePhone = preview && window.parent !== window && window.parent.frames.length === 1;
        const result = await workerMessage(worker, { type: 'gym-activate', build: published.build, pair, singlePhone });
        if (result === 'busy') return 'busy';
        if (result !== 'accepted') throw new Error('Web update was not accepted');
        await waitForWorker(worker, 'activated');
      }
      if (!matches(await workerInfo(workers.controller), published)) throw new Error('Web build did not take control');
      if (workoutRunning() || (peerLock && !peerLock.safe())) return 'workout';
      if (document.hidden) return 'busy';
      if (environment === 'preview') {
        try { previewSession.setItem('updateInstalled', '1'); } catch { /* Optional confirmation. */ }
      }
      // Refresh the wrapper and its frames together, preserving the frame's
      // current demo account and other app parameters.
      if (environment === 'preview' && window.parent !== window) {
        let wrapper;
        try { wrapper = new URL(window.parent.location.href); } catch { /* Cross-origin embed. */ }
        const sameWrapper = new URL('phone.html', location.href);
        if (wrapper?.origin === sameWrapper.origin && wrapper.pathname === sameWrapper.pathname &&
            (pair || wrapper.searchParams.get('phones') !== '2')) {
          wrapper.search = location.search;
          wrapper.hash = location.hash;
          // WebKit can reuse a previous iframe navigation from memory before
          // the new worker sees it. Give both frames the verified build key.
          wrapper.searchParams.set('preview-build', published.build);
          if (pair) {
            wrapper.searchParams.set('phones','2');
            wrapper.searchParams.set('secondDemo', new URL(peer.location.href).searchParams.get('demo-account') || '');
          }
          window.parent.location.replace(wrapper.href);
          return 'reloading';
        }
      }
      location.reload();
      return 'reloading';
    } finally { peerLock?.release(); document.body.inert = inert; }
  }

  return { check, apply, builds };
}

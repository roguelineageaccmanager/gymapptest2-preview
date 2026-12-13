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
  let runningWorker = workers.controller;
  workers.addEventListener('controllerchange', () => { runningWorker ||= workers.controller; });
  // Registration and update checks are independent of application startup.
  const register = () => workers.register(scriptURL('sw.js'), { scope: './', updateViaCache: 'none' });
  let registration = register().catch(() => null);
  const matches = (info, published) => info?.build === published.build &&
    info.version === published.version && info.environment === environment;
  const workerInfo = worker => workerMessage(worker, { type: 'gym-worker-info' }).catch(() => null);

  async function check() {
    let reg = await withTimeout(registration, 10000);
    if (!reg) {
      registration = register().catch(() => null);
      reg = await withTimeout(registration, 10000);
    }
    if (!reg || !workers.controller) return null;
    const url = new URL('Version', reg.scope);
    url.searchParams.set('check', Date.now());
    const published = await fetchUpdateMetadata(url);
    if (!validWebManifest(published, environment)) throw new Error('Invalid web update metadata');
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

  async function apply({ worker, published }) {
    if (workoutRunning()) return 'workout';
    if (document.hidden) return 'busy';
    // The full shell has downloaded by this point. Block new input during the
    // short activation handshake and recheck workout state before reloading.
    const inert = document.body.inert;
    document.body.inert = true;
    try {
      if (workers.controller !== worker) {
        const result = await workerMessage(worker, { type: 'gym-activate', build: published.build });
        if (result === 'busy') return 'busy';
        if (result !== 'accepted') throw new Error('Web update was not accepted');
        await waitForWorker(worker, 'activated');
      }
      if (!matches(await workerInfo(workers.controller), published)) throw new Error('Web build did not take control');
      if (workoutRunning()) return 'workout';
      if (document.hidden) return 'busy';
      if (environment === 'preview') {
        try { previewSession.setItem('updateInstalled', '1'); } catch { /* Optional confirmation. */ }
      }
      // Refresh the single-phone wrapper as well, preserving the frame's
      // current demo account and other app parameters.
      if (environment === 'preview' && window.parent !== window) {
        let wrapper;
        try { wrapper = new URL(window.parent.location.href); } catch { /* Cross-origin embed. */ }
        const sameWrapper = new URL('phone.html', location.href);
        if (wrapper?.origin === sameWrapper.origin && wrapper.pathname === sameWrapper.pathname &&
            wrapper.searchParams.get('phones') !== '2') {
          wrapper.search = location.search;
          wrapper.hash = location.hash;
          window.parent.location.replace(wrapper.href);
          return 'reloading';
        }
      }
      location.reload();
      return 'reloading';
    } finally { document.body.inert = inert; }
  }

  return { check, apply };
}

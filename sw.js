// Install a complete, verified offline shell before offering a web update.
const VERSION = '5.5.2';
const ENVIRONMENT = 'preview';
// Generated together with Version by tools/sw-hash.mjs.
const BUILD = 'e327730ad357ca32';
const SHELL_HASH = '514655f992f559da74bea297e8908ddf3a226862759311d8307eb51cfe938135';
const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = ENVIRONMENT === 'preview' ? 'preview-tracker-' : 'tracker-';
const CACHE_SCOPE = '@' + encodeURIComponent(SCOPE.pathname);
const CACHE = CACHE_PREFIX + VERSION + '-' + BUILD + CACHE_SCOPE;
const VERIFIED_SHELL = new URL('__gym_verified_shell__', SCOPE);

const FILES = [
  'index.html',
  'phone.html',
  'dev-panel.css',
  'dev-panel.js',
  'manifest.json',
  'cloud-config.js',
  'css/app.css',
  'css/exercise-guide.css',
  'css/equipment-guide.css',
  'js/domain/exercise-guide-data.js',
  'js/domain/exercise-guide-search.js',
  'js/domain/equipment-guide-data.js',
  'js/domain/gym-basics.js',
  'js/ui/exercise-guide.js',
  'js/ui/equipment-guide.js',
  'js/ui/guide-library.js',
  'vendor/supabase.js',
  'js/main.js',
  'js/theme-boot.js',
  'js/version.js',
  'js/state.js',
  'js/native.js',
  'js/web-update.js',
  'js/workout-notification.js',
  'js/chat-retirement.js',
  'js/cloud/announcements.js',
  'js/cloud/food-vision.js',
  'js/cloud/food-diary.js',
  'js/cloud/roles.js',
  'js/ui/announcements.js',
  'js/web-push.js',
  'js/update-push.js',
  'js/ui/gym-dates.js',
  'js/domain/web-push.js',
  'js/firebase-config.js',
  'firebase-messaging-sw.js',
  'vendor/firebase-messaging.js',
  'vendor/firebase-messaging-worker.js',
  'vendor/firebase-LICENSE.txt',
  'vendor/firebase-THIRD-PARTY.txt',
  'js/core/dates.js',
  'js/core/dom.js',
  'js/core/router.js',
  'js/core/store.js',
  'js/core/text.js',
  'js/domain/backup.js',
  'js/domain/catalog.js',
  'js/domain/exercise-aliases.js',
  'js/domain/exercise-families.js',
  'js/domain/movement-groups.js',
  'js/domain/attachments.js',
  'js/domain/side-variants.js',
  'js/domain/body-regions.js',
  'js/domain/catalog-details.js',
  'js/domain/plate-loaded-exercises.js',
  'js/domain/machine-exercises.js',
  'vendor/free-exercise-db.js',
  'vendor/free-exercise-db-LICENSE.txt',
  'vendor/free-exercise-db-NOTICE.txt',
  'js/domain/gym-dates.js',
  'js/domain/set-setup.js',
  'js/domain/auto-warmup.js',
  'js/domain/logs.js',
  'js/domain/workout-launch.js',
  'js/core/section-tabs.js',
  'js/domain/calendar.js',
  'js/domain/nutrition.js',
  'js/domain/plan.js',
  'js/domain/plan-safety.js',
  'js/domain/exercises.js',
  'js/domain/exercise-logging.js',
  'js/domain/guide-media.js',
  'js/domain/measurement.js',
  'js/domain/release.js',
  'js/domain/rest-timer.js',
  'js/domain/rest-sounds.js',
  'js/ui/rest-sound-editor.js',
  'js/audio/rest_beep.wav',
  'js/audio/rest_chime.wav',
  'js/audio/rest_bell.wav',
  'js/domain/theme.js',
  'js/domain/settings.js',
  'js/domain/rotation.js',
  'js/domain/week-plan.js',
  'js/domain/appearance.js',
  'js/domain/weights.js',
  'js/domain/stats-insights.js',
  'js/cloud/client.js',
  'js/cloud/profile-pictures.js',
  'js/cloud/profile-banners.js',
  'js/cloud/gym-dates.js',
  'js/cloud/social.js',
  'js/cloud/activity.js',
  'js/cloud/themes.js',
  'js/cloud/sync.js',
  'js/ui/calendar.js',
  'js/ui/streak.js',
  'js/ui/crew.js',
  'js/ui/sharing.js',
  'js/ui/profile.js',
  'js/ui/profile-banner.js',
  'js/ui/profile-editors.js',
  'js/ui/rest-day-editor.js',
  'js/ui/graph.js',
  'js/ui/icons.js',
  'js/ui/food-library.js',
  'js/ui/package-scan.js',
  'vendor/food-scan/core-LICENSE.txt',
  'vendor/food-scan/core.wasm.js',
  'vendor/food-scan/deu.traineddata.gz',
  'vendor/food-scan/eng.traineddata.gz',
  'vendor/food-scan/tesseract-LICENSE.txt',
  'vendor/food-scan/worker-NOTICE.txt',
  'vendor/food-scan/worker.min.js',
  'vendor/food-scan/zxing-LICENSE.txt',
  'vendor/food-scan/zxing.min.js',
  'js/domain/food-label.js',
  'js/barcode-worker.js',
  'js/domain/food-diary.js',
  'vendor/bls-foods.json',
  'vendor/BLS-NOTICE.txt',
  'js/ui/plan.js',
  'js/ui/exercise-picker.js',
  'js/ui/choice.js',
  'js/ui/session.js',
  'js/ui/settings.js',
  'js/ui/patch-notes.js',
  'js/ui/keyboard.js',
  'js/ui/sliders.js',
  'js/ui/color-picker.js',
  'js/ui/tutorial.js',
  'js/ui/seg-tabs.js',
  'js/ui/plan-attention.js',
  'js/ui/rotation.js',
  'js/ui/week-plan.js',
  'js/ui/friend-meals.js',
  'js/cloud/shared-meals.js',
  'js/ui/owner-tools.js',
  'js/cloud/owner.js',
  'js/ui/sheet.js',
  'js/ui/stats.js',
  'js/ui/diet.js',
  'js/meal-worker.js',
  'js/domain/meal-scanner.js',
  'vendor/meal/NOTICE.txt',
  'vendor/meal/TensorFlow-LICENSE.txt',
  'vendor/meal/TorchVision-LICENSE.txt',
  'vendor/meal/cpu.js.LEGAL.txt',
  'vendor/meal/cpu.js',
  'vendor/meal/squeezenet11.bin',
  'js/ui/strength.js',
  'js/ui/body-geometry.js',
  'js/domain/ranks.js',
  'js/domain/shared-ranks.js',
  'js/domain/rank-models.js',
  'js/domain/rank-benchmarks.js',
  'vendor/body-highlighter-LICENSE.txt',
  'js/ui/progress.js',
  'js/ui/progress-comments.js',
  'js/ui/emoji-picker.js',
  'js/domain/emoji.js',
  'vendor/emoji-data.js',
  'vendor/Unicode-LICENSE.txt',
  'js/domain/progress.js',
  'js/cloud/progress.js',
  'js/cloud/demo-progress.js',
  'js/ui/theme.js',
  'js/ui/today.js',
  'fonts/geist-variable.woff2',
  'fonts/inter-400.woff',
  'fonts/inter-600.woff',
  'fonts/inter-800.woff',
  'fonts/inter-display-800.woff',
  'rest.png',
  'snake-loading.gif',
  'snake-still.png',
  'icon-192.png',
  'icon-512.png',
  'icon-192-maskable.png',
  'icon-512-maskable.png',
];

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
const hexDigest = async bytes =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');

async function installShell() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  let staging = false;
  try {
    const { signal } = controller;
    const manifest = await fetch(new URL('Version?install=' + BUILD, SCOPE), { cache: 'no-store', signal });
    if (!manifest.ok) throw new Error('Published web update metadata is unavailable');
    const release = await manifest.json();
    if (release?.build !== BUILD || release.environment !== ENVIRONMENT || release.version !== VERSION) {
      throw new Error('Worker and published web update metadata do not match');
    }
    const cache = await caches.open(CACHE);
    // A republished build can match the still-active worker while another build
    // is waiting. Reuse an already verified shell without replacing it.
    if (await cache.match(VERIFIED_SHELL)) return;
    staging = true;
    await cache.addAll(FILES.map(file => new Request(new URL(file, SCOPE), { cache: 'reload', signal })));
    // A successful HTTP response can still be from a different Pages deployment.
    // Read one file at a time so validation doesn't hold the whole shell in memory.
    let contents = '';
    for (const file of FILES) {
      const response = await cache.match(new URL(file, SCOPE));
      const bytes = await response.arrayBuffer();
      const canonical = /\.(?:css|html|js|json|txt)$/.test(file)
        ? encoder.encode(decoder.decode(bytes).replace(/\r\n/g, '\n')) : bytes;
      contents += file + '\0' + await hexDigest(canonical) + '\n';
    }
    if (await hexDigest(encoder.encode(contents)) !== SHELL_HASH) throw new Error('Offline shell did not match the deployed build');
    await cache.put(VERIFIED_SHELL, new Response(BUILD));
  } catch (error) {
    if (staging) await caches.delete(CACHE);
    throw error;
  } finally { clearTimeout(timer); }
}

self.addEventListener('install', event => event.waitUntil(installShell()));

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    if (!self.registration.installing && !self.registration.waiting) {
      await Promise.all(keys.filter(key => key !== CACHE && key.startsWith(CACHE_PREFIX) && key.endsWith(CACHE_SCOPE))
        .map(key => caches.delete(key)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const reply = event.ports[0];
  const type = event.data?.type;
  if (!reply) return; // Old preview pages can send a background skip-waiting message.
  if (type === 'gym-worker-info') {
    reply.postMessage({ version: VERSION, build: BUILD, environment: ENVIRONMENT });
    return;
  }
  if (type !== 'gym-activate' || event.data.build !== BUILD || !event.source?.url) return;
  event.waitUntil((async () => {
    const source = event.source;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const inScope = client => client.url.startsWith(SCOPE.href);
    const wrapper = new URL('phone.html', SCOPE).pathname;
    // The preview wrapper contains no workout state. Its app frames are
    // separate clients and still count, including both frames in Two phones.
    const otherApp = client => client.id !== source.id && inScope(client) &&
      !(ENVIRONMENT === 'preview' && new URL(client.url).pathname === wrapper);
    if (!inScope(source) || source.visibilityState !== 'visible' || windows.some(otherApp)) {
      reply.postMessage('busy');
      return;
    }
    await self.skipWaiting();
    reply.postMessage('accepted');
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Only pinned exercise images enter this bounded, optional media cache.
  if (event.request.method === 'GET' && url.href.startsWith('https://raw.githubusercontent.com/yuhonas/free-exercise-db/f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5/exercises/') && url.pathname.endsWith('.jpg')) {
    event.respondWith(caches.open('exercise-media-v1').then(async cache => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const response = await fetch(event.request);
      if (response.ok) {
        // Media quota errors must never prevent display or break the shell cache.
        try {
          await cache.put(event.request, response.clone());
          const keys = await cache.keys();
          await Promise.all(keys.slice(0, Math.max(0, keys.length - 80)).map(key => cache.delete(key)));
        } catch { /* optional media cache */ }
      }
      return response;
    }));
    return;
  }
  // Only the app's own files; Supabase and GitHub requests always go to the network.
  if (event.request.method !== 'GET' || !url.href.startsWith(SCOPE.href)) return;
  if (url.pathname === SCOPE.pathname + 'Version' || url.pathname === VERIFIED_SHELL.pathname ||
      url.pathname === SCOPE.pathname + 'refresh-preview.html') return;
  if (url.href.startsWith(new URL('assets/guide/', self.registration.scope).href) && url.pathname.endsWith('.webp')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      const match = await cache.match(event.request);
      if (match) return match;
      const response = await fetch(event.request);
      if (response.ok) {
        try { await cache.put(event.request, response.clone()); } catch { /* Optional illustration cache. */ }
      }
      return response;
    }));
    return;
  }
  const cacheKey = event.request.mode === 'navigate' && url.pathname === SCOPE.pathname
    ? new URL('index.html', SCOPE) : event.request;
  event.respondWith(
    caches.open(CACHE).then(cache => cache.match(cacheKey, { ignoreSearch: true })).then(hit => hit || fetch(event.request)),
  );
});

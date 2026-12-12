// Offline support for the web version: the app shell is cached per version.
// A new version installs in the background and takes over when the user taps
// "Install update" in Settings (the page sends 'skip-waiting').
const VERSION = '5.5.2';
// Hash of the cached files (tools/sw-hash.mjs), so every change re-caches.
const BUILD = '3abf38a0ee76-p6550e0';
const CACHE = 'preview-tracker-' + VERSION + '-' + BUILD;
// Chat push delivery is retired in this client.

const FILES = [
  './',
  'index.html',
  'phone.html',
  'dev-panel.css',
  'dev-panel.js',
  'manifest.json',
  'cloud-config.js',
  'css/app.css',
  'vendor/supabase.js',
  'js/main.js',
  'js/theme-boot.js',
  'js/version.js',
  'js/state.js',
  'js/native.js',
  'js/preview-refresh.js',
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
  'js/domain/calendar.js',
  'js/domain/nutrition.js',
  'js/domain/plan.js',
  'js/domain/plan-safety.js',
  'js/domain/exercises.js',
  'js/domain/exercise-logging.js',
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

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('preview-tracker-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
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
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/Version')) return;
  event.respondWith(
    caches.open(CACHE).then(cache => cache.match(event.request, { ignoreSearch: true })).then((hit) => hit || fetch(event.request)),
  );
});

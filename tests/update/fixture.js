// Real files and real workers, on loopback only. No account or Supabase needed.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { expect } from '@playwright/test';
import { updateArtifacts } from '../../tools/sw-hash.mjs';

export const environment = JSON.parse(readFileSync('Version')).environment;
export const scopePath = environment === 'preview' ? '/gymapptest2-preview/' : '/gymapptest2/';
export const version = JSON.parse(readFileSync('Version')).version;
export const sibling = environment === 'preview' ? 'production' : 'preview';

const mime = {
  '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.webp':'image/webp', '.png':'image/png', '.gif':'image/gif', '.woff':'font/woff', '.woff2':'font/woff2',
};
const base = resolve('.');
const saved = new Map();
const read = (root, path) => {
  const full = join(root, path);
  if (!saved.has(full)) saved.set(full, readFileSync(full));
  return saved.get(full);
};

export function build(revision, { env = environment, display = version, native = false, ignoresActivation = false } = {}) {
  const root = env === environment ? base : process.env.GYM_UPDATE_SIBLING_REPO || base;
  const assets = new Map();
  const file = path => assets.get(path) ?? read(root, path);
  const mark = contents => Buffer.from(contents);
  assets.set('cloud-config.js', mark('window.GYM_CLOUD_CONFIG = null;\n'));
  const marker = '<meta name="test-revision" content="' + revision + '">';
  const html = file('index.html').toString().replace('</head>', marker + '</head>');
  assets.set('index.html', mark(native ? html.replace("connect-src 'self'", "connect-src 'self' https://api.github.com") : html));
  if (env === 'preview' && (env === environment || root !== base)) {
    assets.set('phone.html', mark(file('phone.html').toString().replace('</head>', marker + '</head>')));
  }
  assets.set('js/version.js', mark(file('js/version.js').toString()
    .replace(/APP_VERSION = '[^']+'/, "APP_VERSION = '" + display + "'")
    + "\nexport const fixtureRevision = '" + revision + "';\n"));
  const includesNewModule = revision !== 'A';
  if (includesNewModule) assets.set('js/update-fixture-optional.js', mark("export default '" + revision + "';\n"));
  let source = file('sw.js').toString().replace(/const VERSION = '[^']+'/m, "const VERSION = '" + display + "'")
    .replace(/const ENVIRONMENT = '[^']+'/m, "const ENVIRONMENT = '" + env + "'");
  if (includesNewModule) source = source.replace("  'js/version.js',", "  'js/version.js',\n  'js/update-fixture-optional.js',");
  if (ignoresActivation) source = source.replace("type !== 'gym-activate'", "type !== 'unsupported-activation'");
  const { worker, manifest } = updateArtifacts(source, file);
  assets.set('sw.js', mark(worker));
  assets.set('Version', mark(manifest));
  return { file, identity: JSON.parse(manifest), revision };
}

export function legacy(root) {
  // The installed worker verifies the published cloud-config.js too. Restrict
  // the document and worker to loopback without changing any archived bytes.
  return {
    file: path => read(root, path),
    headers: { 'content-security-policy': "default-src 'self'; img-src 'self' data: blob:" },
  };
}

export async function server(initial) {
  const active = new Map([[scopePath, initial]]);
  let override;
  const requests = [];
  const listener = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const scope = Array.from(active.keys()).find(prefix => url.pathname.startsWith(prefix));
    if (!scope) { res.writeHead(404).end(); return; }
    const path = url.pathname.slice(scope.length) || 'index.html';
    if (!/^[\w./-]+$/.test(path) || path.includes('..')) { res.writeHead(404).end(); return; }
    requests.push({ path, scope, query: url.searchParams });
    try {
      const fixture = active.get(scope);
      const response = await override?.({ path, query: url.searchParams, scope, fixture });
      if (res.destroyed) return;
      const body = response?.body ?? fixture.file(path);
      res.writeHead(response?.status || 200, {
        'content-type': mime[extname(path)] ?? 'application/octet-stream',
        'cache-control': 'max-age=600',
        ...fixture.headers,
      });
      res.end(body);
    } catch { if (!res.destroyed) res.writeHead(404).end(); }
  });
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + listener.address().port;
  return {
    origin, url: origin + scopePath, requests,
    publish: (fixture, scope = scopePath) => active.set(scope, fixture),
    override: handler => { override = handler; },
    close: () => { listener.closeAllConnections(); return new Promise(resolve => listener.close(resolve)); },
  };
}

export const workerReady = surface => surface.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
export async function manualCheck(surface) {
  await surface.locator('#loadingScreen').waitFor({ state: 'detached' });
  await surface.evaluate(() => dispatchEvent(new CustomEvent('gym:check-update', { detail: { manual: true } })));
}
export const decline = surface => surface.getByRole('button', { name: 'Later', exact: true }).click();
export async function openOffer(surface) {
  const banner = surface.locator('#updateBanner');
  await expect(banner).toBeVisible();
}
export const applyOffer = surface => surface.locator('#updateBanner').click();

export async function expectRevision(surface, revision) {
  await expect(surface.locator('meta[name=test-revision]')).toHaveAttribute('content', revision);
  const includesNewModule = revision !== 'A';
  expect(await surface.evaluate(async added => ({
    main: (await import('./js/version.js')).fixtureRevision,
    added: added ? (await import('./js/update-fixture-optional.js')).default : null,
  }), includesNewModule)).toEqual({ main: revision, added: includesNewModule ? revision : null });
}

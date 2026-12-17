// Minimal static server for local testing: `npm run serve` -> http://127.0.0.1:4173
// With GYM_CLOUD_URL and GYM_CLOUD_KEY set, /cloud-config.js points the app at
// that Supabase project instead, and the page's CSP allows exactly that address
// (used by the end-to-end tests against the local database).
// Serves only the files the app ships, and only to localhost (no DNS rebinding).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, posix, resolve } from 'node:path';
import { updateArtifacts } from './sw-hash.mjs';

const root = resolve('.');
const port = Number(process.env.PORT || 4173);
const basePath = process.env.BASE_PATH || '/';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.woff': 'font/woff', '.svg': 'image/svg+xml', '': 'application/json' };
const shipped = /^(index\.html|phone\.html|machine-types\.html|icon-briefs\.html|docs\/exercise-art\/(?:briefs\.js|positions\.md)|refresh-preview\.html|dev-panel\.(?:css|js)|sw\.js|firebase-messaging-sw\.js|manifest\.json|Version|cloud-config\.js|[\w-]+\.(png|gif)|assets\/guide\/[\w/-]+\.webp|(css|js|vendor|fonts)\/[\w./-]+)$/;
const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
const local = new Map();
if (process.env.GYM_CLOUD_URL) {
  const url = process.env.GYM_CLOUD_URL, ws = url.replace(/^http/, 'ws');
  const config = JSON.stringify({ url, anonKey: process.env.GYM_CLOUD_KEY });
  local.set('cloud-config.js', Buffer.from('window.GYM_CLOUD_CONFIG = ' + config + ';\n'));
  local.set('index.html', Buffer.from(readFileSync('index.html', 'utf8')
    .replace("connect-src 'self'", `connect-src 'self' ${url} ${ws}`)));
  const { worker, manifest } = updateArtifacts(readFileSync('sw.js', 'utf8'), path => local.get(path) || readFileSync(path));
  local.set('sw.js', worker);
  local.set('Version', manifest);
}

createServer(async (req, res) => {
  if (!hosts.has(req.headers.host)) { res.writeHead(421).end(); return; }
  let path;
  try {
    const requested = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!requested.startsWith(basePath)) { res.writeHead(404).end('Not found'); return; }
    path = posix.normalize(requested.slice(basePath.length)).replace(/^\/+/, '');
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (path === '' || path === '.') path = 'index.html';
  if (path.split('/').includes('..') || !shipped.test(path)) { res.writeHead(404).end('Not found'); return; }
  try {
    const body = local.get(path) ?? await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Serving on http://127.0.0.1:${port}`));

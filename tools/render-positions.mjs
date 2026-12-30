// Offline driver. Only these files from the original flat library are needed.
// Playwright intercepts all requests. No network server or app session is used.
import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CATALOG } from '../js/domain/catalog.js';
import { exerciseId } from '../js/domain/exercises.js';
import { setupAttachments, artworkPositions } from '../js/domain/attachments.js';
import { getGuideMedia } from '../js/domain/guide-media.js';

const arg = (key, defaultValue) =>
  process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : defaultValue;
const read = (path) => fs.readFileSync(path, 'utf8');
async function writeAsset(path, data) {
  fs.mkdirSync(dirname(path), { recursive: true });
  // File indexers can briefly hold a previous copy open on Windows.
  for (let retry = 0; ; retry++) {
    try {
      await fs.promises.writeFile(path, data);
      return;
    } catch (error) {
      if (retry === 3 || !['EBUSY', 'EPERM', 'UNKNOWN'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * (retry + 1)));
    }
  }
}
const patch = (text, from, to) => {
  if (!text.includes(from)) throw Error('Incompatible library source at ' + from);
  return text.replace(from, to);
};
function sourceFiles() {
  const rig = resolve(arg('--rig', process.env.GYM_ART_RIG || '../library/source/tools/guide-media/render'));
  if (!fs.existsSync(resolve(rig, 'man.mjs')))
    throw Error(
      'Missing original flat figure. Pass --rig to its render directory. See docs/exercise-art/positions.md',
    );
  const three = resolve(arg('--three') || dirname(fileURLToPath(import.meta.resolve('three'))) + '/..');
  const files = new Map();
  for (const name of ['kit', 'figure', 'flesh', 'lines', 'man'])
    files.set('/' + name + '.mjs', read(resolve(rig, name + '.mjs')));
  for (const name of ['position-art', 'position-scene'])
    files.set('/' + name + '.mjs', read(new URL('./' + name + '.mjs', import.meta.url)));
  for (const file of [
    'build/three.module.js',
    'build/three.core.js',
    'examples/jsm/geometries/RoundedBoxGeometry.js',
    'examples/jsm/utils/BufferGeometryUtils.js',
  ]) {
    files.set('/' + file, read(resolve(three, file)));
  }
  // Preserve alpha in both shader passes, including the four edge samples.
  let ink = patch(
    files.get('/lines.mjs'),
    'scene.background = new THREE.Color().setHex(background, THREE.LinearSRGBColorSpace);',
    'scene.background = null;',
  );
  ink = patch(ink, 'float s = 0.; vec3 col = vec3(0.);', 'vec4 col = vec4(0.);');
  ink = patch(
    ink,
    's += e; col += texture2D(t, u + o).rgb; } col /= 4.; gl_FragColor = vec4(mix(col, vec3(.055), s / 4.), 1.);',
    'col += mix(texture2D(t, u + o), vec4(vec3(.055), 1.), e); } gl_FragColor = col * .25;',
  );
  files.set('/lines.mjs', ink);
  // Expose the very same hand and foot meshes for the detail camera. A planted
  // sole takes its normal from the plate rather than the angle of the shin.
  let man = files.get('/man.mjs');
  man = patch(
    man,
    'if (down.length() < .2) down = flat(V(0, -1, 0), toe); down.normalize();',
    'if (down.length() < .2) down = flat(V(0, -1, 0), toe); down.normalize(); if(j.p.sole) down.copy(V(...j.p.sole));',
  );
  // A vertical rail keeps the thumb up through the pull. A parallel bar
  // keeps it pointing forward below the body and back overhead.
  man = patch(man, 'thumb.dot(F.z) < 0', 'thumb.dot(Math.abs(grip.y)>.9 ? V(0,1,0) : V(0,0,p.y>0?-1:1)) < 0');
  man = patch(man, 'hand(k, j, n, F, f);', 'j["fore"+n] = F; hand(k, j, n, F, f);');
  files.set('/man.mjs', man + '\nexport {hand,foot};');
  return files;
}

export function positions() {
  const jobs = new Map();
  for (const entry of CATALOG) {
    const name = exerciseId(entry.name);
    const fixed = { 'narrow stance leg press': 'feetNarrow', 'wide stance leg press': 'feetWide' }[name];
    for (const a of [undefined, ...setupAttachments(name, entry.unilateral).slice(1)]) {
      const ids = fixed || name.endsWith('leg extension') ? [undefined] : artworkPositions(name, a, entry.unilateral);
      for (const grip of ids) {
        const art = getGuideMedia('exercise', name, a, grip);
        const files = [...art.images, art.thumbnail, ...(art.closeup ? [art.closeup] : [])].map((url) => {
          if (!new URL(url).pathname.includes('/assets/guide/positions/')) throw Error(url);
          return fileURLToPath(url);
        });
        jobs.set(files[0], { name, g: fixed || grip, files });
      }
    }
  }
  return [...jobs.values()];
}

export async function renderPositions() {
  const files = sourceFiles(),
    selected = new RegExp(arg('--only', ''));
  const jobs = positions().filter(({ name, g }) => selected.test(name + '--' + g));
  if (!jobs.length) throw Error('No matching position. Use normalized names with spaces.');
  const gpu = arg('--gpu', process.platform === 'win32' ? 'd3d11' : 'swiftshader');
  const browser = await chromium.launch({
    channel: process.env.GYM_TEST_BROWSER_CHANNEL || undefined,
    args: [
      '--use-angle=' + gpu,
      '--ignore-gpu-blocklist',
      gpu === 'swiftshader' ? '--enable-unsafe-swiftshader' : '--enable-gpu',
    ],
  });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (err) => console.error(err.message));
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script>',
        });
      if (!files.has(path)) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: files.get(path) });
    });
    await page.goto('http://127.0.0.1/');
    await page.evaluate(async () => {
      window.draw = (await import('/position-scene.mjs')).draw;
    });
    for (const { name, g, files: paths } of jobs) {
      console.log(name, g || 'fixed');
      const data = await page.evaluate(
        ([n, g, detail]) => window.draw(n, g, detail),
        [name, g, paths.length === 4],
      );
      for (const [i, path] of paths.entries()) {
        await writeAsset(path, Buffer.from(data[i], 'base64'));
      }
    }
  } finally {
    await browser.close();
  }
}

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
const APP_VERSION = '5.7.0'; // Synthetic bundled release for the production tour scenarios.

const root = fileURLToPath(new URL('../../', import.meta.url));
const screenshotDir = process.env.GYM_GUIDE_SCREENSHOTS;
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.woff': 'font/woff', '.woff2': 'font/woff2' };
const errors = new Map();
let origin, server;

test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = url.pathname;
    if (pathname === '/js/version.js') {
      const source = await readFile(resolve(root, 'js/version.js'), 'utf8');
      res.writeHead(200, { 'content-type': types['.js'] });
      res.end(source.replace(/APP_VERSION = '[^']+'/, "APP_VERSION = '" + APP_VERSION + "'"));
      return;
    }
    if (pathname === '/fixture-guide-photo.svg') {
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect x="20" y="12" width="110" height="96" fill="#584997"/><path d="M37 78h76m-76-12h76m-76-12h76" stroke="#ded8f4" stroke-width="8"/></svg>');
      return;
    }
    if (pathname.includes('..') || !/^\/(?:js|css|fonts|vendor|tests\/equipment-guide)\/[\w./-]+$/.test(pathname)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(resolve(root, '.' + pathname));
      res.writeHead(200, { 'content-type': types[extname(pathname)] || 'application/octet-stream',
        'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});

test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
});

test.beforeEach(async ({ context, page }) => {
  errors.set(page, []);
  page.on('pageerror', error => errors.get(page).push(error.message));
  await context.route(url => url.origin !== origin, route => route.abort());
});

test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  errors.delete(page);
});

async function open(page, query = '') {
  await page.goto(origin + '/tests/equipment-guide/fixture.html' + query);
  await expect(page.locator('html')).toHaveAttribute('data-fixture-ready', '1');
}

async function library(page) {
  await page.getByRole('button', { name: 'Exercise Guide', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Exercise Guide' });
  await expect(sheet).toBeVisible();
  return sheet;
}

async function screenshot(page, sheet, file) {
  if (!screenshotDir) return;
  await expect(sheet).toHaveCSS('opacity', '1');
  await page.screenshot({ path: resolve(screenshotDir, file), animations: 'disabled' });
}

test('visual browsing preserves filtering, scroll, and focus when returning with browser Back', async ({ page }) => {
  await open(page);
  const sheet = await library(page);
  const search = sheet.getByRole('searchbox', { name: 'Search equipment' });
  await sheet.getByRole('button', { name: 'Machines', exact: true }).click();
  await search.fill('machine');
  const tile = sheet.getByRole('button', { name: 'Calf raise machine', exact: true });
  await tile.scrollIntoViewIfNeeded();
  const body = sheet.locator('.sheet-body');
  const scroll = await body.evaluate(element => element.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await tile.click();
  const detail = page.getByRole('dialog', { name: 'Calf raise machine' });
  await expect(detail.getByRole('heading', { name: 'How to spot it' })).toBeVisible();
  await page.goBack();
  await expect(detail).toHaveCount(0);
  await expect(search).toHaveValue('machine');
  await expect(sheet.getByRole('button', { name: 'Machines', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(tile).toBeFocused();
  await expect.poll(() => body.evaluate(element => element.scrollTop)).toBe(scroll);
  await search.fill('unknown xyz');
  await expect(sheet.getByText('No matches.', { exact: false })).toBeVisible();
});

test('compatible exercises and Exercise search open Agent A previews without a select callback', async ({ page }) => {
  await open(page);
  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  const sheet = await library(page);
  await sheet.getByRole('button', { name: 'Leg extension machine', exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Leg extension machine' });
  await details.getByRole('button', { name: 'Leg Extension', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Leg Extension', exact: true });
  await expect(preview.getByText('Agent A preview fixture')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-fixture-select-callback', 'false');
  await preview.getByRole('button', { name: 'Back' }).click();
  await details.getByRole('button', { name: 'Back' }).click();
  await sheet.getByRole('tab', { name: 'Exercises' }).click();
  await sheet.getByRole('searchbox', { name: 'Search exercises' }).fill('pull');
  await sheet.getByRole('button', { name: 'Lat Pulldown' }).click();
  await expect(page.getByRole('dialog', { name: 'Lat Pulldown' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-fixture-select-callback', 'false');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(saved);
});

test('attachment lookup, related equipment, media fallback, and available media', async ({ page }) => {
  await open(page, '?media');
  const sheet = await library(page);
  const mediaTile = sheet.getByRole('button', { name: 'Weight-stack machine', exact: true });
  await expect(mediaTile.locator('[data-photo-ready]')).toHaveCount(1);
  await mediaTile.click();
  const stack = page.getByRole('dialog', { name: 'Weight-stack machine' });
  await expect(stack.getByRole('img', { name: 'Test card for a weight stack' })).toBeVisible();
  await stack.getByRole('button', { name: 'Back' }).click();
  await sheet.getByRole('button', { name: 'Attachments', exact: true }).click();
  await sheet.getByRole('searchbox', { name: 'Search equipment' }).fill('triceps rope');
  await sheet.getByRole('button', { name: 'Rope', exact: true }).click();
  const rope = page.getByRole('dialog', { name: 'Rope', exact: true });
  await expect(rope.getByRole('heading', { name: 'Grip or fit' })).toBeVisible();
  await expect(rope.locator('.guide-visual img')).toHaveCount(0);
  await expect(rope.locator('.guide-drawing')).toBeVisible();
  await rope.getByRole('button', { name: 'Short rope' }).click();
  await expect(page.getByRole('dialog', { name: 'Short rope' })).toBeVisible();
});

test('missing information and missing integrations have visible recovery paths', async ({ page }) => {
  await open(page, '?without');
  await page.getByRole('button', { name: 'Missing equipment' }).click();
  const fallback = page.getByRole('dialog', { name: 'Guide details unavailable' });
  await fallback.getByRole('button', { name: 'Browse equipment' }).click();
  const sheet = page.getByRole('dialog', { name: 'Exercise Guide' });
  await sheet.getByRole('tab', { name: 'Exercises' }).click();
  await expect(sheet.getByText('Exercise previews and search are unavailable', { exact: false })).toBeVisible();
  await sheet.getByRole('tab', { name: 'Equipment' }).click();
  await sheet.getByRole('button', { name: 'Weight-stack machine', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'Weight-stack machine' });
  await expect(detail.getByText('Leg Extension', { exact: true })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Leg Extension', exact: true })).toHaveCount(0);
});

test('already loaded guide and attachment details remain readable offline', async ({ page, context }) => {
  await open(page, '?media');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Attachment details' }).click();
  const detail = page.getByRole('dialog', { name: 'Rope', exact: true });
  await expect(detail.getByRole('heading', { name: 'How to spot it' })).toBeVisible();
  await expect(detail.locator('.guide-drawing')).toBeVisible();
  await expect(detail.getByText('Triceps Pushdown', { exact: true })).toBeVisible();
});

test('Basics expands by keyboard and links to the loading comparison and attachments', async ({ page }) => {
  await open(page, '?section=basics');
  const sheet = await library(page);
  const tab = sheet.getByRole('tab', { name: 'Basics' });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(tab).toBeFocused();
  await tab.press('ArrowLeft');
  await expect(sheet.getByRole('tab', { name: 'Equipment' })).toBeFocused();
  await tab.click();
  const topic = sheet.locator('summary').filter({ hasText: 'Do I add both dumbbell weights?' });
  await topic.focus();
  await topic.press('Enter');
  await expect(sheet.getByText('For a pair of 12 kg dumbbells', { exact: false })).toBeVisible();
  await sheet.getByText('What is weight-stack vs plate-loaded?').click();
  await sheet.getByRole('button', { name: 'Compare machine loading' }).click();
  const compare = page.getByRole('dialog', { name: 'Compare loading' });
  await expect(compare.getByRole('heading', { name: 'Weight-stack machine' })).toBeVisible();
  await expect(compare.getByRole('heading', { name: 'Plate-loaded machine' })).toBeVisible();
  await compare.getByRole('button', { name: 'Back' }).click();
  await sheet.getByText('What is a cable attachment?').click();
  await sheet.getByRole('button', { name: 'Browse attachments' }).click();
  await expect(sheet.getByRole('button', { name: 'Attachments', exact: true })).toBeFocused();
  await expect(sheet.getByRole('button', { name: 'D-handle', exact: true })).toHaveAccessibleDescription('D-shaped frame or strap');
});

for (const [width, query] of [[320, '?theme=light&clear&highlight'], [360, '?glass'], [375, ''], [412, '?theme=light']]) {
  test(`wraps long labels and keeps the grid usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, query);
    const sheet = await library(page);
    await sheet.getByRole('button', { name: 'Attachments', exact: true }).click();
    const tile = sheet.getByRole('button', { name: 'Multi-grip parallel bar', exact: true });
    await tile.scrollIntoViewIfNeeded();
    const box = await tile.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await tile.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const columns = await sheet.locator('.guide-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' '));
    expect(columns).toHaveLength(2);
    if (query.includes('clear')) {
      await expect(tile.locator('.guide-visual')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(sheet.getByRole('button', { name: 'Attachments', exact: true })).toHaveCSS('background-color', 'rgb(219, 177, 233)');
    }
  });
}

test('fresh install with production tour scheduling enabled can open the tutorial manually', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await page.clock.install();
  await open(page, '?automatic');
  await page.clock.runFor(1400);
  await expect(page.locator('.coach')).toHaveCount(0);
  expect(await page.evaluate(version => ({
    automated: navigator.webdriver,
    tour: localStorage.getItem('gymTrackerPreview:gym:tutorial-seen'),
    release: localStorage.getItem('gymTrackerPreview:whatsNew:' + version),
  }), APP_VERSION)).toEqual({ automated: false, tour: null, release: '1' });
  await page.getByRole('button', { name: 'Show the app tour' }).click();
  await page.clock.runFor(300);
  await expect(page.getByRole('heading', { name: 'Welcome to Gym Tracker!' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('gymTrackerPreview:gym:tutorial-seen'))).toBe('1');
});

test('returning users retain What’s New and can replay it after dismissal', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    localStorage.setItem('gymTrackerPreview:gym:tutorial-seen', '1');
  });
  await page.clock.install();
  await open(page, '?automatic');
  await page.clock.runFor(2000);
  const updateHeading = page.getByRole('heading', { name: /What’s new in/ });
  await expect(updateHeading).toBeVisible();
  await page.getByRole('button', { name: 'Skip tour' }).click();
  await page.clock.runFor(400);
  await page.reload();
  await page.clock.runFor(1500);
  await expect(page.locator('.coach')).toHaveCount(0);
  await page.getByRole('button', { name: 'Replay update tour' }).click();
  await page.clock.runFor(2000);
  await expect(updateHeading).toBeVisible();
});

test('a returning account without a tutorial flag gets What’s New without marking the manual tour complete', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    localStorage.setItem('gymTrackerPreview:gymCustomWorkouts', JSON.stringify({Push:[{name:'Leg Press',sets:2}]}));
  });
  await page.clock.install();
  await open(page, '?automatic');
  await page.clock.runFor(2000);
  await expect(page.getByRole('heading', { name: /What’s new in/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('gymTrackerPreview:gym:tutorial-seen'))).toBeNull();
});

test('an account gate still prevents opening the manual tour', async ({ page }) => {
  await open(page, '?gated');
  await page.evaluate(async () => (await import('/js/ui/tutorial.js')).openTutorial());
  await expect(page.locator('.coach')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('gymTrackerPreview:gym:tutorial-seen'))).toBeNull();
});

test('capture the guide at phone width', async ({ page }) => {
  await open(page);
  const sheet = await library(page);
  await screenshot(page, sheet, 'gym-guide-equipment.png');
  await sheet.getByRole('button', { name: 'Compare machine loading' }).click();
  const compare = page.getByRole('dialog', { name: 'Compare loading' });
  await expect(compare.getByRole('heading', { name: 'Weight-stack machine' })).toBeVisible();
  await screenshot(page, compare, 'gym-guide-machine-comparison.png');
  await compare.getByRole('button', { name: 'Back' }).click();
  await sheet.getByRole('button', { name: 'Attachments', exact: true }).click();
  await sheet.getByRole('button', { name: 'D-handle', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'D-handle', exact: true });
  await expect(detail.getByRole('heading', { name: 'Grip or fit' })).toBeVisible();
  await screenshot(page, detail, 'gym-guide-attachment.png');
  await detail.getByRole('button', { name: 'Back' }).click();
  await sheet.getByRole('tab', { name: 'Basics' }).click();
  await sheet.getByText('What are sets and reps?').click();
  await expect(sheet.getByText('A rep is one repeat', { exact: false })).toBeVisible();
  await screenshot(page, sheet, 'gym-guide-basics.png');
});

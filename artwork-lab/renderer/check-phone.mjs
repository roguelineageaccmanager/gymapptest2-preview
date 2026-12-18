/* global process, document, window, console, URL */
// Real picker in an isolated browser context. Intercept reads only. The paths in
// js/domain/guide-media.js and the files under assets/guide are never modified.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const file = (p) => fileURLToPath(new URL(p, import.meta.url))
const dir = file('../comparisons/mobile/')
const widths = [320, 360, 375, 390, 412, 430]
const grips = ['overhand', 'wide', 'underhand']
const themes = { dark: 'graphite', light: 'ultra-white', glass: 'ultra-white-glass', custom: 'custom' }
const originalOnly = process.argv.includes('--original')
const pageURL = 'http://127.0.0.1:4276/app.html'
const fixture = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="css/app.css"><link rel="stylesheet" href="css/exercise-guide.css">
<link rel="stylesheet" href="artwork-lab/review/phone.css"></head>
<body><div id="app"><button id="open" style="opacity:0">Open</button></div>
<div id="session" hidden></div><div id="sheetRoot"></div>
<script type="module">
import './js/ui/guide-library.js';
import { libraryEntry, exactEntry, configureLibraryExercise } from './js/ui/exercise-picker.js';
import { openExerciseGuide } from './js/ui/exercise-guide.js';
import { THEME_SETS } from './js/domain/appearance.js';
import { applyTheme } from './js/ui/theme.js';
const snapshot = id => THEME_SETS.find(t=>t.id===id).appearance;
window.chooseTheme = id => applyTheme(id==='custom' ? {
  ...snapshot('graphite'), theme:{base:'dark',preset:'custom',color:'#62e4b7'},
  surfaceColor:'#0c2d34', backgroundColor:'#071b21', buttonColor:'#164044',
  textColor:'#e1fff5', selectedColor:'#62e4b7', borderColor:'#62e4b7'
} : snapshot(id));
window.guide = grip => {
  openExerciseGuide({exerciseId:'lat pulldown',setup:{name:'Lat Pulldown',attachment:'latbar',grip}});
};
window.chooseTheme('graphite');
configureLibraryExercise(document.getElementById('open'),exactEntry(libraryEntry('Lat Pulldown')));
</script></body></html>`

function substitution(path, angle) {
  if (!angle) return ''
  // The unconfigured bilateral picker row uses the base thumbnail, unlike the
  // detail sheet, which resolves to grip-specific assets.
  if (path === 'assets/guide/figures/wide-grip-lat-pulldown-t.webp') return 'overhand-thumb.webp'
  const match = path.match(
    /^assets\/guide\/positions\/grips\/lat-pulldown--(overhand|wide|underhand)-(1|2|p|t)\.webp$/,
  )
  if (!match) return ''
  return match[1] + '-' + { 1: 'start', 2: 'finish', p: 'thumb', t: 'grip' + angle }[match[2]] + '.webp'
}

await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  headless: true,
})
const errors = [],
  metrics = [],
  intercepted = new Set()
let angle = 0
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (err) => errors.push(err.message))
  // Fulfil the entire fixture from disk. No API, authentication, user storage,
  // analytics, service worker or live endpoint is needed for these checks.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname.slice(1)
    if (url.href === pageURL) return route.fulfill({ contentType: 'text/html', body: fixture })
    if (
      url.origin !== new URL(pageURL).origin ||
      !/^(?:js\/|css\/|fonts\/|assets\/|vendor\/|artwork-lab\/review\/phone\.css)/.test(path)
    ) {
      errors.push('Unexpected request ' + url.href)
      return route.abort()
    }
    const proposed = substitution(path, angle)
    const local = proposed ? file('../exports/' + proposed) : file('../../' + path)
    if (!existsSync(local)) {
      errors.push('Missing ' + local)
      return route.abort()
    }
    if (proposed) intercepted.add(proposed)
    return route.fulfill({ path: local })
  })
  const capture = async (id) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: dir + id + '.png', scale: 'css', animations: 'disabled' })
  }
  const rendered = async (selector) => {
    await page.waitForFunction((selector) => {
      const images = [...document.querySelectorAll(selector + ' img[data-guide-source]')]
      return (
        images.length > 0 &&
        images.every((img) => img.dataset.cutout === 'ready' && img.nextElementSibling?.tagName === 'CANVAS')
      )
    }, selector)
  }
  async function open(angleToTest) {
    angle = angleToTest
    await page.goto(pageURL)
    await rendered('.setup-variant')
    if (angle === 60) await capture('390-variants')
    await page.locator('[data-setup-version="0"]').click()
    await page.locator('[name=setup-grip]').first().waitFor()
    await rendered('[data-setup-content]')
  }
  async function select(grip) {
    await page.locator('[name=setup-grip][value="' + grip + '"]').check()
    await page.locator('[data-setup-picture] img[src$="--' + grip + '-1.webp"]').waitFor({ state: 'attached' })
    await rendered('[data-setup-content]')
  }
  async function measure(width, theme, grip, mode) {
    // Theme changes and the switch between stock and proposed CSS can animate
    // both the square's width and the canvas's original -50% translation.
    await page.evaluate(async () => {
      await document.fonts.ready
      const finite = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getTiming().iterations))
      await Promise.allSettled(finite.map((a) => a.finished))
    })
    const row = await page.evaluate(() => {
      const body = document.querySelector('.sheet-body')
      const screen = body.getBoundingClientRect()
      const labels = [...body.querySelectorAll('[name=setup-grip]')].map((i) => i.closest('label'))
      const rect = (el) => el.getBoundingClientRect()
      const viewport = labels[0].querySelector('.setup-hand-detail')
      const box = rect(viewport)
      const canvas = rect(viewport.querySelector('canvas'))
      // The old viewport clips every square, but may only cut transparent
      // margin. Count painted source samples outside each visible region.
      const inkOutside = labels.map((label) => {
        const c = label.querySelector('canvas'),
          a = rect(c),
          b = rect(c.parentElement)
        if (a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom) return 0
        const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let hidden = 0
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++) {
            if (pixels[(y * c.width + x) * 4 + 3] < 32) continue
            const xx = a.left + ((x + 0.5) * a.width) / c.width,
              yy = a.top + ((y + 0.5) * a.height) / c.height
            if (xx < b.left || xx > b.right || yy < b.top || yy > b.bottom) hidden++
          }
        return hidden
      })
      return {
        grip: document.querySelector('[name=setup-grip]:checked').value,
        attachment: document.querySelector('[name=setup-attachment]:checked').value,
        tinted: body.querySelectorAll('canvas.guide-cutout').length,
        choices: labels.length,
        overflowX: body.scrollWidth > body.clientWidth + 1,
        visible: labels.every((label) => rect(label).top >= screen.top && rect(label).bottom <= screen.bottom + 1),
        minHit: Math.floor(Math.min(...labels.flatMap((label) => [rect(label).width, rect(label).height]))),
        viewport: [box.width, box.height].map(Math.round),
        inkOutside,
        source: viewport.querySelector('img').naturalWidth,
        clipped:
          canvas.top < box.top - 1 ||
          canvas.bottom > box.bottom + 1 ||
          canvas.left < box.left - 1 ||
          canvas.right > box.right + 1,
      }
    })
    metrics.push({ width, theme, mode, ...row })
    assert.equal(row.grip, grip)
    assert.equal(row.attachment, 'latbar')
    assert.equal(row.tinted, 8)
    assert.equal(row.choices, 3)
    assert.ok(!row.overflowX && row.visible && row.minHit >= 44, JSON.stringify(row))
    if (mode === 'whole' || mode.startsWith('angle')) {
      assert.ok(!row.clipped && row.inkOutside.every((n) => n === 0), JSON.stringify(row))
    }
  }
  await open(0)
  await measure(390, 'dark', 'overhand', 'original')
  await capture('390-original')
  if (!originalOnly) {
    await open(60)
    await measure(390, 'dark', 'overhand', 'app-crop')
    await capture('390-crop')
    await page.evaluate(() => {
      document.documentElement.dataset.labGrip = 'whole'
    })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 780 })
      for (const [theme, id] of Object.entries(themes)) {
        await page.evaluate((id) => window.chooseTheme(id), id)
        for (const grip of grips) {
          await select(grip)
          await measure(width, theme, grip, 'whole')
          const hero = { dark: 'overhand', light: 'wide', glass: 'underhand', custom: 'overhand' }[theme]
          if (grip === hero) await capture(width + '-' + theme)
          else if (width === 390 && theme === 'dark') await capture('390-' + grip)
        }
      }
    }
    await page.setViewportSize({ width: 390, height: 780 })
    await page.evaluate(() => {
      window.chooseTheme('graphite')
      window.guide('overhand')
    })
    await rendered('.exercise-guide-photo')
    await capture('390-guide')
    for (const a of [45, 75]) {
      await open(a)
      await page.evaluate(() => {
        document.documentElement.dataset.labGrip = 'whole'
      })
      await measure(390, 'dark', 'overhand', 'angle' + a)
      await capture('390-angle' + a)
    }
    for (const grip of grips)
      for (const kind of ['start', 'grip45', 'grip60', 'grip75']) {
        assert.ok(intercepted.has(grip + '-' + kind + '.webp'), 'No substitution for ' + grip + '-' + kind)
      }
    assert.ok(intercepted.has('overhand-finish.webp') && intercepted.has('overhand-thumb.webp'))
  }
  assert.deepEqual(errors, [])
  await writeFile(
    dir + (originalOnly ? 'baseline' : 'measurements') + '.json',
    JSON.stringify(
      {
        browser: browser.version(),
        deviceScaleFactor: 2,
        screenshotScale: 'css',
        height: 780,
        substituted: [...intercepted].sort(),
        measurements: metrics,
      },
      null,
      2,
    ) + '\n',
  )
  console.log('Verified ' + metrics.length + ' browser states. Captures in ' + dir)
} catch (error) {
  if (errors.length) console.error(errors)
  throw error
} finally {
  await browser.close()
}

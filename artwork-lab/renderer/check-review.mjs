/* global process, document, console, URL, localStorage */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const browser = await chromium.launch({
  channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1296, height: 855 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
const pick = (key, value) =>
  page
    .locator('button[data-set="' + key + '"][data-value="' + value + '"]')
    .first()
    .click()
const check = async () => {
  await page.evaluate(() =>
    Promise.all(
      Array.from(document.images)
        .filter((i) => i.offsetWidth)
        .map((i) => i.decode()),
    ),
  )
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
  )
}
try {
  page.setDefaultTimeout(7500)
  await page.goto('http://127.0.0.1:4275/artwork-lab/review/')
  await check()
  const capture = async (name) => page.screenshot({ path: 'comparisons/' + name + '.png', fullPage: true })
  await capture('review')
  await pick('grip', 'underhand')
  await pick('mode', 'finish')
  await page.locator('#board .tile').first().click()
  await page.locator('#pixel').click()
  assert.equal(await page.locator('#zoomImage').evaluate((i) => i.naturalWidth), 1536)
  await page.keyboard.press('Escape')
  await page.locator('#rate').click()
  await page.getByText('Needs changes', { exact: true }).click()
  await page.locator('textarea').fill('Test feedback')
  await page.locator('#submit').click()
  await page.reload()
  await page.locator('#reviewCount').click()
  assert.match(await page.locator('#entries').innerText(), /Test feedback/)
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.removeItem('gym-tracker.art-lab.mnlc.r1'))
  await page.reload()
  for (const tab of ['compare', 'styles', 'camera', 'model', 'grips', 'sizes', 'phone']) {
    await pick('tab', tab)
    await check()
    if (tab === 'grips') {
      await capture('grips')
      for (const angle of ['grip45', 'grip75', 'offset', 'grip60']) {
        await pick('angle', angle)
        await check()
      }
    }
    if (tab === 'camera') {
      await pick('phase', 'finish')
      await check()
    }
    if (tab === 'compare') {
      await pick('kind', 'grip')
      await check()
    }
    if (tab === 'phone') {
      await page.locator('.phone-status').filter({ hasText: 'App tint' }).waitFor()
      await pick('theme', 'glass')
      await page.locator('select[data-key=width]').selectOption('320')
      await page
        .frameLocator('iframe')
        .locator('[name="setup-grip"][value="wide"]')
        .evaluate((input) => input.click())
      await page.locator('#phoneInfo button[data-value=wide][aria-pressed=true]').waitFor()
    }
  }
  await pick('tab', 'poses')
  for (const width of [320, 360, 375, 390, 412, 430, 800, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await check()
    if (width === 390) await capture('narrow')
  }
  assert.deepEqual(errors, [])
  console.log('Passed review navigation, sources, persistence, zoom, interactive phone and responsive layout.')
} finally {
  await browser.close()
}

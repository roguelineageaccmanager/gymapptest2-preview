/* global URL, process, Buffer */
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { names } from './model.mjs'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const white = '#f9fafb',
  ink = '#192329',
  green = '#136759'
function text(value, left, top, size = 16, color = ink) {
  const input = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="48"><text x="0" y="' +
      (size + 3) +
      '" font-family="Arial" font-weight="bold" font-size="' +
      size +
      '" fill="' +
      color +
      '">' +
      value +
      '</text></svg>',
  )
  return { input, left, top }
}
const frame = async (input, width) => sharp(input).resize(width).png().toBuffer()
const sheet = async (file, width, height, items, background = white) =>
  sharp({ create: { width, height, channels: 3, background } })
    .composite(items)
    .png()
    .toFile('comparisons/' + file + '.png')
const labels = ['Overhand', 'Wide overhand', 'Underhand']
const proof = [],
  buttons = [],
  sizes = [],
  pair = []
for (const [i, g] of names.entries()) {
  for (const [k, s] of ['start', 'finish'].entries()) {
    const input = 'exports/' + g + '-' + s + '.webp'
    proof.push({ input, left: 15 + 320 * k, top: i * 520 + 40 })
    if (i === 0) pair.push({ input, left: 20 + 315 * k, top: 26 })
  }
  proof.push(text(labels[i], 43, i * 520 + 12, 20, green))
  for (const [j, a] of [45, 60, 75].entries()) {
    proof.push(text(a + '°', 717, 87 + i * 520 + 162 * j), {
      input: await frame('exports/' + g + '-grip' + a + '.webp', 199),
      left: 782,
      top: i * 520 + 1 + 166 * j,
    })
  }
  const file = 'exports/' + g + '-grip60.webp'
  buttons.push({ input: file, left: 8 + 301 * i, top: -6 }, text(labels[i], 105 + i * 301, 232, 17))
  if (i === 0) {
    let x = 0
    for (const n of [480, 192, 96, 64, 48]) {
      for (const [j, k] of ['start', 'grip60'].entries()) {
        sizes.push({
          input: await frame(
            (n === 480 && k === 'grip60' ? 'prototypes' : 'exports') + '/overhand-' + k + '.webp',
            n,
          ),
          left: 10 + x,
          top: j * 450 + Math.round((480 - n) / 2),
        })
      }
      sizes.push(text(n + ' px', x + Math.round(n / 2) - 13, 928, 12))
      x += n + 15
    }
  }
}
await sheet('selector', 918, 288, buttons)
await sheet('pose-pair', 840, 530, [...pair, text('Start', 232, 5, 17, green), text('Finish', 540, 5, 17, green)])
await sheet('contact', 1030, 1560, proof)
await sheet('sizes', 980, 975, sizes)
const list = []
for (let [i, name] of ['390-original', '390-dark', '390-guide'].entries())
  list.push({ input: 'comparisons/mobile/' + name + '.png', left: 390 * i, top: 0 })
await sheet('phone-comparison', 1170, 780, list)
const mobile = []
for (const [j, theme] of ['dark', 'light', 'glass', 'custom'].entries())
  for (const [i, w] of [320, 360, 375, 390, 412, 430].entries()) {
    const input = await sharp('comparisons/mobile/' + w + '-' + theme + '.png')
      .extract({ left: 0, top: 466, width: w, height: 172 })
      .resize(228)
      .png()
      .toBuffer()
    mobile.push({ input, left: i * 236, top: 44 + j * 140 })
    if (!j) mobile.push(text(w + ' px', 84 + i * 236, 5, 17))
  }
await sheet('phones', 1420, 610, mobile)

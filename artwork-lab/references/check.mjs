/* global process, console, URL */
import sharp from 'sharp'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const folder = 'references/private/',
  rows = JSON.parse(fs.readFileSync(folder + 'GymTracker-Machine-Types.json'))
const html = fs.readFileSync('../machine-types.html', 'utf8')
const main = JSON.parse(html.match(/<script[^>]+id="references"[^>]*>([\s\S]*?)<\/script>/)[1])
let images = [],
  report = []
for (const [k, r] of rows.entries()) {
  let file = folder + 'library/' + r.code.replace(/[^a-zA-Z0-9-]/g, '_'),
    image = ''
  if (r.photo) {
    const { data, info } = await sharp(file + '.photo')
      .raw()
      .toBuffer({ resolveWithObject: true })
    const index = images.length
    image = info.width + '×' + info.height
    images.push({
      input: await sharp(data, { raw: info })
        .resize(108, 96, { fit: 'contain', background: '#fff' })
        .png()
        .toBuffer(),
      top: Math.floor(index / 10) * 96,
      left: (index % 10) * 108,
    })
  }
  if (main[k].code !== r.code || r.photo !== main[k].photo) throw Error(r.code)
  report.push({
    model: r.code,
    photo: r.photo,
    source: r.url,
    resolution: image,
    retrieved: fs.existsSync(file + '.url'),
  })
}
await sharp({ create: { width: 1080, height: 864, channels: 3, background: '#fff' } })
  .composite(images)
  .png()
  .toFile(folder + 'contact.png')
fs.writeFileSync('references/provenance.json', JSON.stringify(report, null, 2))
console.log(report.length, images.length, report.filter((r) => r.retrieved).length)

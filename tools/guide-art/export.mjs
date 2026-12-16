// Run from the repository root. Read only the tracked illustration inventory.
// Do not derive alpha from brightness. White skin and white equipment are opaque.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { studies } from './grips.mjs'
const [source, base, extra, out, recovered] = process.argv.slice(2)
if (!out)
  throw Error(
    'Pass renderer directory, base renders, study renders, and a staging directory',
  )
const list = execFileSync('git', ['ls-files', 'assets/guide'], {
  encoding: 'utf8',
})
  .trim()
  .split(/\r?\n/)
  .filter((f) => f.endsWith('.webp'))
const names = new Set(list)
const jobs = new Map()
function register(folder, name, png, size, pass) {
  const file = 'assets/guide/' + folder + '/' + name + '.webp'
  if (!names.has(file)) throw Error('Unrecognized path ' + file)
  jobs.set(file, { png, size, pass })
}
function triplet(folder, key, root, kind, frames, pass) {
  const stem = path.join(root, kind, key)
  for (let i = 1; i <= frames; i++)
    register(
      folder,
      key + '-' + i,
      stem + '-' + i + '.png',
      folder === 'held' ? 320 : 360,
      pass,
    )
  register(folder, key + '-t', stem + '-' + frames + '.png', 144, pass)
}
const { pathToFileURL } = await import('node:url')
const mod = (file) => import(pathToFileURL(path.resolve(source, file + '.mjs')))
const { MOVES } = await mod('moves')
for (const [key, art] of Object.entries(MOVES))
  triplet('figures', key, base, 'exercise', art.frames.length, 'original')
for (const [kind, folder, art] of [
  ['attachment', 'attachments', (await mod('attachments')).ATTACHMENT_ART],
  ['equipment', 'equipment', (await mod('equipment')).EQUIPMENT_ART],
]) {
  for (const key of Object.keys(art)) {
    const custom = kind === 'attachment' && ['handle', 'handles'].includes(key)
    const png = path.join(custom ? extra : base, kind, key + '.png')
    for (const [suffix, sz] of [
      ['', 480],
      ['-t', 144],
    ])
      register(folder, key + suffix, png, sz, custom ? 'study' : 'original')
  }
}
for (const [, id, key] of JSON.parse(
  fs.readFileSync(path.join(source, 'pairs.json')),
)) {
  const custom =
    ['handle', 'handles'].includes(id) || key === 'seated-row--neutralhandle'
  triplet(
    'held',
    key,
    custom ? extra : base,
    'variant',
    2,
    custom ? 'study' : 'original',
  )
  if (['pulldown-one--handle', 'seated-row--neutralhandle'].includes(key))
    triplet('held', key + '--straps', extra, 'variant', 2, 'study')
}
for (const [machine, options] of Object.entries(studies)) {
  for (const grip of options)
    for (const suffix of machine.includes('row') ? ['', '--straps'] : ['']) {
      triplet(
        'grips',
        machine + '--' + grip + suffix,
        extra,
        'exercise',
        2,
        'study',
      )
    }
}
// The archive predates extra exercises, still setups and historical grip art.
// These already have antialiased alpha. Preserve their original pixels.
for (const f of list)
  if (!jobs.has(f)) {
    if (!/^assets\/guide\/(figures|grips)\//.test(f))
      throw Error('Unmapped ' + f)
    jobs.set(f, {
      png: f,
      size: f.endsWith('-t.webp') ? 144 : 360,
      pass: 'existing-alpha',
    })
  }
for (const k of ['figures', 'held', 'grips', 'equipment', 'attachments'])
  fs.mkdirSync(path.join(out, 'assets/guide', k), { recursive: true })
// Use entire sets from the recovered handoff. Do not mix cameras between
// thumbnail and poses. Keep the existing app pixel dimensions.
if (!recovered) throw Error('Pass the extracted handoff tree as the last argument')
const selected = new Set(JSON.parse(fs.readFileSync(new URL('./recovered.json', import.meta.url))))
for (const [file, job] of jobs) {
  const name = file.replace(/-(t|1|2)\.webp$|\.webp$/, '')
  if (selected.has(name)) {
    if (job.pass !== 'original') throw Error('Unexpected artwork overlap '+name)
    job.png = path.join(recovered, file)
    job.pass = 'handoff'
  }
}
const report = [],
  missing = []
let queue = [...jobs.entries()]
sharp.concurrency(1)
async function worker() {
  while (queue.length) {
    const [file, { png, size, pass }] = queue.pop()
    if (!fs.existsSync(png)) {
      missing.push(png)
      continue
    }
    const target = path.join(out, file)
    if (
      pass === 'handoff' || !fs.existsSync(target) ||
      fs.statSync(target).mtimeMs < fs.statSync(png).mtimeMs
    ) {
      const image = sharp(png)
      if (pass !== 'existing-alpha')
        image.resize(size, size, { kernel: 'lanczos3' })
      await image.webp({ lossless: true, effort: 3 }).toFile(target)
    }
    const { data, info } = await sharp(target)
      .raw()
      .toBuffer({ resolveWithObject: true })
    if (info.width !== size || info.height !== size || info.channels !== 4)
      throw Error('Dimensions or channels ' + file)
    let clear = 0,
      solid = 0,
      partial = 0,
      left = size,
      top = size,
      right = 0,
      bottom = 0
    for (let k = 3; k < data.length; k += 4) {
      const a = data[k]
      if (!a) {
        clear++
        continue
      }
      if (a === 255) solid++
      else partial++
      if (a < 64) continue
      const x = (k >> 2) % size,
        y = Math.floor((k >> 2) / size)
      left = Math.min(x, left)
      right = Math.max(x, right)
      top = Math.min(y, top)
      bottom = Math.max(y, bottom)
    }
    if (!clear || !solid || !partial) throw Error('Coverage ' + file)
    report.push([
      file,
      pass,
      size,
      clear,
      solid,
      partial,
      left,
      top,
      right,
      bottom,
      fs.statSync(target).size,
    ])
    if (report.length % 500 === 0) console.log(report.length, 'verified')
  }
}
await Promise.all([worker(), worker(), worker()])
console.log(
  report.length,
  Object.groupBy
    ? Object.entries(Object.groupBy(report, (r) => r[1])).map(([k, v]) => [
        k,
        v.length,
      ])
    : '',
)
fs.writeFileSync(
  path.join(out, 'audit.csv'),
  [
    'file,source,size,transparent,opaque,antialiased,left,top,right,bottom,bytes',
    ...report.sort().map((r) => r.join(',')),
  ].join('\n') + '\n',
)
if (missing.length) {
  console.log('Pending renders', new Set(missing).size, missing.slice(0, 4))
  process.exitCode = 1
}

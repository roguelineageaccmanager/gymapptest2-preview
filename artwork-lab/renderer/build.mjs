/* global URL */
/* global process, console */
import { fileURLToPath } from 'node:url'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import { pairs, gripStudies } from './model.mjs'
import { camera } from '../cameras/fit.mjs'
import { render } from './ink.mjs'

// A closed list of views and output roots. No app filename can be an output.
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
for (const dir of ['exports', 'prototypes', 'comparisons']) await fs.mkdir(dir, { recursive: true })
const poses = pairs(),
  studies = gripStudies(),
  manifest = []
async function webp(image, path, width) {
  await image
    .clone()
    .resize({ width, kernel: sharp.kernel.lanczos3 })
    .webp({ lossless: true, effort: 3 })
    .toFile(path)
}
async function group(view, models, style = 'ink', primary = false) {
  const cam = camera(view, models)
  const isStudy = cam.grip
  const size = primary ? 1536 : 960
  for (const m of models) {
    const k = m.pose.grip + '-' + (isStudy ? view : m.pose.t ? 'finish' : 'start')
    const stem = primary ? k : style === 'ink' ? view + '-' + k : style + '-' + k
    const master = 'prototypes/' + stem + '.webp'
    // Give the zoomable review master its own antialiased edge pass.
    await webp(render(m, cam, size * 2, style), master, size)
    const entry = {
      view,
      style,
      master,
      px: size,
      grip: m.pose.grip,
      t: m.pose.t,
      framing: [cam.cx, cam.cy, cam.size],
    }
    if (primary) {
      entry.asset = 'exports/' + k + '.webp'
      await webp(render(m, cam, 1536, style, isStudy), entry.asset, isStudy ? 288 : 480)
      if (!isStudy && !m.pose.t) {
        entry.thumb = 'exports/' + m.pose.grip + '-thumb.webp'
        await webp(render(m, cam, 960, style, true), entry.thumb, 160)
      }
    }
    manifest.push(entry)
  }
  console.log(view, style, models.length)
}
await group('mid', poses, 'ink', true)
for (const v of ['grip45', 'grip60', 'grip75']) await group(v, studies, 'ink', true)
for (const v of ['low', 'near', 'high', 'rear', 'front', 'side', 'lens']) await group(v, poses)
await group('offset', studies)
for (const style of ['flat', 'tone']) {
  await group('mid', poses, style)
  await group('grip60', studies, style)
}
for (const v of ['station', 'attachment', 'feet']) {
  const m = poses[0],
    cam = camera(v, [m])
  await webp(render(m, cam, 3072), 'prototypes/' + v + '.webp', 1536)
}
for (const n of [480, 2048]) {
  const cam = camera('mid', poses)
  await webp(render(poses[0], cam, n), 'comparisons/at-' + n + '.webp', 480)
}
await fs.writeFile('prototypes/views.json', JSON.stringify(manifest, null, 2))
console.log('Done', manifest.length, 'review views')

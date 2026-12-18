/* global process, console, URL */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import { pose, upper, fore, handLength } from '../poses/pulldown.mjs'
import { shaft, grips } from '../attachments/latbar.mjs'
import { cable, padHeight } from '../machines/mnlc.mjs'
import { pairs, gripStudies, names } from './model.mjs'
import { rad, unit, dot, sub, len, add } from './geometry.mjs'
import { setupPositions, setupAttachments } from '../../js/domain/attachments.js'
import { buildBriefs } from '../../docs/exercise-art/briefs.js'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const eq = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const digest = (data) => createHash('sha256').update(data).digest('hex')
const distance = (a, b) => len(sub(a, b))
const html = await fs.readFile('../machine-types.html', 'utf8')
const refs = JSON.parse(html.match(/<script[^>]+id="references"[^>]*>([\s\S]*?)<\/script>/)[1])
const briefs = buildBriefs(refs),
  options = briefs.flatMap((b) => b.variations)
assert.equal(briefs.length, 1127)
assert.equal(refs.length, 96)
assert.deepEqual(setupPositions('lat pulldown', 'latbar'), names)
assert.deepEqual(setupAttachments('lat pulldown'), [
  'none',
  'latbar',
  'neutralhandle',
  'ergowideover',
  'mediumhandle',
  'widehandle',
  'vbar',
])
const summary = {
  inventory: {
    exercises: briefs.length,
    references: refs.length,
    photoLinks: refs.filter((r) => r.photo).length,
    unresolved: briefs.filter((b) => b.needsStation).length,
    grips: new Set(options.filter((o) => o.grip && !o.foot).map((o) => o.paths[0])).size,
    stances: new Set(options.filter((o) => o.foot).map((o) => o.paths[0])).size,
    attachments: new Set(options.map((o) => o.attachment).filter(Boolean)).size,
  },
  geometry: {},
  images: [],
}
const scenes = pairs(),
  studies = gripStudies()
const verts = (m, g) => m.meshes.filter((o) => o.group === g).flatMap((o) => o.verts)
const fixed = (m) =>
  digest(JSON.stringify(m.meshes.filter((o) => ['base', 'frame'].includes(o.group) && o.tag !== 'load')))
const shape = (m) =>
  digest(JSON.stringify(verts(m, 'bar').map((p) => sub(p, m.pose.center).map((v) => Math.round(v * 10000)))))
const body = verts(scenes[0], 'body')
for (const m of [...scenes, ...studies]) {
  assert.equal(fixed(m), fixed(scenes[0]))
  assert.equal(shape(m), shape(scenes[0]))
  assert.equal(m.meshes.filter((o) => o.tag === 'finger').length, 10)
  for (const g of ['leg', 'arm', 'hand', 'body', 'bar', 'link', 'shorts', 'frame', 'base', 'cable', 'lead'])
    assert.ok(verts(m, g).length)
  for (const s of [-1, 1]) {
    const lower = verts(m, 'leg').filter((p) => s * p[0] > 0)
    eq(Math.min(...lower.map((p) => p[2])), 0)
    assert.ok(Math.max(...lower.map((p) => p[1])) < 520)
    const thigh = lower.filter(([x, y, z]) => s * x >= 75 && s * x <= 275 && z > 400 && Math.abs(y - 167) < 70)
    eq(Math.min(...thigh.map(([, y, z]) => Math.hypot(y - 167, z - padHeight))), 65, 1)
    assert.ok(verts(m, 'hand').some((p) => s * p[0] > 100))
  }
  const circuit = m.meshes.filter((o) => o.group === 'cable' || o.group === 'lead')
  assert.equal(circuit.length, 2)
  const centre = (ps) => ps.reduce((a, p) => add(a, p, 1 / ps.length), [0, 0, 0])
  eq(distance(centre(circuit[0].verts.slice(-12)), centre(circuit[1].verts.slice(24))), 0)
  for (const v of circuit[1].verts.slice(0, 24)) {
    const [x, y, z] = sub(v, m.pose.center)
    assert.ok(Math.hypot(x / 20, y / 20, (z - 132) / 13) <= 1)
  }
}
for (const grip of names) {
  const g = grips[grip]
  let minFlex = 180,
    maxFlex = 0,
    maxWrist = 0,
    minGap = Infinity,
    previous = -Infinity,
    first
  for (let i = 0; i <= 100; i++) {
    const p = pose(grip, i / 100),
      l = cable(p.center)
    const { A, B, C, D, P } = l
    assert.deepEqual(l.pivots, [
      [0, 567, 2119],
      [0, 56, 2180],
    ])
    assert.ok(l.lift > previous && A[2] < B[2])
    if (!i) first = l.lift
    previous = l.lift
    eq(l.length, cable([0, 0, 1942]).length)
    eq(dot(sub(C, l.pivots[0]), unit(sub(D, C))), 0)
    eq(dot(sub(D, l.pivots[1]), unit(sub(D, C))), 0)
    eq(dot(sub(P, l.pivots[1]), unit(sub(p.center, P))), 0)
    assert.ok(p.center[2] + 180 < outletLimit())
    assert.equal(p.arms.length, 2)
    assert.equal(p.legs.length, 2)
    for (const a of p.arms) {
      eq(distance(a.S, a.elbow), upper)
      eq(distance(a.elbow, a.wrist), fore)
      eq(distance(a.wrist, a.hand), handLength)
      eq(distance(add(a.wrist, a.direction, handLength), a.hand), 0)
      eq(distance(add(p.center, [a.s * g.x, 0, shaft(g.x).h]), a.hand), 0)
      eq(dot(a.rail, a.direction), 0)
      eq(a.palm, g.palm)
      const bend = Math.acos(Math.min(1, dot(a.direction, unit(sub(a.wrist, a.elbow))))) / rad
      minFlex = Math.min(minFlex, a.flex)
      maxFlex = Math.max(maxFlex, a.flex)
      maxWrist = Math.max(maxWrist, bend)
      assert.ok(a.flex > 10 && a.flex < 151 && bend < 26)
      assert.ok(a.s * a.elbow[0] > 160)
    }
    for (const leg of p.legs) {
      eq(distance(leg.hip, leg.knee), Math.hypot(77, 426, 35))
      eq(distance(leg.knee, leg.ankle), Math.hypot(12, 2, 435))
    }
    // Sample the bar and lead against actual anterior torso and head vertices.
    // Use the larger stop radius over the first 155 mm, then the cable radius.
    for (const [x, y, z] of body) {
      if (z < p.center[2] - 60) continue
      const h = shaft(x).h + p.center[2],
        d = z - p.center[2]
      const pathY = p.center[1] + (d * (P[1] - p.center[1])) / (P[2] - p.center[2])
      minGap = Math.min(minGap, Math.hypot(y - p.center[1], z - h) - (Math.abs(x) < 50 ? 23 : 16.5))
      if (d >= 0) minGap = Math.min(minGap, Math.hypot(x, y - pathY) - (d < 155 ? 23 : 3.8))
    }
  }
  assert.ok(minGap > 0, grip + ' torso/face penetration ' + minGap)
  summary.geometry[grip] = { samples: 101, travel: previous - first, maxWrist, minFlex, maxFlex, minGap }
}
function outletLimit() {
  return 2180 - 56
}
const unique = new Set()
async function image(path, px, application = false) {
  const file = await fs.readFile(path)
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([info.width, info.height, info.channels], [px, px, 4], path)
  let solid = 0,
    partial = 0,
    transparent = 0
  for (let i = 3; i < data.length; i += 4) {
    let a = data[i],
      x = (i >> 2) % px,
      y = Math.floor((i >> 2) / px)
    if (!a) {
      transparent++
      continue
    }
    if (x < 2 || y < 2 || x >= px - 2 || y >= px - 2) throw Error('Clipped ' + path)
    if (a < 255) partial++
    else solid++
  }
  assert.ok(transparent && solid > px * px * 0.01 && partial > 40, path)
  if (application) {
    assert.ok(partial > 40)
    const hash = digest(data)
    assert.ok(!unique.has(hash), 'Duplicate ' + path)
    unique.add(hash)
    summary.images.push({ path, px, partial, bytes: file.length })
  }
}
for (const g of names)
  for (const kind of ['start', 'finish', 'thumb', 'grip45', 'grip60', 'grip75']) {
    await image(
      'exports/' + g + '-' + kind + '.webp',
      kind === 'thumb' ? 160 : kind.startsWith('grip') ? 288 : 480,
      true,
    )
  }
const views = JSON.parse(await fs.readFile('prototypes/views.json', 'utf8'))
const seen = new Map()
for (const v of views) {
  await image(v.master, v.px)
  if (seen.has(v.view)) assert.deepEqual(v.framing, seen.get(v.view))
  seen.set(v.view, v.framing)
}
for (const name of ['station', 'attachment', 'feet']) await image('prototypes/' + name + '.webp', 1536)
summary.views = views.length
summary.bytes = summary.images.reduce((v, item) => v + item.bytes, 0)
console.log(
  summary.inventory,
  summary.geometry,
  summary.views,
  'views',
  unique.size,
  'assets',
  summary.bytes,
  'bytes',
)
await fs.writeFile('comparisons/quality.json', JSON.stringify(summary, null, 2))

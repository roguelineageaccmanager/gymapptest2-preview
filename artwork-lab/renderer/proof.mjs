/* global process */
import { pairs, gripStudies } from './model.mjs'
import { camera } from '../cameras/fit.mjs'
import { render } from './ink.mjs'
import sharp from 'sharp'
const poses = pairs(),
  studies = gripStudies()
const n = Number(process.argv[2] || 480),
  args = process.argv.slice(3)
for (const name of args.length ? args : ['rear', 'grip60']) {
  let arr = /^grip|offset|palm/.test(name) ? studies : poses
  const cam = camera(name, arr)
  let pieces = []
  for (let [i, m] of arr.entries()) {
    const c = name === 'palm' ? camera(name, [m]) : cam
    const frame = await render(m, c, n * 2)
      .resize(n)
      .png()
      .toBuffer()
    pieces.push({
      input: frame,
      left: (i % (arr.length === 3 ? 3 : 2)) * n,
      top: arr.length === 3 ? 0 : Math.floor(i / 2) * n,
    })
  }
  await sharp({
    create: {
      width: n * (arr.length === 3 ? 3 : 2),
      height: n * (arr.length === 3 ? 1 : 3),
      channels: 3,
      background: '#e7ecee',
    },
  })
    .composite(pieces)
    .png()
    .toFile('.cache/' + name + '.png')
}

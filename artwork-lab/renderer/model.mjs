import { Model } from './geometry.mjs'
import { athlete } from '../character/figure.mjs'
import { machine } from '../machines/mnlc.mjs'
import { pose } from '../poses/pulldown.mjs'
import { attach, grips } from '../attachments/latbar.mjs'
export function scene(g, t) {
  const m = new Model(),
    p = pose(g, t)
  m.pose = p
  machine(m, p.center)
  attach(m, p.center)
  athlete(m, p)
  return m
}
export const names = Object.keys(grips)
export const pairs = () => names.flatMap((g) => [scene(g, 0), scene(g, 1)])
export const gripStudies = () => names.map((g) => scene(g, 0.062))

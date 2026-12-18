import { add, unit, Y } from '../renderer/geometry.mjs'
export const rail = [
  [0, 0],
  [45, 0],
  [177, 34],
  [248, 26],
  [350, 13],
  [414, 0],
  [477, -14],
  [538, -32],
  [597, -51],
]
export const grips = { overhand: { x: 304, palm: 1 }, wide: { x: 481, palm: 1 }, underhand: { x: 224, palm: -1 } }
export function shaft(x) {
  const i = rail.findIndex(([u], i) => i && u >= Math.abs(x))
  const [u, h] = rail[i - 1],
    [v, k] = rail[i],
    slope = (k - h) / (v - u)
  return { h: h + (Math.abs(x) - u) * slope, axis: unit([1, 0, Math.sign(x) * slope]) }
}
export function attach(m, c) {
  m.group = 'bar'
  const p = (x, z) => add(c, [x, 0, z])
  const nodes = [
    ...rail
      .slice(1)
      .reverse()
      .map(([x, h]) => [-x, h]),
    ...rail,
  ]
  m.tube(
    nodes.map(([x, h]) => p(x, h)),
    16.5,
    83,
    Y,
  )
  for (let s of [-1, 1]) {
    const pt = (x) => p(s * x, shaft(x).h)
    m.rod(pt(584), pt(597), 18, 46)
    m.rod(pt(167), pt(177), 16.9, 157)
    m.rod(pt(393), pt(400), 16.9, 159)
  }
  m.rod(p(-49, 0), p(49, 0), 20, 186)
  m.rod(p(-15, 0), p(15, 0), 23, 113)
  m.group = 'link'
  m.tube(
    [
      [-15, 12],
      [-15, 36],
      [-11, 46],
      [0, 50],
      [11, 46],
      [15, 36],
      [15, 12],
    ].map(([x, z]) => p(x, z)),
    6.2,
    176,
    Y,
  )
  const clip = [
    [-1, 39],
    [-10, 42],
    [-14, 53],
    [-8, 89],
    [1, 99],
    [10, 96],
    [14, 87],
    [10, 51],
    [6, 42],
    [-1, 39],
  ]
  m.tube(
    clip.map(([x, z]) => add(c, [x * 0.69, x * 0.73, z])),
    5.8,
    218,
    [0.73, -0.69, 0],
  )
  m.rod(p(0, 93), p(0, 117), 10, 135)
  m.rod(p(0, 112), p(0, 131), 21, 55)
  m.oval(p(0, 132), [20, 20, 13], 55)
}

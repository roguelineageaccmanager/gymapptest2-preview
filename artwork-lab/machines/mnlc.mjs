import { add, sub, len, mix, X, Y, Z, spline } from '../renderer/geometry.mjs'
const tower = [0, 567, 2119],
  outlet = [0, 56, 2180]
const alpha = Math.atan2(511, 61) - Math.asin(1 / Math.hypot(511, 61))
const wheel = (p, r, a) => add(p, [0, r * Math.cos(a), r * Math.sin(a)])
function exit(c) {
  const v = sub(c, outlet),
    a = Math.atan2(v[2], v[1]) + 2 * Math.PI - Math.acos(56 / len(v))
  return { a, L: Math.sqrt(len(v) ** 2 - 56 ** 2) + 56 * (a - alpha), P: wheel(outlet, 56, a) }
}
export function cable(c) {
  const { a, L, P } = exit(c),
    lift = L - exit([0, 0, 1942]).L
  const A = [0, 622, 807 + lift],
    B = wheel(tower, 55, 0),
    C = wheel(tower, 55, alpha),
    D = wheel(outlet, 56, alpha)
  const arc = (p, r, a, b) => Array.from({ length: 24 }, (_, j) => wheel(p, r, a + ((b - a) * j) / 23))
  return {
    pivots: [tower, outlet],
    lift,
    A,
    B,
    C,
    D,
    P,
    eye: c,
    points: [A, ...arc(tower, 55, 0, alpha), ...arc(outlet, 56, alpha, a), mix(c, P, 141 / len(sub(P, c)))],
    length: len(sub(A, B)) + 55 * alpha + len(sub(C, D)) + L,
  }
}
export const padHeight = 660
export function machine(m, c) {
  const line = cable(c)
  m.cable = line
  // The selector slit is the break between two halves of the cover.
  m.group = 'base'
  const pipe = (path, r, tone = 198, u = X, e = 0.77) => m.tube(spline(path, 5), r, tone, u, e)
  m.tube(
    [
      [0, -351, 75],
      [0, 733, 75],
    ],
    [31, 60],
    161,
    X,
    0.62,
  )
  m.tube(
    [
      [-385, 606, 88],
      [385, 606, 88],
    ],
    [48, 56],
    152,
    Y,
    0.58,
  )
  m.block([0, 732, 78], [128, 174, 103], 140, 22, 0.55)
  pipe(
    [
      [0, -360, 10],
      [0, -360, 174],
      [0, -345, 250],
      [0, -300, 311],
      [0, -233, 347],
      [0, -102, 358],
      [0, 205, 358],
    ],
    [59, 32],
    201,
  )
  m.block([0, -360, 9], [128, 84, 18], 64, 7, 0.52)
  m.block([0, -32, 369], [209, 376, 52], 104, 20, 0.4)
  m.block([0, -45, 411], [252, 456, 64], 154, 26, 0.42)
  m.block([0, -44, 393], [256, 456, 8], 75, 3, 0.42)
  m.rod([0, 224, 9], [0, 224, 460], 42, 156)
  m.rod([0, 224, 460], [0, 224, padHeight], 27, 222)
  m.rod([0, 224, 449], [0, 224, 474], 45, 72)
  m.rod([-73, 224, 421], [0, 224, 421], 12, 57)
  m.oval([-70, 224, 421], [23, 21, 21], 76)
  pipe(
    [
      [0, 224, padHeight - 89],
      [0, 224, padHeight - 30],
      [0, 209, padHeight - 8],
      [0, 167, padHeight],
    ],
    25,
    175,
  )
  m.rod([-277, 167, padHeight], [277, 167, padHeight], 19, 118)
  m.group = 'frame'
  m.block([0, 648, 1132], [523, 147, 1732], 113, 42, 0.35)
  m.block([0, 622, 1129], [76, 178, 1692], 52, 20, 0.3)
  m.block([0, 532, 595 + line.lift], [55, 14, 426], 86, 6, 0.45, 'load')
  for (let j = 0; j < 7; j++) m.block([0, 521, 415 + j * 58 + line.lift], [52, 8, 7], 136, 2, 0.48, 'load')
  m.rod([0, 496, 423 + line.lift], [0, 539, 423 + line.lift], 20, 225, 'load')
  m.block([0, 590, 2108], [298, 255, 334], 141, 58, 0.48)
  for (let s of [-1, 1]) {
    const mid = s * 158
    m.block([mid, 621, 1135], [241, 193, 1735], 161, 34, 0.34)
    m.block([s * 219, 523, 1133], [23, 19, 1671], 138, 8, 0.54)
    pipe(
      [
        [s * 385, 589, 9],
        [s * 385, 589, 760],
        [s * 379, 589, 1260],
        [s * 363, 589, 1590],
        [s * 338, 589, 1835],
        [s * 289, 589, 2110],
        [s * 248, 589, 2170],
        [s * 144, 589, 2193],
        [s * 64, 589, 2193],
      ],
      [59, 32],
      203,
      Y,
      0.71,
    )
    m.block([s * 385, 589, 8], [79, 139, 16], 58, 6, 0.65)
    const pt = (x) => [s * x, 167, padHeight]
    m.tube(
      [
        [75, 49],
        [79, 58],
        [89, 65],
        [251, 65],
        [267, 61],
        [275, 49],
      ].map(([x, r]) => [...pt(x), r]),
      65,
      99,
      Z,
      1,
      36,
    )
    m.rod(pt(274), pt(280), 48, 58)
    m.rod(pt(280), pt(285), 29, 135)
  }
  const pts = [
    [350, 550, 1710],
    [315, 300, 1960],
    [237, 186, 2074],
    [150, 172, 2090],
  ]
  const hoop = [...pts, [0, 172, 2090], ...pts.toReversed().map(([x, y, z]) => [-x, y, z])]
  pipe(hoop, [43, 36], 215, [0, 1, 0.75], 0.79)
  m.tube(
    [
      [0, 187, 2090],
      [0, 56, 2180],
    ],
    [48, 31],
    126,
    X,
    0.48,
  )
  m.rod([-36, 56, 2180], [36, 56, 2180], 65, 57)
  for (let s of [-1, 1]) {
    m.tube(
      [
        [s * 39, 158, 2102],
        [s * 39, 56, 2180],
      ],
      [10, 56],
      144,
      X,
      0.62,
    )
    m.rod([s * 30, 56, 2180], [s * 49, 56, 2180], 66, 145)
    m.rod([s * 48, 56, 2180], [s * 55, 56, 2180], 22, 66)
    m.rod([s * 54, 56, 2180], [s * 58, 56, 2180], 11, 214)
  }
  m.rod([-22, 567, 2119], [22, 567, 2119], 58, 68)
  m.group = 'cable'
  // The exit swivel follows the direction of the free segment.
  const joint = mix(c, line.P, Math.min(295, len(sub(line.P, c))) / len(sub(line.P, c)))
  m.tube([...line.points.slice(0, -1), joint], 3.8, 37, X, 1, 12)
  m.group = 'lead'
  m.rod(line.points.at(-1), joint, 3.8, 37)
}

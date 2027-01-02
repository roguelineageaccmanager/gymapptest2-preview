import { X, Y, Z, add, sub, mul, cross, unit, ortho, mix, spline } from '../renderer/geometry.mjs'
const W = 255
export function torso(m, t) {
  m.group = 'body'
  // Circumferences taper at waist and sweep up into the scapular plane.
  const rows = [
    [0, -133, 555, 134, 94],
    [0, -137, 640, 139, 92],
    [0, -146, 702, 129, 91],
    [0, -157, 761, 135, 97],
    [0, -166, 825, 154, 107],
    [0, -179, 894, 181, 117],
    [0, -190, 954, 198, 122],
    [0, -201, 1001, 204, 120],
    [0, -211, 1044, 205, 111],
    [0, -220, 1084 - 8 * t, 212, 99],
    [0, -223, 1124 - 17 * t, 185, 83],
    [0, -221, 1150 - 12 * t, 119, 72],
    [0, -215, 1178 - 8 * t, 71, 63],
    [0, -210, 1218, 61, 60],
    [0, -208, 1257, 57, 51],
  ]
  const back = m.skin(spline(rows), X, Y, W, 0.93, 60)
  for (let s of [-1, 1]) {
    const ink = (w, ...p) =>
      m.line(
        p.map(([i, a]) => back(i / 14, -90 + s * a)),
        w,
        22,
        6,
      )
    ink(12, [1.34, 26], [2.5, 20], [3.3, 18], [4.4, 11])
    ink(10, [1.3, 7], [2.1, 7], [3.25, 4], [4.5, 5], [5.3, 1])
    ink(14, [2.43, 54], [3.1, 47], [4.4, 35], [5.12, 26])
    ink(11, [4.6, 69], [4.9, 57], [5.4, 48], [6.18, 42])
    ink(14, [7.35, 61], [6.73, 49], [6.46, 37], [6.56, 27], [6.86, 21])
    ink(11, [8.45, 64], [7.95, 49], [7.84, 39], [8.07, 29])
    ink(14, [10.4, 44], [9.36, 26], [8.27, 17], [7.2, 12], [5.7, 6])
    ink(10, [11.8, 53], [10.9, 29], [10.5, 21], [9.84, 17])
    ink(10, [12.95, 77], [12.15, 59], [11.4, 57], [10.8, 68])
    ink(10, [6.55, 171], [6.16, 156], [6.14, 146], [6.52, 130], [7.3, 121])
    ink(9, [9.7, 164], [9.6, 150], [9.82, 126])
    ink(8, [1.54, 148], [2.6, 146], [3.48, 138], [4.7, 129])
    for (let i = 3; i < 6; i++) ink(7, [i + 0.26, 175], [i + 0.13, 162], [i + 0.18, 151])
  }
  m.line([back(0.36, -90), back(0.44, -90), back(0.5, -90), back(0.61, -90)], 8)
  // An uninterrupted jaw and simple ear are enough to turn the head.
  const skull = m.skin(
    spline([
      [0, -153, 1199, 19, 21],
      [0, -162, 1210, 38, 49],
      [0, -180, 1236, 56, 71],
      [0, -192, 1263, 65, 84],
      [0, -199, 1298, 73, 93],
      [0, -203, 1344, 77, 94],
      [0, -207, 1386, 67, 81],
      [0, -209, 1411, 44, 55],
      [0, -209, 1424, 13, 16],
      [0, -209, 1425, 1, 1],
    ]),
    X,
    Y,
    W,
    0.88,
    40,
  )
  for (let s of [-1, 1]) {
    const a = [s * 72, -205, 1291]
    m.oval(a, [12, 15, 25], W)
    m.line(
      [
        [s * 74, -216, 1270],
        [s * 81, -216, 1289],
        [s * 81, -210, 1306],
        [s * 79, -198, 1305],
      ],
      6,
      31,
      5,
    )
    m.line([skull(0.32, 90 - s * 59), skull(0.255, 90 - s * 37), skull(0.16, 90 - s * 21)], 6)
  }
}
export function arm(m, a) {
  const { s, S, elbow: E, wrist: R } = a
  m.group = 'arm'
  const U = unit(sub(E, S)),
    F = unit(sub(R, E))
  // Use a continuous silhouette across deltoid, upper arm, elbow and forearm.
  const axis = ortho([s, 0, 0], U),
    v = unit(cross(U, axis))
  function limb(start, end, sections, lateral, normal) {
    const rows = sections.map(([t, r, h = r, off = 0]) => [...add(mix(start, end, t), normal, off), r, h])
    return m.skin(spline(rows, 4), lateral, normal, W, 1, 32)
  }
  const upper = limb(
    S,
    E,
    [
      [-0.218, 6],
      [-0.18, 45, 46],
      [-0.07, 68, 71],
      [0.075, 73, 76],
      [0.21, 65, 67],
      [0.34, 55, 59],
      [0.5, 55, 63],
      [0.64, 51, 59],
      [0.77, 42, 49],
      [0.89, 37, 42],
      [0.99, 37, 37],
      [1.08, 24, 24],
      [1.1, 3],
    ],
    axis,
    v,
  )
  m.oval(S, [69, 73, 72], W)
  const aa = ortho([s, 0, 0], F),
    bb = unit(cross(F, aa))
  const lower = limb(
    E,
    R,
    [
      [-0.1, 16],
      [-0.02, 36],
      [0.12, 43, 44],
      [0.26, 45, 47],
      [0.39, 42, 42],
      [0.55, 35, 35],
      [0.74, 28, 30],
      [0.91, 25, 24],
      [0.99, 28, 23],
      [1.06, 22, 20],
      [1.085, 4],
    ],
    aa,
    bb,
  )
  m.oval(E, [37, 38, 37], W)
  const sweep = (surf, w, p) =>
    m.line(
      p.map(([t, a]) => surf(t, a)),
      w,
      22,
      6,
    )
  for (let k of [-1, 1]) {
    sweep(upper, 11, [
      [0.16, k * 34],
      [0.24, k * 42],
      [0.32, k * 60],
      [0.41, k * 74],
    ])
    sweep(upper, 13, [
      [0.25, k * 114],
      [0.34, k * 99],
      [0.39, k * 93],
      [0.44, k * 81],
    ])
    sweep(upper, 12, [
      [0.43, k * 53],
      [0.5, k * 46],
      [0.58, k * 43],
      [0.674, k * 28],
    ])
    sweep(upper, 9, [
      [0.49, k * 123],
      [0.56, k * 118],
      [0.63, k * 123],
      [0.706, k * 139],
    ])
    sweep(lower, 11, [
      [0.15, k * 56],
      [0.24, k * 49],
      [0.36, k * 56],
      [0.46, k * 68],
      [0.61, k * 72],
    ])
    sweep(lower, 7, [
      [0.26, k * 124],
      [0.36, k * 112],
      [0.52, k * 107],
      [0.69, k * 113],
    ])
  }
  sweep(upper, 8, [
    [0.58, 8],
    [0.66, 0],
    [0.74, -20],
  ])
  sweep(lower, 7, [
    [0.15, -7],
    [0.25, -14],
    [0.35, -8],
    [0.42, 6],
  ])
  hand(m, a)
}
function hand(m, { s, rail, direction, hand: H, palm }) {
  m.group = 'hand'
  // Frame about the local rail. Positive b is dorsal. A half-turn exchanges
  // dorsal and palmar surfaces, and reverses the order of the four digits.
  const A = mul(rail, s * palm),
    B = mul(unit(cross(rail, direction)), palm)
  const pt = (x, b, h) => add(add(add(H, A, x), B, b), direction, h)
  const loop = [
    [-78, 0, 24, 19],
    [-61, 2, 29, 22],
    [-47, 6, 36, 22],
    [-31, 14, 42, 19],
    [-15, 22, 44, 14],
    [1, 25, 44, 12],
    [10, 23, 39, 10],
    [16, 23, 31, 6],
  ]
  const palmSurf = m.skin(
    spline(
      loop.map(([h, b, w, d]) => [...pt(0, b, h), w, d]),
      3,
    ),
    A,
    B,
    W,
    0.75,
    28,
  )
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 21.3,
      drop = j === 3 ? 4 : j === 2 ? 1 : 0,
      r = j === 3 ? 9.8 : 10.8
    const path = [
      [x, 27, 0, r],
      [x, 23, 14 - drop, r + 0.5],
      [x, 12, 24 - drop * 0.55, r],
      [x, 0, 26, r],
      [x, -14, 22, r],
      [x, -25, 9, r],
      [x, -26, -4, r * 0.96],
      [x - 1, -21, -15 + drop, r * 0.87],
      [x - 1, -19, -18 + drop, 3],
    ]
    m.tube(
      spline(
        path.map(([a, b, c, k]) => [...pt(a, b, c), k]),
        3,
      ),
      r,
      W,
      A,
      0.86,
      16,
      'finger',
    )
    if (j < 3)
      m.line(
        [
          pt(x + 10.6, 32, 1),
          pt(x + 10.6, 28, 17 - drop),
          pt(x + 10.6, 7, 31),
          pt(x + 10.6, -21, 25),
          pt(x + 10.6, -31, 6),
          pt(x + 9, -28, -11),
        ],
        2.8,
        31,
        5,
      )
  }
  const thumb = [
    [-21, 1, -46, 15],
    [-34, -10, -34, 15],
    [-43, -21, -19, 14],
    [-42, -33, -9, 12.5],
    [-32, -40, -7, 12],
    [-16, -39, -2, 11],
    [-8, -38, 0, 9],
    [-4, -37, 0, 3],
  ]
  m.tube(
    spline(
      thumb.map(([a, b, c, k]) => [...pt(a, b, c), k]),
      3,
    ),
    1,
    W,
    null,
    1,
    20,
    'finger',
  )
  m.line(
    [pt(-43, -38, 2), pt(-32, -46, 6), pt(-17, -47, 9), pt(-6, -42, 6), pt(-4, -39, -4), pt(-17, -45, -11)],
    4.6,
    20,
    7,
  )
  m.line([pt(-43, -32, -20), pt(-32, -42, -14), pt(-23, -43, -12), pt(-13, -38, -6)], 4, 24, 5)
  m.line([palmSurf(0.21, 91), palmSurf(0.34, 79), palmSurf(0.48, 69)], 4, 42, 4)
}
export function leg(m, { s, hip, knee, ankle, normal, toe, sole }) {
  const P = (f, x = 0, y = 0, z = 0) => add(mix(hip, knee, f), [s * x, y, z])
  const axis = unit(sub(knee, hip)),
    out = ortho([s, 0, 0], axis),
    up = normal ? unit(mul(cross(out, axis), s)) : ortho(Z, axis)
  m.group = 'leg'
  const thigh = m.skin(
    spline(
      [
        [0.05, 87, 86],
        [0.25, 85, 87],
        [0.43, 79, 86],
        [0.58, 73, 78],
        [0.72, 65, 69],
        [0.85, 56, 58],
        [0.99, 55, 55],
        [1.08, 38, 44],
        [1.13, 11, 19],
      ].map(([f, w, h]) => [...P(f), w, h]),
    ),
    out,
    up,
    W,
  )
  m.line([thigh(0.23, 43), thigh(0.36, 31), thigh(0.48, 25), thigh(0.58, 17)], 10)
  const shinAxis = unit(sub(knee, ankle))
  const lateral = normal ? ortho([s, 0, 0], shinAxis) : [s, 0, 0]
  const anterior = normal ? mul(unit(cross(shinAxis, lateral)), s) : Y
  if (normal) m.group = 'shin'
  const shin = m.skin(
    spline(
      [
        [-0.1, 29, 38, 2],
        [0, 53, 56, 4],
        [0.13, 47, 51, -2],
        [0.28, 50, 59, -12],
        [0.4, 49, 57, -19],
        [0.54, 40, 47, -18],
        [0.77, 28, 32, -10],
        [0.92, 27, 30, -5],
        [1.04, 28, 34, -1],
        [1.1, 20, 25, -2],
      ].map(([f, w, h, d]) => [...add(mix(knee, ankle, f), anterior, d), w, h]),
    ),
    lateral,
    anterior,
    W,
  )
  m.line([shin(0.21, -30), shin(0.29, -42), shin(0.43, -39), shin(0.55, -22), shin(0.62, -17)], 11)
  m.line([shin(0.16, 42), shin(0.29, 40), shin(0.46, 47), shin(0.72, 38)], 8)
  const foot = (d, z) => normal ? add(add(sole, toe, d), normal, z) : [s * (183 + 0.16 * d), 293 + d, z]
  const across = normal ? unit(cross(toe, normal)) : X
  m.skin(
    spline(
      [
        [-66, 25, 17, 14],
        [-49, 39, 36, 33],
        [-14, 53, 40, 46],
        [25, 57, 42, 47],
        [58, 45, 44, 38],
        [108, 33, 49, 25],
        [156, 26, 54, 22],
        [185, 25, 46, 16],
        [199, 23, 22, 10],
      ].map(([d, z, w, h]) => [...foot(d, z), w, h]),
    ),
    across,
    normal || Z,
    W,
    0.81,
  )
  const soleRows = [
    [-69, 26],
    [-52, 42],
    [10, 47],
    [72, 45],
    [137, 57],
    [177, 55],
    [202, 32],
    [205, 9],
  ].map(([d, w]) => [...foot(d, 8), w, 8])
  m.skin(soleRows, across, normal || Z, 173, 0.38, 24)
  m.line(
    [
      [s * 222, 281, 55],
      [s * 225, 302, 47],
      [s * 235, 350, 28],
      [s * 247, 397, 32],
    ].map(([x,y,z]) => normal ? add(foot(y-293,z),across,x-s*183) : [x,y,z]),
    6,
    32,
    7,
  )
  m.group = 'shorts'
  const shorts = m.skin(
    spline(
      [
        [-0.2, 44, 47],
        [-0.1, 82, 83],
        [0.05, 93, 97],
        [0.25, 93, 97],
        [0.399, 85, 91],
        [0.42, 86, 92],
      ].map(([f, w, h]) => [...P(f), w, h]),
    ),
    out,
    up,
    78,
    0.85,
  )
  m.line([shorts(0.33, -14), shorts(0.59, 0), shorts(0.77, 5), shorts(0.99, 8)], 6, 33, 4)
}
export function pelvis(m) {
  m.group = 'shorts'
  m.skin(
    spline([
      [0, -132, 443, 91, 59],
      [0, -127, 459, 139, 88],
      [0, -126, 497, 168, 113],
      [0, -132, 556, 174, 116],
      [0, -135, 605, 164, 108],
      [0, -138, 642, 150, 99],
      [0, -138, 650, 151, 99],
    ]),
    X,
    Y,
    78,
    0.84,
    40,
  )
  m.skin(
    [
      [0, -138, 635, 153, 102],
      [0, -139, 654, 152, 101],
    ],
    X,
    Y,
    65,
    0.84,
    40,
  )
}
export function athlete(m, p) {
  torso(m, p.t)
  pelvis(m)
  for (const l of p.legs) leg(m, l)
  for (const a of p.arms) arm(m, a)
}

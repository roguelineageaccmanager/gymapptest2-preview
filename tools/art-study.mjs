// Run from the repository root with sharp installed in a parent folder.
import sharp from 'sharp'
const white = '#fff',
  ink = '#1c2024',
  pad = '#50545a',
  steel = '#c1c6cb',
  light = '#e8ebee',
  black = '#30343a'
let svg, strapped
function path(d, f = 'none', w = 2.2, s = ink) {
  svg +=
    '<path d="' +
    d +
    '" stroke="' +
    s +
    '" stroke-width="' +
    w +
    '" fill="' +
    f +
    '"/>'
}
function tube(d, w = 9, c = light) {
  path(d, 'none', w + 3.6)
  path(d, 'none', w, c)
}
function line(x, y, X, Y, w, c) {
  tube('M' + x + ' ' + y + 'L' + X + ' ' + Y, w, c)
}
function disc(x, y, r, f = steel, w = 2) {
  svg +=
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" fill="' +
    f +
    '" stroke="' +
    ink +
    '" stroke-width="' +
    w +
    '"/>'
}
function rect(x, y, w, h, r = 3, f = steel) {
  svg +=
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    f +
    '" stroke="' +
    ink +
    '" stroke-width="2"/>'
}
function group(x, y, angle = 0, scale = 1) {
  svg +=
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') rotate(' +
    angle +
    ') scale(' +
    scale +
    ')">'
}
function end() {
  svg += '</g>'
}
function stack(x, y, b, lift) {
  line(x - 21, y, x - 21, b, 9)
  line(x + 21, y, x + 21, b, 9)
  for (let s of [-9, 9]) line(x + s, y, x + s, b, 3, steel)
  let top = b - 86 - (lift ? 19 : 0)
  path('M' + x + ' ' + y + 'V' + top, 'none', 3)
  for (let i = 0; i < 10; i++) {
    let h = b - 14 - i * 8 - (lift && i >= 6 ? 19 : 0)
    rect(x - 18, h, 36, 8, 2, pad)
    disc(x + 7, h + 4, 1.8, light, 1)
  }
  rect(x - 28, y - 7, 56, 13)
  rect(x - 28, b - 7, 56, 13)
  disc(x, y, 7)
  disc(x, y, 2, ink)
}
function plate(x, y, s) {
  line(x - 13 * s, y - 3, x + 25 * s, y + 6, 7)
  for (let i of [0, 6]) {
    disc(x + s * i, y + i * 0.18, 23, black)
    disc(x + s * i, y + i * 0.18, 18, pad, 1.5)
  }
  disc(x + s * 6, y + 1, 8)
  line(x + s * 7, y + 1, x + 26 * s, y + 5, 6, steel)
  disc(x + 26 * s, y + 5, 3.8)
}
// Front three-quarter view. Hip origin (220,216).
function trunk() {
  path(
    'M201 102Q211 97 208 87L225 83Q222 98 239 103Q263 107 259 130L247 157Q235 176 243 200L201 202Q204 183 193 161L181 133Q172 108 201 102Z',
    white,
  )
  path(
    'M189 115Q206 117 210 124M217 121Q228 115 241 116M210 130L208 142Q199 147 190 139M211 143Q225 149 238 136M209 151L210 179M198 154Q204 151 206 154M214 154Q224 150 229 154M199 165L206 164M215 165L224 163M201 175L207 174M215 175L223 173M239 151L231 161M238 161L231 171M236 174L229 183',
    'none',
    1.45,
  )
  path(
    'M210 98L202 96Q198 95 197 86L194 84L197 77Q193 59 210 57C230 54 234 76 225 86L223 94',
    white,
  )
  path(
    'M220 82Q226 75 225 83L222 87M206 101L210 109M222 97L216 110',
    'none',
    1.45,
  )
}
function legs(cable = false) {
  for (let side of [-1, 1]) {
    let x = 220 + side * 22,
      y = 216 + side * 6
    group(x, y)
    if (cable) {
      path(
        'M0 -12Q-28 -19 -58 -17Q-73 -18 -78 -10L-112 36L-103 43Q-82 30 -64 5Q-11 19 3 12Z',
        white,
      )
      path(
        'M-110 32L-122 17Q-127 14 -129 20L-114 49Q-110 56 -101 44L-102 38',
        white,
      )
      path('M-72 -7L-64 -4M-95 28Q-79 18 -77 8', 'none', 1.4)
    } else {
      path(
        'M-1 -14Q-27 -12 -51 5Q-62 9 -59 22L-56 49Q-57 64 -60 80L-50 83Q-37 53 -38 28Q-6 28 11 11Z',
        white,
      )
      path(
        'M-59 76Q-63 81 -79 86Q-85 91 -77 93L-58 92Q-52 90 -48 88L-49 79',
        white,
      )
      path('M-54 17Q-50 21 -45 18M-45 33L-51 64M-48 12L-33 10', 'none', 1.45)
    }
    end()
  }
  path(
    'M199 191Q220 198 243 191Q259 218 244 230L206 243L195 220L201 215L176 220L168 202Z',
    black,
  )
  path(
    'M199 196Q222 204 245 197M200 215L219 209M207 237L229 229',
    'none',
    1.3,
    '#82878c',
  )
}
function limb(x, y, X, Y, upper) {
  let len = Math.hypot(X - x, Y - y),
    a = (Math.atan2(Y - y, X - x) * 180) / Math.PI
  group(x, y, a)
  let d = upper ? 'M-5 -10Q6 -16 17 -10Q29 -11 ' : 'M-3 -8Q11 -13 25 -9L'
  path(
    d +
      len +
      ' -6Q' +
      (len + 7) +
      ' 0 ' +
      len +
      ' 6L' +
      len * 0.64 +
      ' 8Q16 14 -3 9Q-11 4 -5 -10Z',
    white,
  )
  if (!upper) path('M-3 -5L-3 5', 'none', 7, white)
  path(
    upper
      ? 'M4 -10Q14 -4 15 3M20 6Q30 8 ' + (len - 4) + ' 2'
      : 'M6 -5Q15 -4 ' + (len - 3) + ' 1',
    'none',
    1.3,
  )
  end()
}
function hand(x, y, angle, side) {
  group(x, y, angle)
  svg += '<g transform="scale(' + side + ' 1)">'
  path('M-8 5L-9 -3Q-9 -9 -4 -9L6 -8Q10 -7 9 -2L8 4Q6 10 0 8L-5 7Z', white, 1.9)
  path(
    'M-8 3Q-12 -4 -8 -5L-2 -2Q1 2 -5 2L-5 5M-4 -8L-4 -4M1 -8L1 -2M5 -7L5 -2',
    'none',
    1.5,
  )
  if (strapped) path('M2 -9L2 8', 'none', 4, black)
  end()
  end()
}
function arm(s, p, e) {
  let x = 218 + s * 35,
    y = 119 + s * 6
  limb(x, y, ...e, true)
  limb(...e, ...p, false)
  if (strapped) {
    group(...p, (Math.atan2(e[1] - p[1], e[0] - p[0]) * 180) / Math.PI)
    rect(9, -9, 7, 18, 1, black)
    path('M12 5Q5 0 1 0', 'none', 4, black)
    end()
  }
}
function seat(back = false) {
  line(220, 221, 220, 305, 14)
  rect(209, 247, 22, 22)
  disc(226, 258, 4, black)
  path('M166 300L241 286L286 295L211 312Z', steel)
  line(175, 299, 246, 316, 10)
  if (back) {
    tube('M217 237L249 217L260 100', 11)
    path('M202 103Q202 96 209 96L254 104Q260 105 258 115L249 209L198 198Z', pad)
  }
  path('M171 218L221 209L258 220L257 233L210 244L171 232Z', pad)
}
function footbase() {
  line(106, 293, 222, 273, 10)
  line(102, 292, 212, 318, 10)
  line(221, 274, 283, 288, 10)
}

function row(iso, g, f) {
  footbase()
  seat()
  if (!iso) {
    stack(47, 64, 286, f)
    line(48, 286, 187, 309, 10)
    line(48, 64, 128, 81, 10)
    line(118, 72, 178, 84, 8)
  }
  line(191, 280, 198, 150, 10)
  legs()
  trunk()
  path(
    'M170 125L203 131Q208 132 208 140L202 186L167 179Q162 178 163 170L165 131Z',
    pad,
  )
  path('M171 130L169 174L198 180', 'none', 2, steel)
  const mx = f ? 186 : 142,
    my = (iso ? 129 : 155) - (f ? (iso ? 0 : 8) : 0)
  for (let s of [-1, 1]) {
    const X = mx + s * 57,
      Y = my + s * 11,
      wide = /wide/i.test(g),
      over = /over/i.test(g)
    if (iso) {
      let px = 156 + s * 66,
        py = 280 + s * 13
      line(px, py, 194, 284, 10)
      tube(
        'M' +
          px +
          ' ' +
          py +
          'L' +
          (X - 16) +
          ' ' +
          (Y + 66) +
          'L' +
          X +
          ' ' +
          Y,
        9,
      )
      disc(px, py, 10, pad)
      disc(px, py, 4)
      plate(X - 16, Y + 66, s)
    } else {
      let px = 148 + s * 30,
        py = 78 + s * 6
      line(px, py, X, Y, 9)
      disc(px, py, 8, pad)
      disc(px, py, 3)
    }
    const point = (w, h) => [mx + s * w, my + s * w * 0.2 + h]
    const a = point(22, 0),
      b = point(66, 0)
    line(...a, ...b, 6, steel)
    for (let w of [22, 66]) {
      let [x, y] = point(w, 0)
      line(x, y - 17, x, y + 14, 6, black)
      if (iso) line(x - 13, y - 17 - s * 2, x + 13, y - 17 + s * 2, 6, black)
    }
    let p = point(wide ? 66 : 22, over ? -17 : 0)
    let e = f
      ? [s < 0 ? (wide ? 167 : 202) : wide ? 289 : 266, my + (s < 0 ? 34 : 18)]
      : [(218 + s * 35 + p[0]) / 2, (119 + s * 6 + p[1]) / 2 + 10]
    arm(s, p, e)
    hand(...p, over ? 11 : 90, s)
  }
}
function press(high, g, f) {
  let angled = g === 'angled',
    neutral = g === 'neutral'
  if (high) svg += '<g transform="translate(0 60) scale(.89)">'
  footbase()
  if (!high) {
    stack(302, 51, 282, f)
    line(302, 282, 260, 288, 10)
    line(302, 54, 193, 33, 11)
  } else line(272, 283, 278, 43, 12)
  seat(true)
  legs()
  trunk()
  for (let s of [-1, 1]) {
    let x = (high ? (f ? 207 : 197) : f ? 141 : 199) + s * (high ? 59 : 54)
    let y = (high ? (f ? -11 : 63) : f ? 115 : 132) + s * 10
    let px = high ? 284 + s * 45 : 240 + s * 47,
      py = high ? 43 + s * 9 : 42 + s * 9
    if (high) {
      line(278, 43, px, py, 9)
      tube(
        'M' +
          px +
          ' ' +
          py +
          'L' +
          (x + 26) +
          ' ' +
          (y - 12) +
          'L' +
          x +
          ' ' +
          y,
        10,
      )
      plate(x + 26, y - 12, s)
    } else {
      line(px, py, x, y, 10)
    }
    disc(px, py, 9, pad)
    disc(px, py, 4)
    let m = x - s * 17,
      n = y - s * 3
    line(x + s * 15, y + s * 3, m, n, 6, black)
    line(m, n, m, n + 26, 6, black)
    if (high) line(m, n + 26, x + s * 12, y, 6, black)
    let p = neutral ? [m, n + 14] : angled ? [x - s * 2, y + 12] : [x, y]
    let e = high
      ? f
        ? [(p[0] + 218 + s * 35) / 2 + s * 6, 54 + s * 7]
        : [x + s * 8, 129 + s * 10]
      : f
        ? [176 + s * 43, 133 + s * 8]
        : [248 + s * 49, 165 + s * 8]
    arm(s, p, e)
    hand(...p, neutral ? 90 : angled ? -s * 42 : 11, s)
  }
  if (high) end()
}
function dHandle() {
  disc(0, -29, 5, light)
  disc(0, -29, 2, light, 1)
  tube('M-18 2Q-17 -10 -6 -21Q0 -27 6 -21Q17 -10 18 2Z', 4, steel)
  line(-15, 2, 15, 2, 7, black)
}
function closeHandle() {
  tube('M-12 -14L-12 13L12 18L12 -9Z', 4, steel)
  line(-12, -12, -12, 12, 7, black)
  line(12, -7, 12, 17, 7, black)
  tube('M-12 -14L-20 -2L12 -9M-12 13L-20 -2L12 18', 3, steel)
  disc(-22, -2, 4, light)
  disc(-22, -2, 1.8, white, 1)
}
function cable(lat, f) {
  stack(43, 15, 304, f)
  line(44, 305, 245, 323, 10)
  if (lat) {
    svg += '<g transform="translate(-18 69) scale(.83)">'
    seat()
    legs()
    trunk()
    line(155, 294, 155, 201, 9)
    line(141, 197, 208, 211, 18, pad)
    disc(208, 211, 10, black)
    arm(1, [208, 199], [263, 178])
    hand(208, 199, 12, 1)
    let p = f ? [141, 123] : [163, -4]
    arm(-1, p, f ? [141, 183] : [165, 54])
    group(...p)
    dHandle()
    end()
    hand(...p, 0, -1)
    end()
    let x = p[0] * 0.83 - 18,
      y = p[1] * 0.83 + 69
    line(43, 15, 128, 19, 10)
    disc(128, 19, 8)
    disc(128, 19, 3)
    path('M43 8L128 11Q137 11 135 20L' + x + ' ' + (y - 30), 'none', 3)
    rect(x - 3, y - 34, 6, 9, 3, steel)
  } else {
    line(200, 231, 200, 316, 10)
    line(269, 241, 269, 323, 10)
    line(179, 316, 281, 324, 9)
    rect(161, 226, 125, 17, 7, pad)
    for (let s of [-1, 1]) {
      let x = 101 + s * 22,
        y = 250 + s * 6
      line(x + 6, y + 58, x + 4, y, 9)
      line(x - 10, y - 21, x + 13, y + 20, 10, pad)
    }
    legs(true)
    trunk()
    let x = f ? 187 : 141,
      y = f ? 168 : 157
    disc(61, 188, 11)
    disc(61, 188, 4)
    path(
      'M43 8Q53 8 52 22L50 188Q53 205 70 194L' + (x - 28) + ' ' + (y - 2),
      'none',
      3,
    )
    line(x - 36, y - 2 + ((196 - y) * 8) / (x - 98), x - 26, y - 2, 3, steel)
    group(x, y)
    closeHandle()
    end()
    for (let s of [-1, 1]) {
      let p = [x + s * 12, y + 2 + s * 2]
      arm(
        s,
        p,
        f ? [s < 0 ? 203 : 272, 180 + s * 7] : [180 + s * 22, 149 + s * 5],
      )
      hand(...p, 90, s)
    }
  }
}
for (let [id, list] of Object.entries({
  'machine-low-row': 'close wide',
  'iso-lateral-row-machine':
    'closeNeutral wideNeutral closeOverhand wideOverhand',
  'pulldown-one': 'handle',
  'seated-row': 'neutralhandle',
  'chest-press-machine': 'neutral overhand',
  'plate-loaded-shoulder-press': 'neutral overhand angled',
  icon: 'handle neutralhandle',
})) {
  for (let g of list.split(' ')) {
    const icon = id === 'icon',
      held = ['pulldown-one', 'seated-row'].includes(id)
    for (strapped of !icon && !id.includes('press') ? [false, true] : [false]) {
      let key = icon
        ? 'attachments/' + g
        : (held ? 'held/' : 'grips/') + id + '--' + g
      if (strapped) key += '--straps'
      let first = !strapped && list.split(' ')[0] === g
      for (let i of icon ? [0, 1] : [0, 1, 2]) {
        let f = i === 2
        svg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="1440" height="1440" stroke-linejoin="round" stroke-linecap="round">'
        if (!icon)
          group(
            id === 'machine-low-row'
              ? 28
              : id === 'seated-row'
                ? 22
                : id === 'pulldown-one'
                  ? 52
                  : id === 'chest-press-machine'
                    ? -36
                    : -11,
            0,
          )
        if (icon) {
          if (g === 'handle') {
            group(180, 269, 0, 7)
            dHandle()
          } else {
            group(201, 169, -25, 6.6)
            closeHandle()
          }
          end()
        } else if (held) cable(g === 'handle', f)
        else if (id.includes('press')) press(id.startsWith('plate'), g, f)
        else row(id.startsWith('iso'), g, f)
        if (!icon) end()
        svg += '</svg>'
        let size = i === 0 ? 144 : icon ? 480 : held ? 320 : 360
        let name = key + (i === 0 ? '-t' : icon ? '' : '-' + i) + '.webp'
        let dst = 'assets/guide/' + name
        await write(dst, size)
        if (first && !icon) {
          const base =
            'figures/' +
            (held
              ? g === 'handle'
                ? 'single-arm-lat-pulldown'
                : 'seated-cable-row'
              : id) +
            '-' +
            (i || 't') +
            '.webp'
          await write('assets/guide/' + base, i ? 360 : 144)
        }
      }
    }
  }
}
async function write(dst, size) {
  const name = dst
  await sharp(Buffer.from(svg))
    .resize(size)
    .webp({ lossless: true })
    .toFile(dst)
  let { data, info } = await sharp(dst)
    .raw()
    .toBuffer({ resolveWithObject: true })
  let alphas = new Set()
  if (info.width !== size || info.height !== size || info.channels !== 4)
    throw Error(name)
  for (let k = 3; k < data.length; k += 4) {
    let a = data[k]
    alphas.add(a)
    if (
      a &&
      ((k >> 2) % size === 0 ||
        (k >> 2) % size === size - 1 ||
        k < 4 * size ||
        k > data.length - 4 * size)
    )
      throw Error('clipped ' + name)
  }
  if (!alphas.has(0) || !alphas.has(255) || alphas.size < 32) throw Error(name)
}

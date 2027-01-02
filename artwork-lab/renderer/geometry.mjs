// All dimensions in mm. X right, Y toward tower, Z up.
export const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  rad = Math.PI / 180
export const add = (a, b, k = 1) => a.map((v, i) => v + k * b[i]),
  sub = (a, b) => add(a, b, -1),
  mul = (a, k) => a.map((x) => k * x)
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (len(a) || 1))
export const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]
export const mix = (a, b, t) => add(a, sub(b, a), t),
  ortho = (a, n) => unit(add(a, n, -dot(a, n)))
export function spline(p, n = 4) {
  let out = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i],
      b = p[i],
      c = p[i + 1],
      d = p[i + 2] || c
    for (let j = 0; j < n; j++) {
      const t = j / n
      out.push(
        b.map(
          (v, k) =>
            v +
            0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))),
        ),
      )
    }
  }
  return [...out, p.at(-1)]
}
const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e
export class Model {
  meshes = []
  lines = []
  group = 'frame'
  // Surface of varying superelliptical cross-section. Returns a surface coordinate map for ink.
  skin(rows, u, v, tone, e = 1, N = 32, tag = '') {
    const at = (i, t) => {
      let [x, y, z, w, h = w] = rows[i]
      return add(
        add([x, y, z], typeof u === 'function' ? u(i) : u, w * pow(Math.cos(t), e)),
        typeof v === 'function' ? v(i) : v,
        h * pow(Math.sin(t), e),
      )
    }
    const verts = [],
      faces = []
    for (let i = 0; i < rows.length; i++) {
      for (let j = 0; j < N; j++) {
        const a = i * N + j,
          b = i * N + ((j + 1) % N)
        verts.push(at(i, (j * Math.PI * 2) / N))
        if (i) faces.push(a - N, b - N, a, b - N, b, a)
      }
    }
    for (let j = 1, k = verts.length - N; j < N - 1; j++) faces.push(0, j + 1, j, k, k + j, k + j + 1)
    this.meshes.push({ verts, faces, tone, tag, group: this.group })
    return (f, angle) => {
      let l = Math.min(rows.length - 1, Math.max(0, f * (rows.length - 1)))
      return mix(at(Math.floor(l), angle * rad), at(Math.ceil(l), angle * rad), l % 1)
    }
  }
  tube(path, r, tone, axis = null, e = 1, N = 24, tag = '') {
    const normals = [],
      bin = []
    let last = axis
    for (let i = 0; i < path.length; i++) {
      let t = unit(sub((path[i + 1] || path[i]).slice(0, 3), (path[i - 1] || path[i]).slice(0, 3)))
      if (!last || Math.abs(dot(t, last)) > 0.995) last = Math.abs(t[0]) < 0.9 ? X : Y
      last = ortho(last, t)
      normals.push(last)
      bin.push(cross(t, last))
    }
    return this.skin(
      path.map((p) => (p.length > 3 ? p : [...p, ...(Array.isArray(r) ? r : [r])])),
      (i) => normals[i],
      (i) => bin[i],
      tone,
      e,
      N,
      tag,
    )
  }
  rod(a, b, r, tone, tag = '') {
    this.tube([a, b], r, tone, null, 1, 24, tag)
  }
  oval(c, d, tone, tag = '') {
    this.skin(
      Array.from({ length: 17 }, (_, j) => {
        let a = ((j - 8) * Math.PI) / 16
        return [...add(c, Z, d[2] * Math.sin(a)), d[0] * Math.cos(a), d[1] * Math.cos(a)]
      }),
      X,
      Y,
      tone,
      1,
      28,
      tag,
    )
  }
  block([x, y, z], [w, d, h], tone, r = 5, e = 0.27, tag = '') {
    w /= 2
    d /= 2
    h /= 2
    r = Math.min(w, d, h, r)
    let a = [
      [0, 1],
      [0.3, 0.28],
      [1, 0],
    ]
    this.skin(
      [-1, 1].flatMap((s) =>
        (s < 0 ? a : [...a].reverse()).map(([k, l]) => [x, y, z + s * (h - r * k), w - r * l, d - r * l]),
      ),
      X,
      Y,
      tone,
      e,
      40,
      tag,
    )
  }
  line(path, width = 9, tone = 19, bias = 5) {
    this.lines.push({ path: spline(path, 6), width, tone, bias, group: this.group })
  }
}

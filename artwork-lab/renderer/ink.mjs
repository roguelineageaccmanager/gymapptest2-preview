/* global Buffer */
// Deterministic two-sided triangle rasterizer. Everything is drawn on clear alpha.
// Ink is depth tested against the same surface buffer as the equipment.
import sharp from 'sharp'
import { unit, cross, sub, dot } from './geometry.mjs'
function modelCut(name) {
  return name === 'grip45' ? 0.84 : name === 'grip75' ? 0.65 : 0.742
}
const key = 19
export function render(model, cam, n = 1536, style = 'ink', small = false) {
  const scale = n / cam.size,
    depth = new Float32Array(n * n).fill(-1e6)
  const values = new Uint8Array(n * n),
    mat = new Uint8Array(n * n),
    groups = new Uint8Array(n * n)
  const project = (p) => {
    const [x, y, z] = cam.project(p)
    return [(x - cam.cx) * scale + n / 2, (y - cam.cy) * scale + n / 2, z]
  }
  const flat = style === 'flat',
    cel = style === 'tone'
  const lamp = unit([cam.dir[0] - 0.65, cam.dir[1] - 0.28, cam.dir[2] + 0.84])
  function tri(a, b, c, v, material, g) {
    const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))),
      x1 = Math.min(n - 1, Math.floor(Math.max(a[0], b[0], c[0])))
    const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))),
      y1 = Math.min(n - 1, Math.floor(Math.max(a[1], b[1], c[1])))
    if (x1 < x0 || y1 < y0) return
    const x = b[0] - a[0],
      y = b[1] - a[1],
      u = c[0] - a[0],
      w = c[1] - a[1],
      den = x * w - y * u
    if (Math.abs(den) < 1e-8) return
    const k = w / den,
      l = -u / den,
      h = -y / den,
      j = x / den,
      zb = b[2] - a[2],
      zc = c[2] - a[2]
    for (let row = y0; row <= y1; row++) {
      let f = k * (x0 - a[0]) + l * (row - a[1]),
        s = h * (x0 - a[0]) + j * (row - a[1]),
        i = row * n + x0
      for (let col = x0; col <= x1; col++, i++, f += k, s += h) {
        if (f < -1e-6 || s < -1e-6 || f + s > 1.000001) continue
        const z = a[2] + f * zb + s * zc
        if (z < depth[i]) continue
        depth[i] = z
        values[i] = v
        mat[i] = material
        groups[i] = g
      }
    }
  }
  for (const { verts, faces, tone, group, tag } of model.meshes) {
    if (!cam.show(group)) continue
    const pp = verts.map(project),
      g =
        tag === 'finger'
          ? 3
          : group === 'hand'
            ? 2
            : group === 'link' || group === 'bar'
              ? 4
              : group === 'cable'
                ? 5
                : tone === 255
                  ? 1
                  : 6
    for (let k = 0; k < faces.length; k += 3) {
      let a = faces[k],
        b = faces[k + 1],
        c = faces[k + 2],
        color = tone
      if (!flat) {
        const normal = unit(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])))
        let light = dot(normal, lamp) * Math.sign(dot(normal, cam.dir))
        if (tone === 255) color = cel ? (light < 0.06 ? 180 : light < 0.38 ? 222 : 252) : light < -0.27 ? 231 : 255
        else if (tone > 37)
          color = Math.max(
            26,
            Math.min(240, tone + (light < -0.08 ? -29 : light < 0.34 ? -14 : light > 0.87 ? 7 : 0)),
          )
      }
      tri(pp[a], pp[b], pp[c], color, tone, g)
    }
  }
  // Print-weight separators, with a larger value discontinuity required within the same skin.
  const ink = new Uint8Array(n * n)
  function disc(x, y, r, z = Infinity, t = key) {
    const rr = (r + 0.28) ** 2
    for (let j = Math.max(0, Math.ceil(y - r - 0.28)); j <= Math.min(n - 1, y + r + 0.28); j++)
      for (let i = Math.max(0, Math.ceil(x - r - 0.28)); i <= Math.min(n - 1, x + r + 0.28); i++) {
        let p = j * n + i
        if ((x - i) ** 2 + (y - j) ** 2 <= rr && depth[p] <= z) ink[p] = t
      }
  }
  const factor = (n / 480) * (small ? (cam.grip ? 1.64 : 1.32) : 1) * (cam.grip ? 1.08 : 1) * (cel ? 0.77 : 1)
  function boundary(i, j, x, y) {
    const a = mat[i],
      b = mat[j],
      z = Math.abs(depth[i] - depth[j])
    if (!a && !b) return
    let g = groups[i],
      h = groups[j],
      r
    if (!a || !b) r = g === 5 || h === 5 ? 0.68 : 1.04
    else if (a !== b) r = g === 3 || h === 3 ? 0.57 : g === 4 || h === 4 ? 0.63 : 0.72
    else if (g === 3 || h === 3) {
      if (z < Math.max(3, 5 / scale)) return
      r = 0.43
    } else if (z > Math.max(a === 255 ? 21 : 15, 10 / scale)) r = a === 255 ? 0.86 : 0.67
    else return
    disc(x, y, r * factor)
  }
  for (let y = 1; y < n - 1; y++)
    for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) {
      if (!mat[i] && !mat[i - 1] && !mat[i - n]) continue
      boundary(i, i - 1, x - 0.5, y)
      boundary(i, i - n, x, y - 0.5)
    }
  if (!cel)
    for (const { path, width, tone, bias, group } of model.lines) {
      if (!cam.show(group) || (small && width < 6 && group !== 'hand')) continue
      const pts = path.map(project)
      for (let i = 1; i < pts.length; i++) {
        const [x, y, z] = pts[i - 1],
          [u, v, w] = pts[i],
          k = Math.ceil(Math.hypot(u - x, v - y)) + 1
        for (let j = 0; j <= k; j++) {
          let f = j / k,
            T = (i - 1 + f) / (pts.length - 1)
          let r = width * 0.5 * scale * Math.pow(Math.sin(Math.PI * T), 0.72) * (flat ? 1.06 : 1)
          if (r > 0.1) disc(x + (u - x) * f, y + (v - y) * f, r, z + (w - z) * f + bias, tone)
        }
      }
    }
  const pixels = Buffer.alloc(n * n * 4)
  for (let i = 0; i < values.length; i++) {
    if (cam.grip && i / n > modelCut(cam.name) * n) continue
    const k = i * 4,
      t = ink[i] || values[i]
    if (!t) continue
    const cool = t >= 45 && t < 242
    pixels[k] = cool ? t - 3 : t
    pixels[k + 1] = t
    pixels[k + 2] = cool ? t + 4 : t
    pixels[k + 3] = 255
  }
  return sharp(pixels, { raw: { width: n, height: n, channels: 4 } })
}

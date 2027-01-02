import { dot, cross, sub, rad } from '../renderer/geometry.mjs'
export const cameras = {
  high: [-39, 20],
  low: [-5, 16],
  mid: [-35, 23],
  near: [-28, 21],
  rear: [-32, 12],
  front: [-126, 18],
  side: [-68, 22],
  lens: [-35, 23, 8400],
  grip45: [0, 45],
  grip60: [0, 60],
  grip75: [0, 75],
  offset: [-9, 60],
  attachment: [0, 13],
  feet: [-45, 24],
  station: [-42, 9],
  palm: [-12, 31],
}
export function camera(name, scenes) {
  const [a, b, distance] = cameras[name],
    yaw = a * rad,
    h = b * rad
  const dir = [Math.sin(yaw) * Math.cos(h), -Math.cos(yaw) * Math.cos(h), Math.sin(h)]
  const right = [Math.cos(yaw), Math.sin(yaw), 0],
    up = cross(dir, right)
  const grip = name.startsWith('grip') || name === 'offset',
    close = grip || name === 'palm'
  const show = (g) =>
    close
      ? ['body', 'arm', 'hand', 'bar', 'link', 'lead'].includes(g)
      : name === 'attachment'
        ? ['bar', 'link'].includes(g)
        : name === 'station'
          ? !['body', 'arm', 'hand', 'leg', 'shorts'].includes(g)
          : name === 'feet'
            ? ['leg', 'base'].includes(g)
            : true
  function project(p) {
    let q = sub(p, [0, 180, 1140]),
      z = dot(dir, q),
      s = distance ? distance / (distance - z) : 1
    return [s * dot(right, q), -s * dot(up, q), z]
  }
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    bottom = -Infinity
  for (const m of scenes)
    for (const obj of m.meshes)
      if (show(obj.group))
        for (const p of obj.verts) {
          let [x, y] = project(p)
          l = Math.min(l, x)
          r = Math.max(r, x)
          t = Math.min(t, y)
          bottom = Math.max(bottom, y)
        }
  let cx = (r + l) / 2,
    cy = (t + bottom) / 2,
    size = Math.max(r - l, bottom - t) * 1.075
  if (close) size = 1304
  if (name === 'palm') {
    let q = project(scenes[0].pose.arms[1].hand)
    ;[cx, cy] = q
    size = 267
  }
  return { name, show, project, cx, cy, size, dir, grip, close }
}

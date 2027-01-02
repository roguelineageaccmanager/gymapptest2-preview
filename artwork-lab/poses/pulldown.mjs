import { add, sub, dot, unit, ortho, len, mix, rad } from '../renderer/geometry.mjs'
import { grips, shaft } from '../attachments/latbar.mjs'
export const upper = 322,
  fore = 267,
  handLength = 67
function solve(s, w, target) {
  let v = sub(w, s),
    d = len(v),
    axis = unit(v)
  const pole = ortho(sub(target, s), axis)
  let along = (upper ** 2 - fore ** 2 + d * d) / (2 * d)
  if (d >= upper + fore || d <= upper - fore) throw Error('Unreachable wrist ' + d)
  return add(add(s, axis, along), pole, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)))
}
export function pose(grip, t) {
  const { x, palm } = grips[grip],
    { h, axis } = shaft(x),
    wide = grip === 'wide',
    sup = palm < 0
  const shoulder = [192 + 10 * t, -221 - 12 * t, 1134 - 41 * t]
  const d = Math.sqrt(upper ** 2 + fore ** 2 + 2 * upper * fore * Math.cos(21 * rad)) + handLength
  const top = shoulder[2] + Math.sqrt(d * d - (x - shoulder[0]) ** 2 - shoulder[1] ** 2) - h
  const center = [0, 5 * Math.sin(Math.PI * t) - 53 * t ** 4, top * (1 - t) + 1106 * t]
  let arms = [-1, 1].map((s) => {
    let S = [s * shoulder[0], ...shoulder.slice(1)],
      hand = add(center, [s * x, 0, h]),
      rail = [axis[0], 0, s * axis[2]]
    let aim = mix(
      [s * (sup ? 202 : wide ? 427 : 335), sup ? -30 : -155, 1340],
      [s * (sup ? 239 : wide ? 445 : 357), -243, 762],
      t,
    )
    if (grip === 'overhand') {
      aim = mix([s * 300, -86, 1340], [s * 320, -210, 762], t)
      aim[1] += 90 * Math.sin(Math.PI * t)
    }
    let direction = ortho(sub(hand, S), rail),
      wrist,
      elbow
    for (let j = 0; j < 16; j++) {
      wrist = add(hand, direction, -handLength)
      elbow = solve(S, wrist, aim)
      direction = ortho(sub(hand, elbow), rail)
    }
    const flex = Math.acos(dot(unit(sub(elbow, S)), unit(sub(wrist, elbow)))) / rad
    return { s, S, hand, rail, wrist, elbow, direction, flex, palm }
  })
  const legs = [-1, 1].map((s) => ({
    s,
    hip: [s * 94, -131, 546],
    knee: [s * 171, 295, 511],
    ankle: [s * 183, 293, 76],
  }))
  return { grip, t, center, arms, legs }
}

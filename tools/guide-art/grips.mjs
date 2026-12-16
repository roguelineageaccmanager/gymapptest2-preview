// Loaded beside the original Gym Tracker rig in the offline renderer.
// x is bilateral spacing, y is elevation and z points forward. All distances in metres.
export const studies = {
  'machine-low-row': ['close', 'wide'],
  'iso-lateral-row-machine': [
    'closeNeutral',
    'wideNeutral',
    'closeOverhand',
    'wideOverhand',
  ],
  'chest-press-machine': ['neutral', 'overhand'],
  'plate-loaded-shoulder-press': ['neutral', 'overhand', 'angled'],
}
export function register(moves) {
  for (const [id, choices] of Object.entries(studies)) {
    const source = moves[id]
    const low = id === 'machine-low-row',
      iso = id === 'iso-lateral-row-machine'
    const high = id === 'plate-loaded-shoulder-press',
      row = iso || low
    // The axle and starting crosspiece define a fixed radius. Compute the second
    // endpoint on that circle. Both left and right arms keep their length.
    const [ax, ay, az, y0, z0, end] = low
      ? [0.436, 1.56, 0.801, 0.82, 0.535, 0.216]
      : iso
        ? [0.455, 0.245, 0.585, 0.975, 0.574, 0.19]
        : high
          ? [0.465, 1.318, -0.5, 1.177, 0.066, 1.619]
          : [0.465, 1.85, -0.37, 0.982, 0.146, 0.46]
    const radius2 = (ay - y0) ** 2 + (az - z0) ** 2
    const to = high
      ? [end, az + Math.sqrt(radius2 - (end - ay) ** 2)]
      : [ay + Math.sign(y0 - ay) * Math.sqrt(radius2 - (end - az) ** 2), end]
    const stations = [[y0, z0], to]
    // Every handle remains on the lever even when the other position is active.
    function rails(y, z) {
      if (row) {
        const a = 0.215,
          b = 0.394
        return [
          [a, y, z, 0, 1, 0],
          [b, y, z, 0, 1, 0],
          ...(iso
            ? [
                [a + 0.016, y + 0.077, z, 1, 0, 0],
                [b + 0.016, y + 0.077, z, 1, 0, 0],
              ]
            : []),
        ]
      }
      if (high)
        return [
          [0.23, y, z, 0, 0, 1],
          [0.371, y, z, 1, 0, 0],
          [0.3, y, z + 0.064, 0.829, 0, -0.56],
        ]
      return [
        [0.244, y, z, 0, 1, 0],
        [0.364, y + 0.071, z, 1, 0, 0],
      ]
    }
    const ends = ([x, y, z, u, v, w], s, d) => [
      (x + u * d) * s,
      y + v * d,
      z + w * d,
    ]
    function props(k, j, i) {
      source.parts[0](k, j, i)
      const [y, z] = stations[i]
      k.beam([-ax, ay, az], [ax, ay, az], 0.05)
      if (!high) k.beam([0, ay, row ? 1.1 : -0.5], [0, ay, az], 0.055)
      if (high) k.beam([0, 1.28, -0.5], [0, ay, -0.5], 0.055)
      const bars = rails(y, z)
      for (const s of [-1, 1]) {
        const pivot = [ax * s, ay, az]
        k.disc(pivot, 0.052, 0.09, 'x', 'dark')
        const inner = ends(bars[0], s, row ? -0.077 : 0.071)
        const outer = ends(bars[1], s, row ? -0.077 : 0.081)
        const corner = [ax * s, outer[1], outer[2]]
        if (row) {
          // A dogleg offsets the rails from the hand. It turns with the axle.
          const dz = z - az,
            dy = y - ay,
            off = low ? -1 : 1
          const elbow = [
            ax * s,
            ay + 0.7 * dy - off * 0.27 * dz,
            az + 0.7 * dz + off * 0.27 * dy,
          ]
          k.bent([pivot, elbow, corner, outer], 0.024)
          if (iso) k.pegs(elbow, s, 2, 0.161)
        } else k.bent([pivot, corner, outer], 0.024)
        if (high) {
          const scale = iso ? 0.48 : 0.45
          k.pegs(
            [
              ax * s,
              ay + (corner[1] - ay) * scale,
              az + (corner[2] - az) * scale,
            ],
            s,
            2,
            0.161,
          )
        }
        if (row) k.rod(outer, inner, 0.016, 'steel')
        else if (high)
          k.bent(
            [
              inner,
              ends(bars[2], s, -0.06),
              ends(bars[2], s, 0.06),
              ends(bars[1], s, -0.07),
            ],
            0.014,
            'steel',
          )
        else k.rod(inner, ends(bars[1], s, -0.076), 0.014, 'steel')
        for (const rail of bars)
          k.rod(ends(rail, s, -0.077), ends(rail, s, 0.077), 0.017, 'grip')
      }
    }
    for (const [which, g] of choices.entries()) {
      const frames = source.frames.map((p, i) => {
        const [x, y, z, u, v, w] = rails(...stations[i])[which]
        const open = which % 2 === 1
        const dir = high ? [0, 1, 0] : [0, 0, 1]
        const elbow = high
          ? [1, -0.7, -0.06]
          : row
            ? [open ? 1.35 : 0.31, open ? -0.46 : -1, -1]
            : [1, -0.56, -0.92]
        const a = {
          to: [x, y - 0.055 * dir[1], z - 0.055 * dir[2]],
          hand: dir,
          grip: [u, v, w],
          el: elbow,
          under: false,
        }
        return { ...p, a, an: a, af: a }
      })
      const key = id + '--' + g
      moves[key] = {
        ...source,
        frames,
        props,
        view: high ? [36, 10] : source.view,
      }
      if (row) moves[key + '--straps'] = moves[key]
    }
  }
}

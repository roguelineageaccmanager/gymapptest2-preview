// Position guide geometry, metres. X spans the station, Y points up, Z forward.
// Run node tools/position-art.mjs --rig PATH (see docs/exercise-art/positions.md).
const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  DOWN = [0, -1, 0];
const sides = [-1, 1];
const rad = Math.PI / 180;
const offset = (a, v, d) => a.map((n, i) => n + d * v[i]);
const flip = ([x, y, z], s) => [s * x, y, z];
const unit = (v) => v.map((n) => n / Math.hypot(...v));
const mid = (a, b, f = 0.5) => a.map((v, i) => v + (b[i] - v) * f);
const across = (k, w, y, z, t = 0.055) => k.beam([-w, y, z], [w, y, z], t);
const feet = { to: [0.155, 0.082, 0.424], toe: Z };
const sit = { hip: [0, 0.6, 0], l: feet, fixed: true };

// The centre of the finger curl in the original rig is 60 mm past the wrist.
// Each grip is a real rail with two endpoints. The button reuses it verbatim.
function rail(center, axis, hand, pole, under = false, half = 0.095) {
  const grip = unit(axis),
    dot = hand.reduce((d, n, i) => d + n * grip[i], 0);
  const palm = unit(offset(hand, grip, -dot));
  const arm = { to: offset(center, palm, -0.06), hand: palm, grip, el: pole, under, thick: 0.016 };
  const at = (d) => offset(center, grip, d);
  return { center, axis: grip, arm, inner: at(-half), outer: at(half), half };
}
function pair(k, h) {
  for (const s of sides) k.grip(flip(h.inner, s), flip(h.outer, s), 0.016);
}
function seat(k, hip = 0.6, back = 0, depth = 0.46) {
  const y = hip - 0.129;
  k.seat([0, y, 0.098], { backH: 0, d: depth });
  if (back !== null) {
    const mount = [0, y, -0.15],
      top = offset(mount, [0, Math.cos(back * rad), -Math.sin(back * rad)], 0.73);
    k.beam(mount, [0, y, 0.12]).beam(mount, top, 0.06);
    k.pad(mid(mount, top), [0.33, 0.75, 0.084], [-back, 0, 0]);
  }
}
function seatGrip(k, y, z = 0.112) {
  const h = rail([0.258, y, z], Z, DOWN, [0.4, -0.1, -1]);
  for (const s of sides) k.bent([[0, y - 0.123, 0.02], [s * 0.258, y - 0.123, 0.02], flip(h.inner, s)], 0.022);
  pair(k, h);
  return { ...h.arm, el: [0.35, 0, -1] };
}
function chest(k) {
  k.beam([0, 0.04, 0.29], [0, 0.91, 0.29], 0.053).beam([0, 0.91, 0.29], [0, 0.91, 0.18], 0.05);
  k.pad([0, 0.918, 0.155], [0.211, 0.34, 0.077]);
}
function tower(k, z, h, x = 0) {
  k.stack([x, 0, z], { h, face: 'x' });
  k.beam([0, 0.04, z], [x || 0.185, 0.04, z]);
}
// Choose the second hand centre on a circle about the same axle. A horn fixed
// to the lever and its counterweight follow the moving arm, never the frame.
function arc([ay, az], [y, z], end, byY = false) {
  const r2 = (ay - y) ** 2 + (az - z) ** 2;
  const root = Math.sqrt(r2 - (end - (byY ? ay : az)) ** 2);
  if (!Number.isFinite(root)) throw Error('Lever outside arc');
  return byY ? [end, az + Math.sign(z - az) * root] : [ay + Math.sign(y - ay) * root, end];
}
function handles(
  k,
  h,
  axle,
  { plates = false, reverse = false, post = true, horn = 0.54, dogleg = false, low = false } = {},
) {
  const [x, y, z] = axle;
  if (low) {
    // Keep the central mast beyond the far grip in the oblique view.
    k.beam([0, 0.04, z + 0.202], [0, y, z + 0.202]).beam([0, y, z + 0.202], [0, y, z]);
  } else if (post) k.beam([0, 0.04, z], [0, y, z]);
  across(k, x, y, z);
  for (const s of sides) {
    const pivot = flip(axle, s),
      end = flip(dogleg && h.axis[1] === 1 ? h.inner : h.outer, s);
    const knuckle = [s * x, dogleg ? h.center[1] - 0.118 : low || !post ? h.center[1] + 0.131 : end[1], end[2]];
    k.roller(pivot, 0.1, 0.048, 'x', 'steel');
    // Offset low-pivot levers to leave the athlete's fingers in view.
    const delta = offset(knuckle, pivot, -1);
    const bend = offset(
      mid(pivot, knuckle, post ? 0.7 : 0.476),
      [0, -delta[2], delta[1]],
      low ? -0.265 : post ? 0.216 : z < 0 ? -0.63 : -0.45,
    );
    if (dogleg || low || !post) k.beam(pivot, bend, 0.052).beam(bend, knuckle, 0.052);
    else k.beam(pivot, knuckle, 0.052);
    if (Math.hypot(end[0] - knuckle[0], end[1] - knuckle[1], end[2] - knuckle[2]) > 0.002)
      k.rod(knuckle, end, 0.021, 'steel');
    if (plates) {
      const hub = low
        ? mid(pivot, bend, 0.414)
        : !post
          ? mid(pivot, bend, 0.81)
          : dogleg
            ? mid(pivot, bend, 0.654)
            : mid(pivot, knuckle, reverse ? -horn : horn);
      if (reverse) k.beam(pivot, hub, 0.052);
      k.pegs(hub, s, 2, 0.157);
    }
  }
  pair(k, h);
}
function tbar(k, name, g, end) {
  const free = name === 't bar row',
    shrug = name.includes('shrug'),
    wide = g === 'wide';
  const pivot = [0, 0.1, -0.925],
    hip = [0, free ? 0.817 : 1.04, -0.125],
    lean = free ? 58 : 62;
  const y = hip[1] + 0.485 * Math.cos(lean * rad),
    z = hip[2] + 0.485 * Math.sin(lean * rad);
  const first = [y - (wide ? 0.567 : 0.6) - (shrug ? 0.036 : 0), z + 0.036];
  const [hy, hz] = end ? arc(pivot.slice(1), first, first[0] + (shrug ? 0.07 : 0.295), true) : first;
  const axis = wide ? X : Z,
    h = rail([wide ? 0.38 : 0.145, hy, hz], axis, DOWN, [wide ? 0.82 : 0.27, 0.3, -1]);
  k.base(0.79, 1.44, -0.205);
  k.beam([0, 0.04, pivot[2]], pivot).roller(pivot, 0.18, 0.048);
  const cross = [0, hy - 0.126, hz],
    tip = offset(cross, unit(offset(cross, pivot, -1)), 0.407);
  k.rod(pivot, tip, 0.027, 'steel');
  across(k, 0.29, cross[1], hz, 0.044);
  for (const s of sides) {
    k.bent(
      [
        [s * 0.145, hy - 0.126, hz],
        [s * 0.145, hy - 0.126, hz - 0.095],
        [s * 0.145, hy, hz - 0.095],
      ],
      0.017,
    );
    k.rod([s * 0.29, hy - 0.126, hz], [s * 0.29, hy, hz], 0.019);
  }
  for (const other of [true, false]) pair(k, rail([other ? 0.38 : 0.145, hy, hz], other ? X : Z, DOWN, Z));
  k.place(cross, X, unit([0, tip[2] - cross[2], cross[1] - tip[1]]), (q) => {
    for (const d of [0.227, 0.285]) q.plate([0, 0, d], 0.2, 0.048, 'z');
  });
  const footY = free ? 0.084 : 0.335;
  if (!free) {
    const pad = [
      0,
      hip[1] + 0.3 * Math.cos(lean * rad) - 0.139 * Math.sin(lean * rad),
      hip[2] + 0.3 * Math.sin(lean * rad) + 0.139 * Math.cos(lean * rad),
    ];
    // The two side uprights leave a channel for the centre lever.
    for (const s of sides) {
      const base = [s * 0.071, 0.05, -0.362];
      k.beam([0, 0.05, -0.362], base, 0.05).beam(base, [s * 0.071, pad[1] - 0.12, pad[2] - 0.16], 0.05);
      k.beam([s * 0.071, pad[1] - 0.12, pad[2] - 0.16], flip([0.071, ...pad.slice(1)], s), 0.04);
      k.box([s * 0.225, footY - 0.11, -0.503], [0.215, 0.055, 0.34], 'dark');
      k.beam([0, 0.044, -0.5], [s * 0.225, footY - 0.15, -0.5]);
    }
    k.pad(pad, [0.255, 0.466, 0.069], [lean, 0, 0]);
  }
  return {
    pose: {
      hip,
      fixed: true,
      lean,
      head: 16,
      protract: shrug ? (end ? -0.04 : 0.04) : 0,
      l: { to: [0.213, footY, free ? -0.115 : -0.535], toe: Z },
    },
    h,
    view: [66, 14],
  };
}

function assisted(k, name, g, end) {
  const dip = name.includes('dip'),
    triceps = name.includes('triceps');
  const lean = triceps ? 3 : dip ? (end ? 19 : 7) : 0;
  const x = dip ? (g === 'wide' ? 0.356 : 0.258) : g === 'neutral' ? 0.217 : g === 'underhand' ? 0.223 : 0.316;
  const horizontal = dip || g === 'neutral';
  const hip = [0, dip ? (end ? 0.864 : 1.175) : end ? 1.281 : 0.906, dip && end ? -0.068 : 0];
  const h = rail(
    [x, dip ? 1.09 : 1.972, dip ? 0.035 : 0.105],
    horizontal ? Z : X,
    dip ? DOWN : Y,
    dip ? [triceps ? 0.16 : 0.52, 0, -1] : [0.6, -1, 0.48],
    g === 'underhand',
    horizontal ? 0.116 : 0.105,
  );
  k.base(1.09, 1.44, 0.024);
  tower(k, 0.747, 2.185);
  across(k, 0.477, 2.185, 0.747);
  for (const s of sides) {
    const post = s * 0.477;
    k.beam([post, 0.034, 0.744], [post, 2.185, 0.744]).beam([post, 2.185, 0.744], [post, 2.185, 0.06]);
    k.beam([post, 2.185, 0.06], [post, 1.972, 0.06]);
    k.beam([post, 0.035, -0.696], [post, 0.035, 0.744]);
    k.box([post, 0.318, 0.04], [0.189, 0.06, 0.37], 'dark').beam([post, 0.035, 0.07], [post, 0.31, 0.07]);
    if (dip) k.bent([[post, 1.09, 0.744], [post, 1.09, 0.151], flip(h.outer, s)], 0.028);
    else if (horizontal) k.bent([[post, 1.972, 0.06], [post, 1.972, 0.221], flip(h.outer, s)], 0.024);
    else k.rod([post, 1.972, 0.06], flip(h.outer, s), 0.023);
  }
  if (!dip && !horizontal) k.rod(flip(h.inner, -1), h.inner, 0.016, 'steel');
  pair(k, h);
  const padY = hip[1] - 0.54,
    padZ = hip[2] + 0.006;
  k.pad([0, padY, padZ], [0.428, 0.084, 0.331]);
  k.beam([0, 0.12, 0.485], [0, 2.185, 0.485], 0.055).beam([0, 2.185, 0.485], [0, 2.185, 0.744]);
  k.box([0, padY - 0.074, 0.485], [0.106, 0.151, 0.114], 'dark');
  k.beam([0, padY - 0.074, 0.485], [0, padY - 0.074, padZ]);
  k.pulley([0, 2.088, 0.611], 0.111);
  k.cable([
    [0, padY - 0.04, 0.5],
    [0, 2.088, 0.5],
    [0, 2.19, 0.565],
    [0, 2.19, 0.657],
    [0, 2.088, 0.722],
    [0, 0.76, 0.722],
  ]);
  return {
    pose: { hip, lean, fixed: true, l: { u: [0.055, -1, 0.055], f: [0.04, -0.1, -1], toe: [0, -1, -0.12] } },
    h,
    view: dip ? [74, 13] : [137, 9],
  };
}

function leverStation(k, name, g, end) {
  const high = name.includes('high row'),
    low = name.includes('low row'),
    rear = name.includes('rear delt');
  const row = name.includes('row'),
    shrug = name.includes('shrug'),
    dip = name.includes('dip');
  const pull = /pulldown|traction/.test(name),
    overhead = /shoulder|viking/.test(name);
  const incline = name.includes('incline'),
    decline = name.includes('decline'),
    standing = name === 'viking press';
  const loaded = /plate loaded|iso lateral|viking/.test(name);
  const neutral = /neutral/i.test(g) || g === 'close' || (low && g === 'wide') || dip;
  const wide = g.startsWith('wide'),
    close = g.startsWith('close'),
    under = /underhand/i.test(g);
  const lean = incline ? -24 : decline ? 4 : overhead && !standing ? -7 : pull ? -5 : 0;
  const lift = standing ? 0.319 : 0;
  // Pivot (y,z), extended reach (y,z) and the other end of the travel.
  const [ay, az, y0, z0, last, vertical] = low
    ? [1.73, 0.63, 0.837, 0.5, 0.188]
    : high
      ? [0.69, 0.978, 1.403, 0.452, 0.185]
      : row
        ? [0.26, 0.581, rear ? 1.102 : 1.027, wide ? 0.546 : 0.573, shrug ? 0.46 : 0.18]
        : dip
          ? [0.9, -0.464, 0.52, 0.113, 0.877, true]
          : pull
            ? [1.42, 0.72, 1.627, 0.131, 1.18, true]
            : overhead
              ? [
                  1.302 + lift,
                  standing ? 1.53 : -0.546,
                  1.636 + lift,
                  0.012,
                  (standing ? 1.248 : 1.181) + lift,
                  true,
                ]
              : incline
                ? [1.891, -0.495, 1.281, 0.321, -0.061]
                : decline
                  ? [1.75, 0.531, 0.927, 0.51, 0.135]
                  : [1.87, 0.226, 1.057, 0.547, 0.138];
  const extended = (row || pull) !== end;
  const [y, z] = extended ? [y0, z0] : arc([ay, az], [y0, z0], last, vertical);
  const x = dip ? (wide ? 0.355 : 0.249) : wide ? 0.399 : close ? 0.213 : under ? 0.218 : neutral ? 0.254 : 0.324;
  const axis = neutral
    ? overhead || pull || dip
      ? Z
      : Y
    : g === 'angled'
      ? overhead || pull
        ? [0.83, 0, -0.56]
        : [0.86, 0.51, 0]
      : g === 'semiUnderhand'
        ? [0.86, -0.51, 0]
        : X;
  const palm = dip
    ? DOWN
    : pull || overhead
      ? Y
      : row
        ? [0, high ? 0.46 : low ? -0.34 : 0.0, 1]
        : [0, incline ? 0.446 : decline ? -0.26 : 0, 1];
  const pole = dip
    ? [0.35, 0, -1]
    : pull
      ? [0.68, -1, -0.38]
      : overhead
        ? [1, -0.6, -0.27]
        : row
          ? [wide || rear ? 1.35 : 0.31, wide || rear ? -0.22 : -1, -1]
          : [1, -0.63, -0.82];
  const h = rail([x, y, z], axis, palm, pole, under);
  const overhang = !row && !dip && !overhead && !pull;
  const support = overhang ? -0.46 : az;
  const front = support > 0;
  const clearance = low ? (loaded ? 0.202 : 0.55) : loaded ? 0 : rear || shrug ? 0.63 : 0.28;
  const z1 = front ? az + clearance : 0.75,
    z2 = front ? -0.458 : support - (loaded ? 0 : 0.28);
  k.base(standing ? 1.12 : 0.9, z1 - z2, (z1 + z2) / 2);
  if (overhang) k.beam([0, 0.04, support], [0, ay, support]).beam([0, ay, support], [0, ay, az]);
  if (!standing) seat(k, 0.6, row || pull ? null : -lean);
  if (row) chest(k);
  if (pull) {
    k.beam([0, 0.045, 0.3], [0, 0.765, 0.3], 0.049).roller([0, 0.755, 0.3], 0.491, 0.069);
  }
  if (!loaded) {
    const stackZ = front ? z1 : z2;
    tower(k, stackZ, ay < 1 ? 1.484 : ay);
    k.beam([0, ay, low ? support + 0.202 : support], [0, ay, stackZ], 0.057);
  }
  if (standing) for (const s of sides) k.beam([s * 0.47, 0.035, z2], [s * 0.47, 0.035, z1]);
  handles(k, h, [wide ? 0.533 : 0.47, ay, az], {
    post: !overhang,
    low,
    dogleg: row && !low,
    plates: loaded,
    reverse: dip || pull,
    horn: dip ? 0.56 : pull ? 0.39 : 0.57,
  });
  return {
    pose: standing
      ? { hip: [0, 0.942, 0], fixed: true, l: { to: [0.169, 0.082, 0.0], toe: Z } }
      : { ...sit, lean, protract: shrug ? (end ? -0.05 : 0.05) : 0 },
    h,
    view: standing
      ? [117, 14]
      : pull
        ? [142, 12]
        : row
          ? low
            ? [71, 15]
            : rear || shrug ? [69, 14] : [63, 13]
          : overhang
            ? [incline ? 74 : 69, 12]
            : [50, 12],
  };
}

function fly(k, g, end) {
  const x = end ? 0.746 : 0.225,
    z = end ? 0.056 : 0.572;
  const h = rail([x, 1.071, z], g === 'neutral' ? Y : end ? Z : X, end ? X : Z, [0.41, -1, -0.31]);
  k.base(1.02, 1.405, 0.245);
  seat(k, 0.6, null);
  chest(k);
  tower(k, 0.948, 1.64);
  k.beam([0, 1.64, 0.948], [0, 1.64, 0]);
  across(k, 0.18, 1.64, 0);
  for (const s of sides) {
    const a = flip([0.18, 1.64, 0], s),
      b = flip(h.outer, s);
    k.roller(a, 0.12, 0.064, 'y', 'steel').beam(a, [b[0], 1.64, b[2]], 0.048).rod([b[0], 1.64, b[2]], b, 0.022);
  }
  pair(k, h);
  return { pose: sit, h, view: [127, 23] };
}

function cable(k, name, g, end) {
  const lat = name === 'lat pulldown';
  const x = g === 'wide' ? 0.45 : g === 'underhand' ? 0.206 : 0.303;
  const [y, z] = lat
    ? end
      ? [1.159, 0.216]
      : [g === 'wide' ? 1.6 : 1.628, 0.112]
    : end
      ? [0.747, 0.173]
      : [0.815, 0.536];
  const h = rail(
    [x, y, z],
    g === 'wide' ? [1, -0.31, 0] : X,
    lat ? Y : Z,
    lat ? [0.66, -1, -0.35] : [0.28, -1, -1],
    g === 'underhand',
  );
  const towerZ = lat ? 0.81 : 1.52;
  k.base(0.84, towerZ + 0.405, (towerZ - 0.405) / 2);
  tower(k, towerZ, 1.981);
  const center = [0, y, z],
    lip = offset(center, lat ? Y : Z, 0.047);
  k.rod(flip(h.inner, -1), h.inner, 0.015, 'steel');
  k.ring(offset(center, lat ? Y : Z, 0.023), 0.024, 0.007, 'steel', lat ? [0, 0, 0] : [90, 0, 0]);
  pair(k, h);
  k.pulley([0, 1.891, towerZ - 0.065], 0.065);
  if (lat) {
    seat(k, 0.6, null);
    k.beam([0, 0.04, 0.3], [0, 0.76, 0.3], 0.049).roller([0, 0.754, 0.3], 0.487, 0.067);
    k.beam([0, 1.98, 0.81], [0, 1.98, 0.129]).pulley([0, 1.891, 0.181], 0.065);
    k.cable([lip, [0, 1.891, 0.116], [0, 1.956, 0.181], [0, 1.956, 0.745], [0, 1.891, 0.81], [0, 0.752, 0.81]]);
  } else {
    seat(k, 0.4, null, 0.62);
    k.beam([0, 0.04, 1.39], [0, 1.98, 1.39], 0.055).pulley([0, 0.672, 1.325], 0.065);
    k.cable([
      lip,
      [0, 0.607, 1.325],
      [0, 0.672, 1.39],
      [0, 1.891, 1.39],
      [0, 1.956, 1.455],
      [0, 1.891, 1.52],
      [0, 0.752, 1.52],
    ]);
    for (const s of sides) {
      k.box([s * 0.182, 0.242, 0.934], [0.219, 0.352, 0.04], 'dark', [-16, 0, 0]);
      k.beam([0, 0.038, 0.99], [s * 0.182, 0.125, 0.99], 0.052);
    }
  }
  return {
    pose: lat
      ? { ...sit, lean: -6 }
      : { hip: [0, 0.4, 0], l: { to: [0.17, 0.179, 0.812], el: [0.12, 1, 0], toe: [0, 1, -0.286] }, fixed: true },
    h,
    view: lat ? [153, 11] : [74, 14],
  };
}

function extension(k, name, end) {
  const single = name.startsWith('single'),
    loaded = name.includes('plate loaded');
  const y = 0.673;
  const a = seatGrip(k, y - 0.025);
  const shin = (raised) => ({ u: [0, 0, 1], f: raised ? [0, -0.058, 1] : DOWN, toe: raised ? [0, 1, 0.058] : Z });
  const pose = { hip: [0, y, 0], fixed: true, lean: -8, a, ln: shin(end), lf: shin(end && !single) };
  k.base(0.88, 1.236, 0.008);
  seat(k, y, 8, 0.525);
  const pivot = [0.295, y - 0.02 * Math.cos(8 * rad), 0.43 + 0.02 * Math.sin(8 * rad)];
  k.beam([0, y - 0.167, 0.225], [0.295, y - 0.167, 0.225]).beam([0.295, y - 0.167, 0.225], pivot, 0.053);
  k.roller(pivot, 0.096, 0.06, 'x', 'steel');
  if (!loaded) {
    tower(k, -0.61, 1.37, -0.323);
    k.pulley([0.295, 0.14, -0.522], 0.062);
    k.beam([0.295, 0.035, -0.522], [0.295, 0.14, -0.522]);
    k.beam([0.295, 0.035, -0.522], [0, 0.035, -0.61]);
    k.cable([pivot, [0.295, 0.14, -0.584], [-0.323, 0.14, -0.61], [-0.323, 0.7, -0.61]]);
  }
  function roller(j) {
    const along = j.anklen.clone().sub(j.kneen).normalize();
    const pad = j.kneen.clone().addScaledVector(along, 0.331);
    pad.y += along.z * 0.094;
    pad.z -= along.y * 0.094;
    const axle = [pivot[0], pad.y, pad.z];
    k.beam(pivot, axle, 0.045);
    k.rod(axle, [single ? 0.023 : -0.23, pad.y, pad.z], 0.021, 'steel');
    k.roller([single ? 0.095 : 0, pad.y, pad.z], single ? 0.168 : 0.45, 0.061, 'x', 'grip');
    if (loaded) k.pegs(mid(pivot, axle, 0.45), 1, 2, 0.128);
  }
  return { pose, view: [68, 12], after: roller };
}

function legPress(k, name, g, end) {
  const flat = name === 'leg press' || name === 'linear leg press',
    loaded = name !== 'leg press';
  const gap = g === 'feetWide' ? 0.239 : g === 'feetNarrow' ? 0.066 : 0.15;
  const height = g === 'feetHigh' ? 0.11 : g === 'feetLow' ? -0.11 : 0;
  const angle = (flat ? 7 : 45) * rad,
    normal = [0, Math.sin(angle), Math.cos(angle)],
    up = [0, normal[2], -normal[1]];
  const hip = [0, 0.462, 0],
    d = end ? 0.803 : 0.502;
  const centre = offset(hip, normal, d + 0.082);
  const target = offset(offset(hip, normal, d), up, height - 0.061);
  target[0] = gap;
  const pose = {
    hip,
    lean: flat ? -29 : -43,
    head: 13,
    fixed: true,
    sole: normal,
    a: seatGrip(k, 0.449, 0.047),
    l: { to: target, el: [gap > 0.2 ? 0.42 : 0.06, ...up.slice(1)], toe: up },
  };
  k.base(0.994, 2.104, 0.233);
  seat(k, hip[1], -pose.lean);
  const board = (q) =>
    q.place(centre, X, up, (t) => {
      t.box([0, 0, 0.027], [0.703, 0.568, 0.054], 'grip');
      for (let i = -5; i <= 5; i++) t.box([0, i * 0.05, -0.001], [0.653, 0.006, 0.003], 'pad');
    });
  board(k);
  const rail = (t) => offset(offset(hip, normal, t), up, -0.35);
  for (const s of sides) {
    const point = (t) => offset(rail(t), X, s * 0.366);
    const rear = point(0.225),
      front = point(1.14),
      truck = point(d + 0.123);
    k.beam(rear, front, 0.054).beam(front, [front[0], 0.035, front[2]]).beam(rear, [rear[0], 0.035, rear[2]]);
    for (const p of [front, rear]) k.beam([0, 0.035, p[2]], [s * 0.366, 0.035, p[2]], 0.052);
    const hub = offset(centre, X, s * 0.329);
    k.beam(truck, offset(hub, normal, 0.041), 0.068);
    k.place(truck, X, up, (t) => t.box([0, 0, 0], [0.083, 0.085, 0.179], 'dark'));
    if (loaded) k.pegs(mid(truck, hub, 0.53), s, 2, 0.151);
  }
  if (!loaded) {
    tower(k, 1.401, 1.29);
    k.beam([0, 0.04, 1.275], [0, 0.04, 1.401]);
    k.pulley([0, 0.212, 1.254], 0.065);
    across(k, 0.366, ...rail(d + 0.123).slice(1));
    k.cable([rail(d + 0.123), [0, 0.147, 1.254], [0, 0.212, 1.319], [0, 0.69, 1.401]]);
  }
  return { pose, view: flat ? [119, 19] : [123, 9], board, centre, normal, up, gap, height };
}

export function station(k, name, g, end) {
  if (name.endsWith('leg extension')) return extension(k, name, end);
  if (name.endsWith('leg press')) return legPress(k, name, g, end);
  if (name.includes('t bar')) return tbar(k, name, g, end);
  if (name.includes('assisted')) return assisted(k, name, g, end);
  if (name === 'lat pulldown' || name === 'seated cable row') return cable(k, name, g, end);
  if (name === 'reverse pec deck') return fly(k, g, end);
  return leverStation(k, name, g, end);
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('position-art.mjs')) {
  const { renderPositions } = await import('./render-positions.mjs');
  await renderPositions();
}

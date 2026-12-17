// Browser-side catalogue renderer. Never imported by the application.
import * as THREE from 'three';
import { Kit, V } from './kit.mjs';
import { solve } from './figure.mjs';
import { Flesh } from './flesh.mjs';
import { man, hand, foot } from './man.mjs';
import { inkDrawing } from './lines.mjs';
import { station } from './position-art.mjs';

const size = 512;
const renderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
renderer.setSize(size, size);
const tones = {
  other: 0xd5d8db,
  skin: 0xffffff,
  white: 0xffffff,
  plate: 0x505458,
  plateRim: 0xb4b8bc,
  grip: 0x50545a,
  pad: 0x9a9fa4,
  stack: 0x6a6f74,
  dark: 0x4b4f54,
  stackLine: 0xffffff,
  frame: 0xe2e4e6,
  steel: 0xcdd0d3,
  black: 0x2b2d2f,
  cable: 0x2b2d2f,
  pin: 0xffffff,
};

function pose(name, g, end) {
  const k = new Kit(),
    spec = station(k, name, g, end);
  const p = { ...spec.pose, a: spec.h?.arm ?? spec.pose.a };
  const j = solve(p);
  for (const n of ['n', 'f']) {
    const s = n === 'n' ? 1 : -1;
    const expect = (target, value, label) => {
      const [x, y, z] = target;
      if (!(value.distanceTo(V(x * s, y, z)) < 0.0001))
        throw Error(name + ' / ' + g + ' / ' + label + ' misses contact');
    };
    expect(p.a.to, j['wrist' + n], 'wrist');
    if (spec.h) expect(spec.h.center, j['wrist' + n].clone().addScaledVector(j['palm' + n], 0.06), 'grip');
    const leg = p['l' + n] || p.l;
    if (leg.to) expect(leg.to, j['ankle' + n], 'ankle');
  }
  spec.after?.(j);
  man(k, j, 'dark');
  return { k, j, ...spec };
}

function detail({ h, j, board, normal }, name) {
  const k = new Kit();
  if (board) board(k);
  const bar =
    name === 'lat pulldown' || name === 'seated cable row' || (name.includes('assisted pull') && h.axis[0] === 1);
  // Crop out the empty middle of the bar in the two-hand button. Keep
  // centre spacing monotonic, with identical mesh scale on both sides.
  const inset = board ? 0 : h.center[0] - (0.064 + 0.34 * h.center[0]);
  if (bar)
    k.rod([inset - h.inner[0], ...h.inner.slice(1)], [h.inner[0] - inset, ...h.inner.slice(1)], 0.015, 'steel');
  for (const n of ['n', 'f']) {
    const f = new Flesh(0.003, 0.003),
      s = n === 'n' ? 1 : -1;
    const part = new Kit();
    if (board) {
      foot(part, j, n, f);
    } else {
      const flip = ([x, y, z]) => [x * s, y, z];
      part.grip(flip(h.inner), flip(h.outer), 0.016);
      hand(part, j, n, j['fore' + n], f);
      const wrist = j['wrist' + n],
        back = j['palm' + n];
      const cuff = part.add(
        new THREE.CylinderGeometry(0.024, 0.037, 0.127, 32),
        'skin',
        wrist.clone().addScaledVector(back, -0.062),
      );
      cuff.quaternion.setFromUnitVectors(V(0, 1, 0), back);
    }
    f.grow(part, 'skin');
    part.g.position.x = -inset * s;
    k.g.add(part.g);
  }
  // Face the plantar surface squarely. View the hand across the grip axis so
  // both the four curled fingers and the opposed thumb stay distinguishable.
  const view = board
    ? [180, (-Math.asin(normal[1]) * 180) / Math.PI]
    : Math.abs(h.arm.hand[1]) > 0.8
      ? [0, h.arm.hand[1] > 0 ? 46 : -46]
      : [0, h.axis[1] === 1 ? -31 : -49];
  return { k, view, hands: !board };
}

// One perspective camera enclosing both sets of vertices. Fit in projected
// space so a wide plate or elevated hand cannot escape at either endpoint.
function camera(models) {
  const [yaw, pitch] = models[0].view.map((x) => (x * Math.PI) / 180);
  const dir = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = V(Math.cos(yaw), 0, -Math.sin(yaw)),
    up = V(0, 0, 0).crossVectors(dir, right);
  const box = new THREE.Box3();
  const meshes = [];
  for (const { k } of models) {
    k.g.updateMatrixWorld(true);
    k.g.traverse((m) => {
      if (m.geometry) {
        meshes.push(m);
        box.expandByObject(m);
      }
    });
  }
  const target = box.getCenter(V(0, 0, 0)),
    cam = new THREE.PerspectiveCamera(18, 1, 0.01, 100);
  const tan = Math.tan(Math.PI / 20),
    p = V(0, 0, 0);
  let d = box.getSize(p).length() / (2 * tan);
  for (let i = 0; i < 4; i++) {
    cam.position.copy(target).addScaledVector(dir, d);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    if (i === 3) break;
    const screen = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    box.makeEmpty();
    for (const mesh of meshes) {
      const transform = screen.clone().multiply(mesh.matrixWorld),
        pos = mesh.geometry.attributes.position;
      for (let v = 0; v < pos.count; v++) box.expandByPoint(p.fromBufferAttribute(pos, v).applyMatrix4(transform));
    }
    const c = box.getCenter(p);
    target.addScaledVector(right, c.x * d * tan).addScaledVector(up, c.y * d * tan);
    const extent = box.getSize(p);
    // Phone selectors display the centre 52 px of a 90 px square.
    if (models[0].hands) extent.y *= 1.81;
    d *= Math.max(extent.x, extent.y) / 1.826;
  }
  return cam;
}

function ink({ k }, cam, button = false) {
  const scene = new THREE.Scene();
  scene.add(k.g);
  const png = inkDrawing(renderer, scene, cam, k.g, size, {
    tones,
    skin: 0.95,
    line: ((button ? 4.7 : 3.9) * size) / 960,
  });
  k.g.traverse((mesh) => mesh.geometry?.dispose());
  renderer.renderLists.dispose();
  return png;
}
async function encode(src, width) {
  const canvas = document.createElement('canvas'),
    img = new Image();
  canvas.width = canvas.height = width;
  img.src = src;
  await img.decode();
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, width);
  const rgba = ctx.getImageData(0, 0, width, width).data;
  let solid = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    const x = (i >> 2) % width,
      y = Math.floor((i >> 2) / width);
    if (rgba[i] && (x < 2 || y < 2 || x >= width - 2 || y >= width - 2))
      throw Error('Clipped artwork at ' + x + ',' + y);
    if (rgba[i] === 255) solid++;
  }
  if (solid < width * width * 0.01) throw Error('Empty frame');
  return canvas.toDataURL('image/webp', 0.97).split(',')[1];
}
export async function draw(name, g, button) {
  const models = [pose(name, g, false), pose(name, g, true)],
    cam = camera(models);
  const close = button && detail(models[0], name);
  const [start, end] = models.map((m) => ink(m, cam));
  const outputs = [encode(start, 480), encode(end, 480), encode(start, 160)];
  if (button) outputs.push(encode(ink(close, camera([close]), true), 192));
  return Promise.all(outputs);
}

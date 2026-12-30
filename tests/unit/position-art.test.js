import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId } from '../../js/domain/exercises.js';
import { setupAttachments, setupPositions, artworkPositions } from '../../js/domain/attachments.js';
import { getGuideMedia } from '../../js/domain/guide-media.js';
import { station } from '../../tools/position-art.mjs';

// The rig and its WebGL renderer are offline dependencies. Record the rail
// endpoints directly so the normal test suite can still check the geometry.
function model(name, grip, end) {
  const handles = [];
  const kit = new Proxy(
    {},
    {
      get:
        (_, key) =>
        (...args) => {
          if (key === 'grip') handles.push(args.slice(0, 2));
          return kit;
        },
    },
  );
  return { ...station(kit, name, grip, end), handles };
}

function verifyWebp(url, size) {
  const file = readFileSync(new URL(url));
  if (url.includes('/positions/reviewed/')) {
    // The reviewed renderer exports lossless WebP, with alpha and dimensions
    // packed into the VP8L header rather than an extended VP8X chunk.
    expect(file.toString('ascii', 8, 16), url).toBe('WEBPVP8L');
    expect(file[20]).toBe(0x2f);
    const bits = file.readUInt32LE(21);
    expect(bits & (1 << 28), url).toBeTruthy();
    expect((bits & 0x3fff) + 1, url).toBe(size);
    expect(((bits >>> 14) & 0x3fff) + 1, url).toBe(size);
    return;
  }
  expect(file.toString('ascii', 8, 16), url).toBe('WEBPVP8X');
  expect(file[20] & 16, url).toBe(16); // Extended WebP alpha flag.
  expect(file.readUIntLE(24, 3) + 1, url).toBe(size);
  expect(file.readUIntLE(27, 3) + 1, url).toBe(size);
}

test('selectable and retired positions have a transparent button, thumbnail and two full frames', () => {
  const records = new Set();
  for (const entry of CATALOG) {
    const name = exerciseId(entry.name);
    for (const a of [undefined, ...setupAttachments(name, entry.unilateral).slice(1)]) {
      for (const grip of artworkPositions(name, a, entry.unilateral)) {
        const media = getGuideMedia('exercise', name, a, grip);
        records.add(media.closeup);
        verifyWebp(media.closeup, media.closeup.includes('/positions/reviewed/') ? 288 : 192);
        verifyWebp(media.thumbnail, 160);
        for (const url of media.images) verifyWebp(url, 480);
      }
    }
    if (name.endsWith('leg extension') || /^(wide|narrow) stance leg press$/.test(name)) {
      const media = getGuideMedia('exercise', name);
      verifyWebp(media.thumbnail, 160);
      for (const url of media.images) verifyWebp(url, 480);
    }
  }
  expect(records.size).toBeGreaterThanOrEqual(93);
});

test('both hands wrap a physical rail throughout each grip variation', () => {
  for (const entry of CATALOG) {
    const name = exerciseId(entry.name);
    for (const a of [undefined, ...setupAttachments(name).slice(1)]) {
      for (const grip of artworkPositions(name, a, entry.unilateral)) {
        if (grip.startsWith('feet')) continue;
        for (const end of [false, true]) {
          const { h, handles } = model(name, grip, end);
          const center = h.arm.to.map((x, i) => x + 0.06 * h.arm.hand[i]);
          const label = [name, grip, end].join(' ');
          expect(Math.hypot(...center.map((x, i) => x - h.center[i])), label).toBeLessThan(0.0001);
          expect(
            h.axis.reduce((sum, n, i) => sum + n * h.arm.hand[i], 0),
            label,
          ).toBeCloseTo(0);
          for (const s of [1, -1]) {
            const ends = [h.inner, h.outer].map(([x, y, z]) => [x * s, y, z]);
            expect(handles, label).toContainEqual(ends);
          }
        }
      }
    }
  }
});

test('the ankle stays at the same marked spot as the sled moves', () => {
  for (const name of ['leg press', 'linear leg press', 'plate loaded leg press']) {
    for (const grip of setupPositions(name)) {
      for (const end of [false, true]) {
        const { centre, gap, height, normal, pose, up } = model(name, grip, end);
        const ankle = pose.l.to.map((n, i) => n - centre[i]);
        expect(ankle[0]).toBe(gap);
        expect(ankle.reduce((s, n, i) => s + n * up[i], 0)).toBeCloseTo(height - 0.061);
        expect(ankle.reduce((s, n, i) => s + n * normal[i], 0)).toBeCloseTo(-0.082);
        expect(pose.sole).toEqual(normal);
      }
    }
  }
});

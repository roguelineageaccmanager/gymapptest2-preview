# Bench Press · Agent 2 study

One base exercise, `barbell bench press`, with both attachment and position empty. Open [the comparison](proofs/Bench-Press.png) and [the phone checks](proofs/Phone-widths.png), or [the complete proof](proofs/Full-proof.png). Asset paths, hashes, numeric checks, sources and limitations are in [the manifest](manifest.json). Awaiting visual approval. No batch or application changes.

## Geometry

The [official PG07 dimensions](https://www.technogym.com/en-INT/product/olympic-flat-bench_PG07.html) set the 1,645 × 1,254 × 1,358 mm frame envelope. The [manufacturer photograph](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw91f11dd1/product/PG07-NBV000/PG07_purestrength_olympicflatbench_related_01_4.jpg) informs the bent uprights, two catches and lower safety supports on each side, curved base, continuous pad, raised spotter platform and two separate adjustable footplates. Each side is modeled. Hook heights, footplate setting, pad, grip spacing and small hardware are inferred. No images, textures or manufacturer branding were incorporated.

The original lab had an earlier generic press study under library/press.mjs. This scene builds a PG07 frame and a straight Olympic bar with sleeves and locking collars. It uses 450 mm discs, a 29 mm shaft and a full 2,200 mm bar as modeling assumptions. Motion was checked against a [flat bench demonstration](https://www.strengthlog.com/bench-press/) on different equipment. The two poses and grip are generated from the same articulated figure, with the back and head resting on the pad and both soles on their platforms. Both plates clear the head in projection. The grip close-up isolates the upper arm assembly, hand and shaft from the start pose. The two full frames share one fitted orthographic camera.

## Regenerate in the private lab

Use Node 24 and the frozen lab at 8af0de4587c4c40d8bf7eacecdf596fac1f793db in a separate private copy. Place this folder at artwork-lab/agent-2. Install the lab lockfile with `npm ci`. Set PREVIEW_ART_TREE to the local path of the clean Preview checkout at 3f979edb7c27f686df04e986e62803755a24ee84. Run from artwork-lab with Chrome available.

```powershell
node agent-2/build.mjs
node agent-2/phones.cjs
node agent-2/proof.mjs
node agent-2/verify.mjs
```

The checks cover the support heights, finger and bar contact, both rigid loads, 101 arm positions, projected head clearance and image alpha. Contact values are mesh measurements, subject to submillimetre compression at the pad. The enlarged grip deliberately crops the long shaft and forearm. The 40 px comparison uses the candidate thumbnail. Plan itself displayed the icon at 42 CSS px. Screenshots use only a local demo with the three uniquely consumed image requests fulfilled in browser memory. The app code, worker, saved IDs and published assets stay unchanged.


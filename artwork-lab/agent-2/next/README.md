# Gym Tracker Preview · Free weights

Open [Free-weights.html](approval/Free-weights.html) offline. Use Next or the exercise selector to review one base exercise at a time. Tap a pose to enlarge it. Each study includes the two full poses, one grip view from the same model, a 40 px thumbnail at native size, the previous artwork and two local phone captures.

## Review queue

1. [Barbell Back Squat](approval/squat.png) uses a bar across the upper back. The near plate obscures part of the near hand and knee at depth.
2. [Romanian Deadlift](approval/rdl.png) follows the earlier standing-first art order. The old written steps also describe an initial pickup from the floor. The body masks the far grip and the plate partly covers the near toe. The original guide text stays unchanged.
3. [Dumbbell Lateral Raise](approval/lateral.png) shows the far weight partly behind the body at the start. The elbow heights match in the model.
4. [Dumbbell Curl](approval/curl.png) uses an underhand grip throughout. A separately catalogued supinating variation has its own identity.
5. [Flat Dumbbell Bench Press](approval/dbbench.png) uses the [Technogym PG04 adjustable bench](https://www.technogym.com/en-US/product/adjustable-bench_PG04.html) with the backrest and seat flat. The far foot is hidden by the pad in this projection. The footprint follows the product reference. Pad height and hardware locations are estimates.
6. [Hammer Curl](approval/hammer.png) keeps a neutral grip. The end of a dumbbell hides the hand in a close view of the top position. The grip close-up uses the start position.

## Scope and checks

All six have empty attachment and position fields. No bindings, app files, approved studies or protected artworks were changed. The selector and guides are simulated only on an isolated local demo. The [manifest](manifest.json) records the source IDs and asset consumers, source URLs, modeled assumptions, render parameters, paths and SHA-256 digests. The [phone evidence](phones/checks.json) lists 12 Plan screenshots covering the six icons together and 12 guide screenshots. Guide checks rotate by exercise across 320, 375, 390 and 430 CSS px in Glass, Ultra White, Graphite and Midnight with Clear backgrounds and outlines toggled. This is Chrome emulation. No physical device or APK was used.

The frozen lab’s studyCamera looks from +65° yaw, +32° elevation and 0° roll for the full positions and thumbnails. Fit is computed across both endpoints. Dumbbell Curl and Hammer Curl also share bounds across the two grip variants. Other studies each have a single base setup. Detail views use +28° yaw, +61° elevation and 0° roll with a hand-centered crop. Grip framing intentionally clips the long bar and portions of the forearm. No angle exceptions have been made.

At 101 samples per movement the rig checks segment lengths, feet and finger contact. In this model, the squat hip finishes 36.7 mm below the knee. The lowered [Romanian deadlift](https://www.strengthlog.com/romanian-deadlift/) follows the leg with roughly 7–23 mm of modeled clearance. These are geometry measurements. The [squat reference](https://www.strengthlog.com/squat/) and other exercise references inform the posture. Bar and dumbbell proportions are illustration choices and do not specify a load.

**Integration remains on hold.** Barbell Back Squat shares files with Back Squat. Dumbbell Curl shares files with Dumbbell Bicep Curl. Give the two studies dedicated paths before any future binding. The tagged image requests used for review leave the untagged originals intact. Start, finish and thumbnail WebPs are candidates only. Contact images are review material.

## Reproduce privately

Use Node 24, Chrome, a separate private copy of artwork-lab at 8af0de4587c4c40d8bf7eacecdf596fac1f793db and its lockfile. Place this package under artwork-lab/agent-2/next. Set PREVIEW_ART_TREE to a clean Preview checkout at 3f979edb7c27f686df04e986e62803755a24ee84 that also contains the assignment commit 4f6288fedb779ab2cb9f4776ec422cba1616e0d2. Run from artwork-lab. Render and capture commands replace the local review files in next.

```powershell
npm ci
node agent-2/next/render.mjs
node agent-2/next/geometry.mjs
node agent-2/next/dev-arms/contacts.mjs
node agent-2/next/dev-dbbench/check.mjs
node agent-2/next/phones.cjs
node agent-2/next/review.mjs
node agent-2/next/verify.mjs
```


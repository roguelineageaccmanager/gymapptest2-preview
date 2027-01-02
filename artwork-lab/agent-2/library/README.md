# Gym Tracker Preview · Agent 2

Open [index.html](index.html) after extracting the archive. The review works offline. Browse one exercise and one base setup at a time with the arrows or the exercise selector. Type an exercise name while the selector is focused. Click a drawing to enlarge it. The half-circle switches backgrounds. The two thumbnail samples use the same transparent image at 40 CSS pixels.

## What is here

The assignment contains 333 base drawings for review and 467 protected rows. Bench Press and the six studies in the earlier checkpoint remain separate. Their 148 listed files still match their recorded digests. This package accounts for the next 326 exact exercise IDs with empty attachment and position fields.

- **Six new studies** have high resolution originals, paired full poses, one contact detail, the full-pose thumbnail, a 40 px PNG, previous artwork and phone captures. Each was checked across 101 motion samples. These are private studies.
- **197 pose drafts** reproject the corresponding frozen lab geometry with joint framing, contact crops and thumbnails. They passed nine sampled body checks each. They still need individual equipment, pose, contact and device review. No manufacturer equivalence is implied by a family name or reference link.
- **123 original pairs** have no replacement geometry here. Of these, 40 show a setup and a held position. The gallery preserves their actual labels. It does not invent a motion or a detail photograph.
- [Originals](originals.json) records all 966 distinct source files across 978 role lookups, including exact consumers and alpha bounds. Ten IDs share paths. The 26 edge flags are prompts to inspect possible clipping. Thirty-five guides lack written steps. The gallery groups 23 guide comparisons, including two surfaced during the new studies.
- [Manifest](manifest.json) records file paths, SHA-256 values, source revisions, IDs, assumptions, references, measurements and visibility flags. No files have been installed, bound, committed or deployed.

## Detailed studies

1. [Conventional Deadlift](proofs/conventional-deadlift.png) begins with two 450 mm discs on the floor. The nearest shaft-to-leg distance in 101 samples is 3.736 mm. The torso hides the far hand.
2. [Overhead Press](proofs/overhead-press.png) follows the standing pictures and aliases. The existing instructions instead start on a seated bench in a rack. Resolve that discrepancy before any future binding. There is no new exercise ID.
3. [Barbell Row](proofs/barbell-row.png) keeps torso and shoulders fixed, with bent knees and the hands 564 mm apart. The contact view uses the start to avoid the elbow covering the grip.
4. [Barbell Curl](proofs/barbell-curl.png) uses an underhand grip and fixed elbows. The near plate projects over part of the shoulder at the top.
5. [Incline Dumbbell Press](proofs/incline-dumbbell-press.png) uses the 30° bench position. The pictured order starts at lockout and lowers. The written guide introduces the press in the other direction. The bench obscures the far foot.
6. [Dumbbell Shoulder Press](proofs/dumbbell-shoulder-press.png) uses an 85° backrest and a flat seat. The backrest and head hide much of the far arm. The original source also serves Seated Dumbbell Shoulder Press.

The bar follows the [Technogym BA10](https://www.technogym.com/en-INT/product/professional-bar-2200mm_BA10.html) form. Grip widths and plate designs are modeling choices. The two bench studies share the [PG04 reference](https://www.technogym.com/en-US/product/adjustable-bench_PG04.html). The hinge, pad locations and hardware are estimates. No weight is inferred. Each study has its own movement source in the gallery. The drawings use the frozen articulated figure and ink renderer. No manufacturer image appears in them.

## Checks and limits

The frozen studyCamera convention uses +65° yaw, +32° elevation and no roll for both endpoints and the thumbnail. Camera bounds cover every pose in each fit group. The two new PG04 positions share the same framing. Detail shots use +28° yaw, +61° elevation and no roll. Their crop deliberately excludes the surrounding body and equipment to show contact. The full views retain the complete geometry.

[Geometry](geometry.json) records the six detailed paths in millimetres and degrees. The digit mesh contacts the shaft within 0.25 mm. Bench, head and back contacts allow up to 1 mm of modeled cushion compression. [Screen checks](screen.json) use triangle depth at eight projected landmarks. A flag means another surface can obscure the point. An unflagged sample does not certify an entire joint is visible. The 40 px change count compares two rasterized frames on the same backdrop. It is a screening aid only.

[Phone evidence](phones/checks.json) covers the six detailed studies in 12 Chrome configurations and 24 local demo screenshots. The widths are 320, 375, 390 and 430 CSS px in Ultra White, Graphite and Midnight with Glass, Clear backgrounds and outlines variations. Each configuration shows the six thumbnails on Plan and one guide, rotating two guides per exercise. The existing Plan interface uses 42 CSS px. The isolated review tile is exactly 40 px. The app files were served read-only. In-memory request tags kept untagged media unchanged. No physical device, APK, account or private workout history was used.

## Resume

The next original-only rows in assignment order are Adductor, Adductor/Groin, Anterior Tibialis SMR, Atlas Stones and Nordic Hamstring Curl. Check the original crop, assisted ankle support, shin roller, stone grip and Nordic restraint respectively. Keep the standing and seated Overhead Press evidence separate. Inspect the two single-arm triceps extension drafts at full size because the silhouettes change very little at 40 px. The sumo and snatch groups also have potential hand obstructions. The assignment priority is a review order, not a usage estimate.

Use the existing private Node 24 lab. The package is a portable review, with rebuild scripts that depend on the frozen lab and preceding six-study sources listed under sources in the manifest. The app input is the read-only preview-art-2 checkout beside private-2. PREVIEW_ART_TREE can point to an equivalent pinned checkout. These commands run from the private artwork-lab directory in PowerShell 7.

```powershell
node agent-2/library/originals.mjs --check
node agent-2/library/render.mjs --all
node agent-2/library/geometry.mjs
node agent-2/library/bench-work/check.mjs
node agent-2/library/screen.mjs
node agent-2/library/phones.cjs
node agent-2/library/review.mjs
node agent-2/library/capture.mjs
node agent-2/library/verify.mjs
./agent-2/library/package.ps1
```

A scene.json file marks each completed render. Repeating the render command skips completed studies. Use the exact slug and --force to rebuild a changed pose. Rebuild the other members of its fit group if its projected bounds change. The --details option regenerates changed crops only. Run verify.mjs --check to compare an existing manifest without overwriting it.


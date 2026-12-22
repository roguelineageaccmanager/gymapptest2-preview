# Exercise library · 20 December 2026

Both approvals are complete. The user asked for the whole library and approved continuing through the remaining families without another approval gate. The picker redesign remains paused. These are local working drawings. No file in the application, workout history, exercise mapping, sync service or installed assets is changed. No deployment.

## Inspect the artwork

Use the [local gallery](http://127.0.0.1:4278/artwork-lab/review/library.html) or open the portable Exercise-library.html snapshot. The portable copy contains the proposed WebPs. The local lab additionally loads the original artwork, production CSS, zoom masters where available, phone proof and the [first](../review/index.html) and [second](../review/checkpoint-2.html) reviews.

The [catalog](../comparisons/library/catalog.json) is the authoritative snapshot. Its totals separate base IDs, configured rows, distinct scenes and actual WebPs. Repeated setup aliases count once as artwork. Some original paths consist of a single equipment image. Pending rows deliberately display the original or a pending message. The two approved MG25 contacts are available as independent examples. The old Close and Wide labels still need a contact mapping. The two MG75 calf movements use a provisional station match. These tracks are visible in the gallery.

## Continue from the existing checkout

Use Node 24 and run these commands from the repository root. The current branch is codex/mnlc-review, based on the verified handoff 5d4e3997. Both sets of dependencies were installed with npm ci. Generate the inventory before a fresh build.

```powershell
New-Item -ItemType Directory -Force artwork-lab/.cache
node artwork-lab/studies/coverage.mjs
node artwork-lab/library/build.mjs curls shoulders press hinge squats extensions
node artwork-lab/studies/build.mjs m5800
npm --prefix artwork-lab run library:index
npm --prefix artwork-lab run library:review
$env:ART_LAB_PORT=4278
npm --prefix artwork-lab start
```

Replace m5800 with the folder name of another study to rebuild it. Each family uses scene.mjs and bindings.json, with an explicit row per attachment or position. Original MNHC, MG25, MG75 and MNLC bindings are in the checkpoint inventory. Use --draft on either build command for an isolated comparison. The indexer admits new machine families only after comparisons/FAMILY/views.json exists. Re-run the index after every final build. Inspect each sheet, the full cast of attachment and grip views, key high-resolution crops and phone images in the ignored cache. The contact results in each family are specific to those drawings.

For the free-weight families the renderer samples the same fixed bones, solves actual grip lines, tests finger proximity and checks start/finish framing using a single orthographic camera per pair. Nine sampled poses per movement are checked for joint limits and finite coordinates. The 1,536-pixel working renders produce lossless 480-pixel endpoints and 160-pixel thumbnails. Bench and rack construction uses the downloaded PG01, PG04, PG06, PG07, PG08, PG10 and PG23 references as appropriate. These are simplified bench and rack studies. Adjustment holes, pins, stops and anchor positions are illustrative. The standard loaded straight bar is 2.2 m with 450 mm plates. Curl and extension bars have shorter sleeves and smaller discs. Chains and bands indicate their attachment and direction, with simplified slack. Exact skin and pad compression, loaded deformation, every possible collision and individual gym dimensions remain unverified.

- [Curls](../comparisons/library/curls/sheet.png), [shoulders](../comparisons/library/shoulders/sheet.png) and [chest work](../comparisons/library/press/sheet.png) use the supplied exercise descriptions and individual bench photographs. Compare the [ACE curl reference](https://www.acefitness.org/resources/everyone/exercise-library/44/seated-biceps-curl/) and [Technogym bench range](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=A74BAA8B-1898-438E-B300-65D581389EB9#page=72).
- [Deadlifts and rows](../comparisons/library/hinge/sheet.png), [squats](../comparisons/library/squats/sheet.png) and [extensions](../comparisons/library/extensions/sheet.png) use the same body, including both feet on supported stances. The straight-bar deadlifts check sampled sagittal clearance from the legs. Compare the [rack catalog](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=F86AEAE5-E141-4282-8645-1EFED4C844F4#page=144).
- [MNLC](../studies/pulldowns/notes.md), [MNWP](../studies/mnwp/notes.md), [M5800](../studies/m5800/notes.md), [MQ0B](../studies/mq0b/notes.md) and [standing cable studies](../studies/cablework/notes.md) distinguish integrated sleeves from removable accessories. The D and soft handles retain both filenames behind their shared choice. No lifting straps. The M5800 reverse fly now uses the opposite vertical sliding grips near the shoulders, per user feedback. Both the upper and lower cable branches meet the grip. Do not revert to upper grips when rebuilding.
- [Treadmills](../studies/treadmill/README.md) include all 19 modes. [Cycles](../studies/cycles/README.md) share the fan bike only for its two names. The other station notes and measured files are stored with their study folders and their matching comparisons directories.

## QA

Run the standard lab tests and both checkpoint review scripts in addition to the new index and gallery check. The new browser pass exercises all distinct proposed scenes at least once and a representative of every family on all six phone widths and all four themes. It checks the original and square crops for available detail views. The [phone summary](../comparisons/library/phone.json) records the current sample counts. The current hand crop can clip the outer edges of an otherwise complete drawing. The square grip experiment is confined to the lab. Browser tests emulate phone widths, with no physical-device claim.

The project memory and the catalog are the resumption points. Iterate over pending setups, not just missing base IDs. Prioritize remaining movement-specific machines and removable accessories. Study reference views in the ignored private directory before building a new station. A successful geometry test and a completed render alone are insufficient to mark a scene visually reviewed. Keep photos and private manufacturer downloads out of the repository and all deliverables.

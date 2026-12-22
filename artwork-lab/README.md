# Gym Tracker · exercise illustration lab

**[Full library review](http://127.0.0.1:4278/artwork-lab/review/library.html)** · [Working notes and reproduction](documentation/library.md) · [Current coverage and setup map](comparisons/library/catalog.json). The gallery separates proposed drawings from the original Preview assets. The two approvals are complete.

**[Start here, next agent](handoff/START-HERE.md)** · [Original brief](handoff/02-original-brief.txt) · [Required visual sources](handoff/01-visual-sources.txt) · [Technical playbook](documentation/production-playbook.md)

**MNLC approved on 18 December 2026.** The user accepted the illustrated character, machine, mid camera, centred 60° grip and finish. The second approval covers [the two rows and linear press](review/checkpoint-2.html). Keep the app UI and production assets unchanged. The earlier handoff and original review notes below describe the first checkpoint.

**Second review approved on 19 December 2026.** See the [reproduction commands, test results and remaining decisions](documentation/checkpoint-2.md) and [movement study](review/travel.html). Both checkpoints are approved. Continue through the library in reviewed families while keeping the app untouched.

[Open the original MNLC review](http://127.0.0.1:4275/artwork-lab/review/) or see the [pose and grip sheet](comparisons/contact.png), [three phones](comparisons/phone-comparison.png) and [selector tests](comparisons/phones.png).

![Lat Pulldown start and finish](comparisons/pose-pair.png)

![Overhand, wide overhand and underhand](comparisons/selector.png)

## What to inspect

Compare the start and finish in **Poses**. Choose each grip, check the hand contacts in **Grips** and select an image to inspect its master. **Before & after** uses the actual ID-specific Preview files. **Cameras** includes an orthographic comparison and a long-lens projection from the same direction. **Equipment** compares the generic old station, the proposed covered machine and its loaded configuration. **Styles** shows three treatments of the same geometry. **Phone** uses the live app modules locally, including setup and guide recolouring. All unrelated attachments retain the shipped media. **Exports** includes reduction and antialiasing comparisons.

Use **Review example** for an approval, change request or rejection with notes. **Decisions** exports JSON. Choices are scoped to this browser and origin. They do not update a hosted page or change a workout. Communicate the checkpoint decision to the artist separately.

## Reproduce

The checkout is on `codex/exercise-art-rebuild`. The current integration baseline is Preview `a05c48a487dc95dd95748c981be75447885d12aa`, v5.5.2. The source investigation began at `60dd9893`. The branch was fast-forwarded to incorporate the latest main, including appearance and workout changes. Only the lab and the requested project memory entry are new.

Run in PowerShell from the repository root with Node 24 and Chrome or Playwright Chromium installed. The review works from the generated WebPs without rebuilding them.

```powershell
npm --prefix artwork-lab ci
npm --prefix artwork-lab start
```

Open [the local page](http://127.0.0.1:4275/artwork-lab/review/). In another terminal the following commands rebuild and test the single exercise.

```powershell
npm --prefix artwork-lab run build
npm --prefix artwork-lab test
npm --prefix artwork-lab run phone
npm --prefix artwork-lab run review
node artwork-lab/renderer/sheets.mjs
```

The renderer and all app screenshots are local. The phone fixture intercepts requests in a clean browser context. Nothing writes to the app asset directories. The lab has its own lockfile. No WebGL, modelling suite, vendor mesh or cloud service is required to regenerate the art. The separate [source sheet](review/sources.html) uses local, Git-ignored reference copies. The existing app stylesheet and original art are loaded from this checkout.

## Diagnosis

* [The old cable scene](../tools/position-art.mjs) builds the shaft between the inner grip endpoints and then adds grip cylinders. Hardware length and bend depend on hand placement. It assigns all three variants the same elbow guide.
* [The old detail renderer](../tools/position-scene.mjs) removes the athlete, adds artificial cuffs, compresses spacing and fits around a shallow crop. Standard, wide and underhand gaps change from 606, 900 and 412 mm to about 334, 434 and 268 mm. The geometry removes information needed to compare grips.
* The existing picker fits those drawings into a shallow region. The [mobile review](documentation/mobile.md) documents the measured crop, artwork resolution, palette effects and an isolated square viewport. The guide falls back without recolouring non-square files or pictures over 480 px.
* [The old export driver](../tools/render-positions.mjs) resolves live filenames for writes. Do not run that driver for this experiment. [The lab build](renderer/build.mjs) has a closed list of views and output folders.
* I checked the available local project locations and the reachable history across the fetched Preview branches, including references in commits `341711ad` and `7d755136`. I found no original `Gym-Tracker-Library.zip` or usable `figure.mjs`, `man.mjs`, `flesh.mjs`, `kit.mjs` or `lines.mjs`. The lab reconstructs an articulated figure using cross-sections, two-bone inverse kinematics and tapered ink marks attached to the surfaces. This is a new rig.

## Review evidence

* [Machine geometry and independent review](documentation/machine.md), [hand placement and sources](documentation/anatomy.md), [art direction](documentation/style.md), [independent visual critique](documentation/style-review.md), [mobile findings](documentation/mobile.md).
* [Source index](references/provenance.json), [automated results](comparisons/quality.json), [picker measurements](comparisons/mobile/measurements.json), [camera manifest](prototypes/views.json).
* The live Download references and Download all briefs buttons produced `GymTracker-Machine-Types.json` and `GymTracker-Icon-Briefs.json`. Both are cached under `references/private/`. All 82 direct images were decoded at the supplied resolutions and reviewed together. Source requests returned 91 pages. Three unrelated cardio sources returned 403 and two returned 404. See the retrieval flags in the index. Full machine research and model verification apply only to MNLC in this round. The manufacturer's exercise link opened an app invitation. Exact-model training footage could not be verified. No web photograph is included in the exported artwork.
* The current inventory is 1,127 selectable exercises, 78 grip studies, 15 foot placements, 18 attachment types, 96 machines including 24 cardio designs, and 29 machine-reference gaps. The selectable IDs and all six compatible cable attachments remain unchanged.
* The 18 lossless files in [exports](exports/) use 480 px for poses, 160 px for thumbnails and 288 px for the three grip elevations. The application candidate is the 60° version. The other angles are comparisons. Each grip would map to `lat-pulldown--<grip>-1.webp`, `-2.webp`, `-p.webp` and `-t.webp` respectively. The unconfigured library row has a different thumbnail lookup. Check shared consumers before any asset replacement.
* The tests sample 101 positions per grip for reach, joint bounds, cable continuity, tangent geometry, load travel and bar clearance against the head and torso. They compare the fixed frame and shaft meshes, hand and foot positions, roller contact, component counts, paired camera fits, file uniqueness and alpha margins. The checks are geometric approximations. They do not provide full soft-tissue collision detection, independent coaching approval or physical-device validation. There is no plate-loaded geometry in this exercise.

## Remaining work

The rear view partially hides the far foot and the far forearm at the finish. Inspect the 5° rear and side studies as complementary checks. At the smallest selectors, identify underhand by elbow position and hand spacing as well as the label. Individual finger direction is difficult to see. The user accepted the proposed character, machine, rear camera, grip crops and final line weight. The current review covers MNHC, MG25 and MG75 only. The user approved expanding to the full library. Publication to Preview is requested only after completion. No deployment, merge to main, release or production change is part of this checkpoint.

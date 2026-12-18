# Gym Tracker artwork production playbook

This guide covers the single MNLC study on `codex/exercise-art-rebuild`. The branch's Preview baseline at handoff is `a05c48a487dc95dd95748c981be75447885d12aa`, v5.5.2. The investigation began at `60dd9893`. Check the current remote main, branch and working tree before changing anything. The lab may be present only in the working directory. Preserve uncommitted lab files and newer app changes.

**The artist's proposed defaults are `mid` and `grip60`, in the `ink` treatment. The first approval is pending.** Only the regular bilateral cable Lat Pulldown with `latbar` has been built. A saved browser rating is local review evidence. Follow the user's explicit decision about continuing. Once authorized, the second checkpoint covers only MNHC single-arm low row, MG25 plate-loaded low row and MG75 linear leg press. Obtain the second decision before wider generation. Keep experimental outputs out of shipped paths. The current checkpoint authorizes no merge, deployment or release.

## What to open first

1. Read the user's latest instructions and attached briefs, [repository guidance](../../AGENTS.md), [project memory](../../docs/PROJECT_MEMORY.md), [development instructions](../../README.md) and [lab README](../README.md). Historical instructions may name an earlier first batch.
2. Compare the [source sheet](../review/sources.html), [six endpoints and nine grip studies](../comparisons/contact.png), [three selectors](../comparisons/selector.png) and [reductions](../comparisons/sizes.png). Use the [local review](http://127.0.0.1:4275/artwork-lab/review/) for full-resolution inspection and actual backgrounds.
3. Use [mechanical evidence](machine.md), [anatomical evidence](anatomy.md), [style specifications](style.md), [initial independent critique](style-review.md) and [mobile review](mobile.md) together. The critique covers earlier proofs. The build, current manifest and explicit user decisions establish the current selections.
4. Open [views.json](../prototypes/views.json) and [quality.json](../comparisons/quality.json). The first records settings and paths for each render. The second records sampled geometry and decoded output checks. Compare them to the source before relying on old screenshots or a ZIP.

### Splitting work between two agents

Assign one writer per file. A practical split gives the artist the model, geometry, pose, camera and export code and gives the reviewer the independent evidence, checks, comparison sheets and verification notes. Agree who will run the final build and who will refresh the reports. Two simultaneous runs write the same filenames. Exchange a manifest and a short list of visibly unresolved defects before the next review. Preserve requested identities and record when a machine label lacks enough physical evidence. If assignments in the handoff prompts differ, follow those assignments.

## Reproduce the existing study

Use Node 24, the lab's own lockfile and Playwright Chromium or Chrome for browser checks. Run these PowerShell commands from the **repository root**. Use an existing local server if it already serves this checkout. Only install dependencies when missing or a clean install is needed.

```powershell
git status -sb
git rev-parse HEAD
git ls-remote origin refs/heads/main
npm --prefix artwork-lab ci
npm --prefix artwork-lab start
```

[serve.mjs](../serve.mjs) listens on loopback port 4275 and serves an allowlist of paths. The review can display prebuilt files without regenerating the art. The separate app server skips lab files. The browser review check needs the lab server running.

For quick exploratory sheets in another terminal, pass the camera names explicitly. [proof.mjs](../renderer/proof.mjs) writes relative to the **current directory**. Its default full view is the older `rear` study. Each numeric argument sets an individual tile's side length. The PNG sheet has a pale comparison background. Use the lossless WebPs for alpha checks.

```powershell
Push-Location artwork-lab
try {
  New-Item -ItemType Directory -Force .cache | Out-Null
  node renderer/proof.mjs 480 mid low near high side front
  node renderer/proof.mjs 480 grip45 grip60 grip75 offset palm
} finally {
  Pop-Location
}
```

The following commands **overwrite the lab's current MNLC candidates and reports**. Preserve any reference version being compared before running them. Run them sequentially after changes. A QA run reads existing images from disk and does not render them itself.

```powershell
npm --prefix artwork-lab run build
npm --prefix artwork-lab test
npm --prefix artwork-lab run phone
npm --prefix artwork-lab run review
node artwork-lab/renderer/sheets.mjs
```

The phone check uses intercepted requests in a separate Playwright context. The contact sheets consume its screenshots. [check-review.mjs](../renderer/check-review.mjs) checks the loopback review and writes desktop and narrow screenshots. Inspect the source sheet separately. The current scripts do not refresh the ZIP, add a new exercise or install WebPs in the app. Avoid the historic `tools/position-art.mjs` and `tools/render-positions.mjs` entry points for lab work. Their writer resolves shipped image paths. The missing original library archive and its five rig modules are unnecessary for this rebuild.

## Renderer map

| File | Ownership and behavior |
| --- | --- |
| [renderer/model.mjs](../renderer/model.mjs) | `scene(g,t)` creates a fresh model, computes the pose, builds the machine and attachment at the solved centre, then adds the athlete. `pairs()` returns all grip endpoints in order. `gripStudies()` samples the same movement at 0.062. |
| [renderer/geometry.mjs](../renderer/geometry.mjs) | Vectors, spline interpolation, swept surfaces and depth-tested ink anchors. Each primitive inherits the current `m.group`. |
| [machines/mnlc.mjs](../machines/mnlc.mjs) | Covered tower, fixed frame, saddle, rollers, selector, sheaves and cable. `cable(center)` is the analytic kinematic model. |
| [attachments/latbar.mjs](../attachments/latbar.mjs) | Fixed half-profile, mirrored shaft, grip table, local tangent, connector and cable stop. |
| [poses/pulldown.mjs](../poses/pulldown.mjs) | Shoulder path, contact and wrist targets, two-bone elbow solve, motion parameter and seated leg landmarks. |
| [character/figure.mjs](../character/figure.mjs) | Lofted torso, head, limb profiles, hands, shoes, clothing and anatomical marks. Some surfaces still use MNLC-specific world coordinates. |
| [cameras/fit.mjs](../cameras/fit.mjs) | Projection, visibility by group, shared fit, contact detail scale and diagnostic camera presets. |
| [renderer/ink.mjs](../renderer/ink.mjs) | CPU triangle rasterizer, depth and material buffers, line hierarchy, color steps, grip crop and transparent RGBA. |
| [renderer/build.mjs](../renderer/build.mjs) | Explicit allowlist of render groups and output roots. Sharp reduces the rendered buffers with Lanczos3 and writes lossless WebP. |
| [renderer/qa.mjs](../renderer/qa.mjs) | Inventory, geometry, cable, framing, alpha, image uniqueness and file checks, currently specific to MNLC. |
| [renderer/check-phone.mjs](../renderer/check-phone.mjs), [renderer/sheets.mjs](../renderer/sheets.mjs) | Rendered phone evidence and human-readable comparisons. The sheet labels, groups and placements assume this exercise. |

### Physical geometry

Distances are millimetres. Positive X points to the athlete's right, positive Y toward the stack and positive Z up. The origin lies on the floor beneath the parked cable. Camera yaw zero looks forward from behind the athlete. In the older tools Y is up, Z forward and the unit is metres. Convert all three coordinates explicitly if comparing a historic point.

- Set `m.group` before each component. The full scene uses `frame`, `base`, `cable`, `lead`, `bar`, `link`, `body`, `arm`, `hand`, `leg` and `shorts`. The `load` tag excludes moving selector meshes from the fixed-frame hash. Each separate digit is tagged `finger`. New group names need camera, material and QA coverage.
- `skin(rows,u,v,tone,e,N,tag)` takes rows of position and **radii** `[x,y,z,w,h]` and two section axes. Exponent 1 gives ellipses, smaller values square the corners. The returned function maps a normalized row index and angle in degrees to the surface. Anchor tapered `m.line` strokes there. Changing row count can move the ink even if the outer silhouette barely changes.
- `tube` transports a cross-section along a path. Supply radius values or per-node section radii. `rod` uses a radius, `oval` takes three radii, and `block` takes full dimensions. Check splined bends for unintended overshoot, especially near a pad, rail or cable. Keep positive material values because zero is the clear-pixel sentinel.
- Independent evidence corrected the inventory's side-stack description. On MNLC the stack and attachment share the midsagittal plane. Both shoes meet the floor on either side of the central spine. The saddle top is at 443 mm. Level restraint centres at 660 mm fit this seated figure. The manufacturer's sample setting was higher and had a slight cant. Exact detents remain unverified.
- The tower and outlet sheaves have centres `[0,567,2119]` and `[0,56,2180]`, with pitch radii 55 and 56 mm. The route runs from the selected load up over the tower sheave, along the common tangent, around the outlet and down to the stop. Stack rise equals the change in free span **plus** the change in wrap length. The loaded start differs from the parked height of 1,942 mm. The analytical reference extends through the connector to the bar centre. The visible lead ends inside the stop. Join the long cable and short lead at one shared point. A duplicate vertical stub at the clip caused a visible discrepancy in early work.

### Contact and anatomy

The 33 mm shaft's fixed half-profile extends to x = 597 mm before the end caps. `shaft(x)` interpolates height and tangent on the same piecewise path used for the tube. Keep the whole hand on a permitted section. The following X positions are absolute distances from the centre, so the pair spacing is twice the value.

| Stored grip | X per side | Pair spacing | Palm sign | Visual cue |
| --- | ---: | ---: | ---: | --- |
| `overhand` | 304 mm | 608 mm | +1 | Dorsal hand and moderately flared elbow |
| `wide` | 481 mm | 962 mm | +1 | Hands on outer slope, wider elbow arc |
| `underhand` | 224 mm | 448 mm | −1 | Finger pads face the athlete and elbows travel closer to the trunk |

`pose(grip,t)` sets t = 0 for loaded reach and t = 1 for the upper-chest finish. Reach uses fixed segment lengths and the local shaft height. Start height varies with grip. The common bar-centre finish is `[0,-53,1106]`. The shoulder girdle drops 41 mm through the pull. The upper arm, forearm and wrist-to-contact lengths are 322, 267 and 67 mm. A pole target selects the elbow plane. Sixteen wrist and elbow iterations align the hand perpendicular to the local rail. Unreachable wrists raise an error. Reconsider the seat, trajectory or allowed contact before changing body proportions.

The palm frame uses the signed rail, the cross product of rail and hand direction, and the hand direction. Reversing the palm sign also reverses digit order. Four curved digits and a separate opposed thumb close around the continuous shaft. The current hand profile fits this bar diameter. Inspect another handle's diameter and direction before reusing the wrap. A neutral grip, an angled rail and a different physical handle are separate design decisions. The `palm` proof is a diagnostic crop around one contact. Selector artwork always keeps the athlete as the width reference.

### Visual treatment and camera choices

Use the white, faceless Gym Tracker athlete. Keep a rounded crown, tapered jaw, single ear mark, charcoal shorts, white shoes, clear joints and long areas of white between tapered strokes. Indicate the scapulae, lats and forearms with a few short sweeps on their actual surfaces. A light tube frame, medium covered tower, darker pads and graphite bar keep the athlete visually dominant. Avoid branding, fine fasteners, opaque backgrounds, gradients and glows.

The same physical scene supports `flat` for uniform tones and drawn accents, `tone` for cel shading without the anatomical strokes, and **`ink`** for selective tone steps with surface ink. The renderer uses two-sided triangle coverage and depth-tested lines. A large depth bias can draw an occluded stroke through a nearer object. At 480 px the outer keyline is about 2.1 px and ordinary material separators about 1.4 px. The displayed cable is 7.6 mm in diameter to survive reduction. The reference cable was about 5 mm. Small renders strengthen boundaries by 32% on thumbnails or 64% on grip exports and skip non-hand strokes under 6 mm.

| View key | Yaw, elevation | Purpose |
| --- | --- | --- |
| **`mid`** | **−35°, 23°** | Selected orthographic full poses and thumbnail. The name `rear` points to a different study. |
| `low`, `near`, `high`, `rear` | −5°/16°, −28°/21°, −39°/20°, −32°/12° | Check far foot, hand and cable visibility. The nearer view gives the far hand more room but aligns the cable with a support. |
| `front`, `side`, `lens` | −126°/18°, −68°/22°, −35°/23° | Front reveals the chest and can hide a hand. Side checks bar clearance. The perspective study uses an 8,400 mm camera distance. |
| **`grip60`**, `grip45`, `grip75`, `offset` | **0°/60°**, 0°/45°, 0°/75°, −9°/60° | Compare all grips at one shared point, 6.2% through the pull. The offset makes the bar appear tilted. The centred 60° view balances elbow, head and hand separation. |
| `station`, `attachment`, `feet`, `palm` | −42°/9°, 0°/13°, −45°/24°, −12°/31° | Component and contact inspection. The first three have dedicated masters. The palm study is generated on demand. |

Full views pool visible vertices over all six endpoint models, centre the projected bounds and multiply the larger extent by 1.075. Keep one fit across the complete comparison. The grip camera pools the three studies and fixes the image extent at 1,304 mm. It retains the upper body, bar, connector and lead. `modelCut` in the ink pass trims the lower torso at 84%, 74.2% and 65% of image height for 45°, 60° and 75° respectively. These crop values depend on this station. The lower edge should cross the torso cleanly and leave both elbows intact.

## Asset map and verification

| Location | Contents |
| --- | --- |
| [exports](../exports/) | 18 lossless transparent candidates. For each of `overhand`, `wide` and `underhand`, `-start` and `-finish` are 480 px, `-thumb` is 160 px and `-grip45`, `-grip60`, `-grip75` are 288 px. The proposed selector uses `-grip60`. |
| [prototypes](../prototypes/) | 78 manifest entries plus standalone `station.webp`, `attachment.webp` and `feet.webp`. Primary masters reduce from 3,072 to 1,536 px. Exploration views reduce from 1,920 to 960 px. |
| [comparisons](../comparisons/) | `at-480.webp` and `at-2048.webp` compare raster input sizes at a common output of 480 px. The normal candidate uses 1,536 px input for poses and grips and 960 px for thumbnails. `pose-pair.png`, `contact.png`, `selector.png`, `sizes.png` and `phones.png` are presentation sheets. |
| [mobile evidence](../comparisons/mobile/) | Screenshot captures by viewport and palette, [measurements](../comparisons/mobile/measurements.json) and [baseline](../comparisons/mobile/baseline.json). |
| [review](../review/) | Interactive viewer, references and local decisions. Keep old decisions distinguishable from reviews of a revised asset. |
| [reference index](../references/provenance.json) | Source and photograph URLs, resolutions and retrieval flags. `references/private/` is intentionally Git-ignored. A fresh checkout can lack all cached downloads. |

The suggested mapping for the **configured** pulldown is `lat-pulldown--<grip>-1.webp`, `-2.webp`, `-p.webp` and `-t.webp` for start, finish, thumbnail and selected grip. The unconfigured library row has a separate lookup. Confirm each actual path and consumer through [guide-media.js](../../js/domain/guide-media.js) and [briefs.js](../../docs/exercise-art/briefs.js) before any later authorized integration. Do not copy all 18 review candidates over application files.

The current checker samples 101 times per grip. Its reference output records 607.3, 578.6 and 607.0 mm load travel for standard, wide and underhand respectively. It checks invariant limb lengths, arm contact, elbow flexion between 10° and 151°, wrist deviation under 26°, pad and floor contact, shaft and frame invariance, cable tangency and length, connected endpoints, group presence and ten digit meshes. These thresholds describe the current drawing. The clearance test samples the first pose's body vertices against the changing shaft and lead. It cannot certify collision-free articulated skin, each digit's surface contact, coaching safety or hidden details. Review the near and far arm, soles, roller contact and bar clearance visually, including a side view and intermediate positions.

Image QA checks decode, square dimensions, four channels, nonempty alpha, antialias coverage, two clear edge pixels, distinct candidate pixel data and common framing per view. Inspect the masters and reductions at 480, 192, 96, 64 and 48 px, then review the real button dimensions. The current far foot and forearm remain partly hidden in the chosen full view. Small buttons communicate width and elbow trajectory better than individual thumb orientation. Keep enlarged inspection available. Browser simulations do not establish physical-device quality.

## Extending the renderer after authorization

1. **Verify the specific variant.** Refresh the [machine export](../../machine-types.html) and [exercise briefs](../../icon-briefs.html) from the current Preview. Check [setup IDs](../../js/domain/attachments.js), shared asset paths, aliases and old logs. The cached JSON filenames are `GymTracker-Machine-Types.json` and `GymTracker-Icon-Briefs.json`. [references/check.mjs](../references/check.mjs) needs the private machine JSON and locally cached `library/*.photo` files. It rewrites the provenance index and private contact sheet. It does not retrieve missing references.
2. **Verify physical evidence.** Search the exact machine code. Compare full-size views, manufacturer dimensions, diagrams, exercises and, where available, planning files. Record units, offsets, known landmarks, actual adjustment choices and hidden geometry that remains uncertain. Consult the private files for identification. Build original simplified surfaces and keep vendor photos and geometry outside shared output. Show the sources and expected contacts before finalizing a new station.
3. **Separate fixed and moving parts.** Give the station its own model file. Store pivots and guide axes in one coordinate system. Define contact points in local part coordinates and transform them with the hardware. Give fixed supports, parked levers and moving arms independent identities. A physical grip selection changes the chosen rail, contact or palm orientation. The frame stays invariant.
4. **Adapt the rig before reusing it.** The current torso, skull, pelvis, waistband, shoe paths and some stroke anchors are tied to the MNLC seat. Move these into local body and foot frames when another posture requires it. The arm solver can inform an independent left/right solve. The knees and ankles presently use fixed seated landmarks. Other stances need a real leg solve, foot orientation and sole-to-platform tests. Preserve segment lengths, joint limits, clothing and line language. Validate the original MNLC regression alongside any shared change.
5. **Add a named scene and output scope.** The current `scene`, `pairs`, `gripStudies`, export stems, manifest, proof grid and checker assume a single exercise. Provide an exercise-specific registry or isolated entry point and outputs under an exercise ID before rendering another model. A second `overhand-start.webp` at today's root would overwrite the MNLC candidate. Keep old evidence accessible and scope shared-fit checks to exercise, camera and physical setup.
6. **Test only the authorized mechanisms.** For MNHC verify the working lever, fixed support hand, chest contact, supported shoes and parked opposite lever. For MG25 verify the moving horn, hub, sleeve and disc proportions, resting arm and real contact orientations. For MG75 express the sled along its measured rails, keep one footplate and transform both shoes with it. Verify standard and wide contacts in full poses and the detail. Check plate diameters against actual hardware and distinguish moving loads from storage. Preserve historical width IDs where hardware orientation is still unresolved.
7. **Choose the view from the evidence.** Generate small proofs first. Pool bounds across the intended variants. Check extra travel extrema if a lever or limb swings beyond both endpoints. Compare views for contact clarity and cable or pivot visibility. Build the selector from the solved scene. Render the closed list of requested studies, check geometry, inspect transparency and sizes, refresh the review evidence and describe outstanding faults. Stop at the agreed checkpoint.

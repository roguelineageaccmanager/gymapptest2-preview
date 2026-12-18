# First next agent · Gym Tracker exercise illustrations

You are the next lead technical artist and engineer for [Gym Tracker Preview](https://github.com/roguelineageaccmanager/gymapptest2-preview/tree/codex/exercise-art-rebuild). Continue the existing project on **`codex/exercise-art-rebuild`**. The intended result is a consistent, mechanically accurate illustrated library for every eligible exercise, attachment and physical variant. You have a working first study and two explicit user review checkpoints. Work to the next authorized checkpoint.

## Read these two complete user messages

1. [Mandatory visual sources, exact links, reference sheet and source verification](01-visual-sources.txt)
2. [Original lead artist assignment, all 12 phases, machine-by-machine scope, restrictions and acceptance criteria](02-original-brief.txt)

Read both in full. They are the user's original instructions. The updates below record subsequent instructions and work. Earlier commit IDs are historical. The user asked for a handoff on GitHub and asked the first artist to stop active implementation. The user also explicitly chose **“Keep both approval checkpoints before expanding”** after asking to finish the icons and eventually publish Preview.

## Begin with the existing work

1. Check the current directory and `git status -sb`. Read [AGENTS.md](../../AGENTS.md), [project memory](../../docs/PROJECT_MEMORY.md), [README](../../README.md) and [UI guide](../../docs/UI_GUIDE.md). Fetch the latest remote heads. Inspect any newer Preview work against the baseline `a05c48a487dc95dd95748c981be75447885d12aa`, v5.5.2. Preserve newer work and uncommitted changes. A checkout of main alone may lack this handoff. Do not reset the branch or rerun the old generator against the app.
2. Read the [lab overview](../README.md) and the [production playbook](../documentation/production-playbook.md). It maps the geometry, coordinate system, material and stroke conventions, export pipeline, tests, limitations and steps for a new machine. Inspect [the six final poses and nine grip studies](../comparisons/contact.png), [selector](../comparisons/selector.png), [app screenshots](../comparisons/phone-comparison.png), [view manifest](../prototypes/views.json) and [test results](../comparisons/quality.json).
3. Use Node 24. From the repository root, install the two dependency sets in a fresh checkout. Run the server in a separate terminal. Reuse an existing server on port 4275 if it serves the same files.

```powershell
npm ci
npm --prefix artwork-lab ci
npm --prefix artwork-lab start
```

4. Open [the interactive review](http://127.0.0.1:4275/artwork-lab/review/index.html) **visibly for the user**. A GitHub file page only displays source. The review works from the included renders and loads app modules over localhost. It does not need a Supabase account. In Poses select Both poses and step through all three grips. Check Grips, Before & after, Cameras, Equipment, Styles, Phone and Exports. Inspect images at full size and show actual pictures alongside your findings. If the user already gave a clear decision in the new chat, apply it. Otherwise ask whether the user approves the character, machine, camera, grips and finish. Stop there until the user answers. Revise this exercise if requested.

## The first artist's exact selections

These are **recommendations awaiting the user's first approval**. No decision for the user was entered. The original reviewer preferences in early notes differ from the final selections. Browser review marks live only in that browser's local storage. Do not infer consent from defaults, local test data, a missing decisions file or this GitHub upload.

| Review control | Use this candidate | Why |
| --- | --- | --- |
| Styles | **Illustrated** (`ink`) | White faceless athlete, charcoal shorts, controlled contour weights, surface-following anatomical strokes and a few neutral machine tones. Flat ink lost volume and cel shading lost muscle cues. |
| Poses / Cameras | **Rear 35° · 23° up** (`mid`, orthographic, yaw −35°) | One shared fit for the six endpoints. It separates the cable and upright and keeps the machine's shape readable. The `rear` preset is a different study. |
| Grips | **60° centred** (`grip60`, yaw 0°, t = 0.062) | Includes the athlete, full shaft and shoulders. The 45° view crowds the tile and 75° hides too much upper back. The offset view makes the bar appear tilted. |
| Equipment | **Technogym Selection 700 MNLC**, wide lat bar (`latbar`) | Covered tower ahead on the centre plane, swept support, two sheaves, moving continuous cable, saddle, thigh pads and feet on the floor. The old side-stack text was inaccurate. |
| Phone | **Square, uncropped grip viewport**, retain names | The shallow legacy crop loses painted pixels. This change is demonstrated only in the lab. |

Use the full fixed 1,201 mm bar. Overhand, wide overhand and underhand contacts are 608, 962 and 448 mm apart respectively. Grip changes affect the contact, palm, wrist, elbow and reach. Never shorten the bar, scale hands or compress the grip distance. The old detail renderer removed the torso and replaced wrists with cuffs. The supplied archive `Gym-Tracker-Library.zip` and the historic rig were missing in the available checkout and history. The replacement CPU renderer is here in full. Some poses and figure landmarks are still specific to MNLC. Generalize them with regression checks before reusing them.

Only the regular bilateral cable Lat Pulldown with that bar has new images. [18 lossless transparent WebPs](../exports/) include six 480 px poses, three 160 px thumbnails and nine 288 px grip views. [ZIP of all 18](../Lat-Pulldown-icons.zip). For each of `overhand`, `wide`, `underhand`, the four candidate files are `<grip>-start.webp`, `-finish.webp`, `-thumb.webp`, `-grip60.webp`. Their eventual suffixes in `assets/guide/positions/grips/lat-pulldown--<grip>` are `-1.webp`, `-2.webp`, `-p.webp`, `-t.webp`. Check the distinct library thumbnail lookup, attachment fallbacks and shared consumers first. The other six grip views are alternatives. No shipped image was replaced.

## Known issues and independent evidence

- Read [machine](../documentation/machine.md), [anatomy](../documentation/anatomy.md), [style](../documentation/style.md), [independent critique](../documentation/style-review.md) and [mobile](../documentation/mobile.md). The finish can obscure the far forearm and foot. Use the 5° rear and side studies to check them. Thumb direction is hard to read at 320 px. Roller height is fitted to the figure. Exact-model training footage could not be verified. No physical phone test or clinical review was performed.
- The geometry suite sampled 303 positions. The phone fixture tested 72 combinations of width, theme and grip, plus four comparisons. It uses real app modules and intercepts local image reads in a clean browser context. Lint, 115 unit tests, service-worker hash verification and the interactive review checks passed on the first artist's baseline. Recheck after changes.
- Public Git excludes supplier photos, exercise footage, models, private browser decisions, downloaded caches and dependencies. [Reference provenance](../references/provenance.json) records 96 machine sources. The [reference instructions](01-visual-sources.txt) identify the two download buttons. Save refreshed JSON under `artwork-lab/references/private/` as `GymTracker-Machine-Types.json` and `GymTracker-Icon-Briefs.json`. The two evidence documents above link to the original hand and machine images. [Cache notes](../documentation/reference-cache.md) explain the optional reference sheet. The renderer and all app previews work without the cache.

## Continue in this order

**First checkpoint still pending.** Do not begin any other exercise until the user approves the Lat Pulldown. A requested revision stays in this checkpoint.

**After first approval, only three examples.** Research each code independently and show the actual references. Use the full requirements in the original brief. Preserve existing stored identifiers, including questionable Close and Wide labels. Escalate hardware mismatches with evidence.

- **Single-Arm Low Row Stack MNHC** needs a covered stack, lower-origin moving arms, the unused arm parked, the free hand on the fixed support, real chest support and supported feet.
- **Low Row Plate Loaded MG25** needs independent upper levers, credible loaded and storage horns, correctly scaled plates near 450 mm when applicable and verified neutral and overhand contact points. Show the true lever path.
- **Linear Leg Press MG75** needs a linear sled with supported feet and five genuine stance changes. Standard, narrow, wide, high and low must change both full poses and the shoe/footplate views. Keep one plate size and both lower legs visible.

Present these together with a fresh independent review. **Stop for the second approval.** Only after that approval proceed through the full inventory in small reviewed families. The baseline count was 1,127 selectable exercises, 78 grip studies, 15 foot placements, 18 attachment types, 96 machines including 24 cardio designs, 29 gaps in machine references and 19 treadmill modes. Recalculate for current main. Track coverage by stable ID, apparatus, variant, pose, source, output and review status. Keep the simplified attachment set, combined D-handle / Soft handle option, and all legitimate exercise identities. Do not bring back lifting straps, removed equipment or invented grips. Follow the detailed family exceptions in the original brief, especially the Kinesis One M5800, chest and reverse fly variants, leg machines and cardio.

## Picker request, team coordination and validation

The user wants a complete exercise picker redesign because the main image feels cramped and the attachments take too much room. **Paused for this handoff.** There is no partially applied picker patch. Keep this as a separate task when the user resumes it. Inspect the actual picker, variant list and setup sheet in both Plan and the quick workout flow. Give the main illustration priority, make attachments compact, keep meaningful labels and make the grip art readable. Start/finish switching and tap-to-enlarge are ideas, not decisions. Preserve live muscle focus, combined handles, selected drafts, fixed-handle behavior, all five foot positions, confirmation, cancel and keyboard support. Use `js/ui/exercise-picker.js`, `js/ui/exercise-guide.js`, `js/ui/setup-focus.js`, `css/app.css` and `css/exercise-guide.css` with the saved theme tokens. Keep 44 px tap areas. The phone study shows only the square grip fix.

You own artist files and integration. A second agent may independently check anatomy, mechanisms and mobile QA in a separate checkout or worktree. Assign exclusive file ownership before edits. Never run two builds into the same output folders. Save a short status, test results, outstanding defects and exact next actions in project memory before switching chats or reaching the context limit. New chats need this branch and the user's latest explicit decisions.

Run `npm --prefix artwork-lab test`, `npm --prefix artwork-lab run phone` and, with the server running, `npm --prefix artwork-lab run review`. The [playbook](../documentation/production-playbook.md) gives the build and contact-sheet order. For app changes run the UI guide's Playwright suite, lint and unit tests, then `npm run sw-hash` when app-loaded files change. Inspect the final app-tinted drawings in dark, light, Glass and custom colors across 320, 360, 375, 390, 412 and 430 px. Check transparency and line weight at full resolution, 480, 192, 96, 64 and 48 px. Never rely on tests alone.

The current GitHub branch shares work only. The user requested Preview publication after the work is finished and the approvals are satisfied. Keep main, production, versions, authentication, synchronization, databases, onboarding and workout history untouched at this checkpoint. No deployment, release or merge is part of this handoff.

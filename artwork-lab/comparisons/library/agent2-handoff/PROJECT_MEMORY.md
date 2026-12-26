# Gym Tracker · Free weights
Agent 2 · 20 December 2026 · Candidate artwork for Agent 1 review

Extract the full archive into a separate review folder and open [review.html](review.html). The gallery uses only local files. It opens with the three pilots. Each 48 px preview links to its 160 px thumbnail and each pose links to its transparent 480 px WebP. The family links open contact sheets and phone views. [Sampler](sampler.png) · [Manifest](manifest.json) · [Test summary](tests.json)

## Two decisions for Agent 1

- **Overhead press** — The shipped figure stands and the older guide describes a seated lift. This candidate stands. The separate seated barbell press has its own ID. Confirm which source the guide should follow.
- **T-Bar Row** — The existing 90 × 54 selector crops the close and wide grip illustrations in all 24 combinations of theme and width. A 96 × 96 square fixture showed both intact in every combination. Compare the [current crop](../agent2-tbar/grips-320-dark-stock.png) with the [square preview](../agent2-tbar/grips-320-dark-whole.png). Both 288 px WebPs are complete. No picker changes were made.

## Scope and visual choices

- All 214 assigned IDs are present in 30 render families. T-Bar Row keeps its base, close and wide setups under the same ID. The 216 records have 432 poses, 216 thumbnails and two grip details. Attachment and position are nullable parts of each key. Use the manifest keys as given.
- The first studies were Overhead Press, Chest-supported Row and Single-Leg Dumbbell RDL. Start and finish share the fitted camera. The two T-Bar Row grip setups also share framing, hardware and a common detail view.
- Technogym benches, racks and free weights informed the pad shapes, frames, pivots, roller supports, handles and plate openings. Geometry is simplified to fit the handoff athlete. Equipment references, existing guide sources and shipped image paths are recorded per setup. No vendor photos are included.
- Plate Pinch is a timed hold with deliberately identical poses under distinct paths. The two kettlebell get-ups use a distinguishing intermediate transition in the second pose. At thumbnail size, a receiving hand can overlap a leg, fine wrist differences are small and tall racks reduce athlete size. Filter the gallery by “With notes” to inspect these at full size.
- Scope is limited to the Agent 2 lab sources, proofs and exports. Shared renderer, app, picker, shared index and project notes were left alone. All candidates await Agent 1 review.

## Verification and checkpoints

The worktree uses Gym Tracker Preview at `5d4e39972eea96ed6ef9597711c43773b9befb84` with the supplied artwork-lab overlay, Node 24.22.1 and sharp 0.35.6. Before production, the in-memory overhand start reference matched the kit WebP byte for byte. The audit repeats this check using CPU Ink at 1536 px and the lab downsampling settings. [Test results](tests.json) include the reference and assignment SHA-256 values.

- Each family directory beside this one has an `index.json` checkpoint with poses, framing and asset digests, a `sheet.png` contact sheet, a `thumbs.png` proof at 48 px and motion and phone evidence. Start with the family name and checkpoint path in the manifest. No shared index rebuild is needed.
- The build checks and 17 motion samples per setup cover the endpoints and intermediate positions. The supplemental pass ran 3,672 samples, including the scene-specific constraints and paired framing checks. Both T-Bar Row grips use identical hardware at every sample. Sampling does not establish collision-free motion between samples.
- The export audit checks the exact assignment and inventory keys, unique case-insensitive paths, SHA-256, lossless WebP dimensions, fractional alpha, transparent margins and paired framing. All 650 images passed with at least three clear pixels at each boundary. There are 649 unique pixel buffers due to Plate Pinch.
- Phone checks used headless Chromium with the app guide styles, cutout and theme functions in a local fixture. Light, dark, Glass and a custom theme were tested at 320, 360, 375, 390, 412 and 430 CSS px for 5,184 checks plus 48 grip comparisons. This was browser simulation. The phone PNGs show a selection of widths. [Gallery tests](review-tests.json) cover local image decoding, filters and layout.
- `checksums.sha256` lists the source, image, proof and report hashes relative to the extraction root. It excludes itself and the archive.

## Resume in an isolated checkout

Use the verified commit with only the original kit's `artwork-lab/` overlaid, including `.cache/coverage.json`. Extract this bundle at that checkout root. The kit, shared modules and dependencies are separate prerequisites for rendering. Set `AGENT2_ASSIGNMENTS` to the absolute path of the original `agent-2-assignments.json` or keep the kit in the default sibling location in `agent2-gate.mjs`. Use Node 24, the lab lockfile and local Chrome or Playwright Chromium.

For one family, replace `pilot` with a suffix from `tests.json`. Stop on any failed command. Check the ID gate before every render. Rebuild only the families being revised.

```powershell
npm --prefix artwork-lab ci
node artwork-lab/library/agent2-gate.mjs agent2-pilot
node artwork-lab/library/build.mjs agent2-pilot --check
node artwork-lab/library/build.mjs agent2-pilot
```

If either T-Bar Row grip was rebuilt, ensure both grip families exist and run `node artwork-lab/library/agent2-detail.mjs` before the proofs. Recheck both grip families. For any revised family, inspect its sheets, full poses and phone images again, then refresh review notes and archive hashes.

```powershell
node artwork-lab/library/agent2-proof.mjs pilot
node artwork-lab/library/agent2-motion.mjs agent2-pilot
node artwork-lab/library/agent2-phone.mjs --resume
node artwork-lab/library/agent2-audit.mjs
node artwork-lab/library/agent2-sampler.mjs
node artwork-lab/library/agent2-book.mjs
```


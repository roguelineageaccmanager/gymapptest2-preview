# Exercise artwork handoff

Start from the latest Preview main. Open the [live exercise briefs](https://roguelineageaccmanager.github.io/gymapptest2-preview/icon-briefs.html) and the [machine references](https://roguelineageaccmanager.github.io/gymapptest2-preview/machine-types.html). Produce only the three example studies requested on that page and wait for approval before any batch work. Use the export for current stored IDs, setup options, model codes and paths. Review [the position workflow](positions.md) before touching any shared assets. Keep the existing app assets intact during review.

The CSVs below are an older snapshot from the setup branch. Current options and paths come from the live export. A reference marks a drawing candidate. It does not certify every possible grip, stance or compatible machine.

## Find the assets

Paths in all three tables are relative to `assets/guide/`. Use the exercise ID, attachment ID and grip ID to look up a setup. A filename can be shared by several exercises. Check every consumer before overwriting it.

| Inventory | Scope | What to check |
| --- | --- | --- |
| [grips.csv](grips.csv) | 78 choices in 32 exercise entries | 59 positions currently fall back to generic or attachment-only art. Inspect the 19 existing grip studies too. |
| [attachments.csv](attachments.csv) | 233 combinations using 18 retained attachments | Check the icon, cable path, contact and quantity for each exercise. |
| [catalog.csv](catalog.csv) | All 1,124 stored catalog entries | Check the thumbnail and both poses. The 1,112 selectable entries include named shortcuts. Keep existing aliases and history-only IDs readable. |

These are review counts. Shared poses may reduce the number of drawings. The 23 shared thumbnail groups are worth checking before batch edits. The catalog marks 110 selectable entries without written steps. Use a real equipment reference if the exercise name or current image is ambiguous.

## First review batch

1. Compare Machine Low Row Close and Wide. Keep the torso, feet, selector stack and camera fixed. Move the hands to the inner and outer handles.
2. Show the four Iso-Lateral Row Machine positions in a two-by-two comparison. The first pair is close and wide neutral, the second is close and wide overhand. Check [Hammer Strength's row](https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-row).
3. Show a single-arm lat pulldown with a plastic D-handle and a seated cable row with the close neutral handle. Use the actual cable, clip and load path. Keep the free arm visible and feet supported.

Show this batch in the actual picker and one active workout before remaking the whole library. Get visual approval for style and camera angle. Follow the remaining CSV entries once approved.

## Drawing rules

- Use the app's plain white figure, charcoal shorts, dark linework and minimal shading. Keep both start and finish views at the same scale and angle. Make contact points legible in a small thumbnail.
- Build on a transparent canvas from the start. Preserve real alpha and antialiased edges in WebP. No background removal, white tile, glow, baked-in theme accent, logos or copied manufacturer art.
- Match the user's plastic D-handle with a small top ring, a simple tapered frame and a straight lower grip. The soft handle uses a flexible fabric loop. Keep the angled pushdown V-bar distinct from the close parallel neutral row handle.
- Check both arms, both hands, finger position, feet, seats, chest pads and cable endpoints. Keep weight stacks, lever pivots and plate horns mechanically plausible. Reference the actual model when available.
- A bilateral fly uses one attachment per side. The full range pulldown uses two separate high pulleys. Never replace that pose with the generic central cable. The single-arm wood chop needs a clearly free second hand.
- A fixed handle sets the hand position. Grip selection on the wide lat bar and straight row bar must leave the attachment in place. Lifting straps are an independent toggle. Preserve the bar under the straps.
- Distinguish the [landmine handle](https://www.roguefitness.com/rogue-cg-1-cable-landmine-attachment), [T-bar widths](https://www.roguefitness.com/rogue-t-bar-row), [high row](https://www.panattasport.com/en/free-weight-special/high-row/), [low row](https://extremetrainingequipment.com/products/plate-loaded-low-row-1), [shoulder press](https://bh.fitness/en/equipment/plr-studio-en/strength/plr090/) and [reverse pec deck hand positions](https://pubmed.ncbi.nlm.nih.gov/23302754/). Machine models vary.

## Integration

- `js/domain/attachments.js` defines the current menus through `setupAttachments` and `setupGrips`. Legacy equipment and artwork IDs have a wider vocabulary. Keep retired choices out of new menus.
- `js/domain/guide-media.js` resolves the thumbnail and pose pair. The generated index names a build script absent from this checkout. Inspect the actual index before editing. Add an exact combined lookup when artwork depends on both attachment and grip, then fall back to the existing held or base art.
- `js/ui/exercise-guide.js` handles recoloring. `js/ui/guide-library.js` connects it to media. Check the exercise picker, Plan, active session, guide, and saved title. The wide plate row shortcut saves under Plate-Loaded Row.
- Keep saved exercise names, setup IDs, history, timers, workout logic and the version intact. Avoid changes to unrelated files. No merge or deployment.
- Run `npm run sw-hash`, `npm run lint`, `npm test` and `npx playwright test -c playwright.ui.config.js --workers=1`. Verify every new file decodes, has genuine transparency and has no edge halo. Verify both poses and thumbnails on dark, light, colored and clear glass backgrounds at 320 and 390 CSS pixels.

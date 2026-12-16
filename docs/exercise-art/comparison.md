# Exercise artwork review · batch one

Review branch `codex/exercise-artwork` from `codex/setup-options` at `1e09d6f5150b3e11e1c697383bfc36697a6c32a6`. Await style and viewing-angle approval before expanding the batch. The three CSVs describe the parent commit. Leave those original paths available for comparison.

![Low row in the same renderer with original and proposed files](low-row-comparison.png)
![Four row grips in the app](row-grips.png)

## Drawings and lookup

| Catalog name | Dedicated choice IDs | Wrist straps |
| --- | --- | --- |
| Machine Low Row | close, wide | both |
| Iso-Lateral Row Machine | closeNeutral, wideNeutral, closeOverhand, wideOverhand | all four |
| Single-Arm Lat Pulldown | handle | yes |
| Seated Cable Row | neutralhandle | yes |
| Chest Press Machine | neutral, overhand | no |
| Plate-Loaded Shoulder Press | neutral, overhand, angled | no |

The 85 transparent WebPs comprise six base triplets, 13 selected triplets, eight strapped triplets and two attachment icon pairs. The first choice doubles as the default figure, without setting a selection. There are 31 replacements and 54 new paths. Every triplet has a thumbnail and two poses. Held poses use 320px, other full poses 360px, full icons 480px and thumbnails 144px. The two replacement icons also appear wherever those same attachment IDs are used.

The media resolver checks the selected hardware first. A fifth argument selects a strapped variant only when one exists. Uncovered choices retain their existing images. The UI exposes grip badges for the four machines with complete grip sets. Setup, guide and workout media use the existing straps flag. Legacy names, setup choices and stored values are unchanged. Recoloring still adjusts RGB on the canvas. It now preserves alpha instead of thinning pale edge pixels. This change also affects the rendering of older files.

## Source and mechanical references

The drawing source is [tools/art-study.mjs](../../tools/art-study.mjs). Install sharp 0.35.6 as optional tooling in a parent folder, then run `node tools/art-study.mjs` from the repository root. The generator overwrites this batch only. It starts with empty SVG canvases, renders at 1440px and downsamples to lossless RGBA WebP. It checks sizes, channel count, transparent and opaque pixels, intermediate alpha levels and empty borders. Rebuild the preview hash after edits.

- [Hammer Strength Iso-Lateral Row](https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-row) describes four positions. The inner and outer overhand labels follow the app CSV. The independent arms share a resting frame and carry plates on lateral horns.
- [Technogym Low Row](https://www.technogym.com/en-US/product/selection-900-low-row_MNHP.html) provided a selectorized reference. The artwork represents a machine family. Its two widths come from the app choices.
- [Life Fitness Axiom Chest Press](https://www.lifefitness.com/en-gb/catalog/strength-training/selectorized/axiom-series-chest-press) supports neutral and prone hand positions. [BH Fitness PLR090](https://bh.fitness/en/equipment/plr-studio-en/strength/plr090/) informed the shoulder press lever arrangement.
- [Axiom Lat Pulldown and Low Row](https://www.lifefitness.com/en-us/catalog/strength-training/selectorized/axiom-series-lat-pulldown-low-row) informed the pulleys and lower-body support. The two handles follow the brief. The D-handle has a tapered frame and the close row attachment has parallel grips.

## Review and next steps

Compare hand spacing, thumb direction, the far elbow behind the handle, pad contact, cable alignment and the relative size of the figure in the picker. These are schematic views. They do not certify exact dimensions or joint travel for a particular model. Some forearm and hand details overlap at small sizes. Real-device checks and the remaining library are open.

At 390 CSS pixels capture both guide frames for every choice in dark and light themes. Use the same renderer for old and new artwork, substituting the original CSV files for the comparison. Recheck the picker and an active workout using local mock data. Test 320, 360, 375, 390, 412 and 430px in dark, light, rose and clear glass. Keep the 2×2 row comparison and both strap states available when reviewing.

When approved, work from the CSV records and deduplicate by actual file and consumer. Ten previously generic grip choices have dedicated media here and the existing wideNeutral row has been replaced. Of the original 59 missing dedicated grip choices, 49 remain. Check the other 18 originally illustrated choices individually. Preserve unrelated hardware, straps and historical IDs. No deployment or release is part of this review.

# Transparent illustration library

Review branch `codex/exercise-artwork` from `codex/setup-options` at `1e09d6f5150b3e11e1c697383bfc36697a6c32a6`. The original ZIP renderer replaces the initial 2D study. The three CSVs describe the parent commit. Leave those original paths available for comparison.

![Original leg extension compared to the new transparent asset](leg-comparison.png)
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

All 7,055 WebPs were replaced. Of these, 5,287 use the original scene geometry, 439 use the revised accessory or grip studies, 944 use the recovered handoff and 385 preserve the native RGBA of additional art outside the source archive. The latter comprise 88 setup views, 20 later exercise triplets and 79 historical grip triplets. Each catalog setup still resolves through the original IDs. New plate-loaded shoulder press and pulldown views adjust the angle for contact visibility.

The media resolver checks the selected hardware first. A fifth argument selects a strapped variant only when one exists. Uncovered choices retain their existing images. The UI exposes grip badges for the four machines with complete grip sets. Setup, guide and workout media use the existing straps flag. Legacy names, setup choices and stored values are unchanged. Recoloring still adjusts RGB on the canvas. It now preserves alpha instead of thinning pale edge pixels. This change also affects the rendering of older files.

## Source and mechanical references

See [offline renderer instructions](../../tools/guide-art/README.md) for reproduction. The app preserves file alpha, holds skin white and tints equipment using the active palette. The full square remains in frame for both poses. Existing close-up views in the archive may place portions of equipment outside the frame.

- [Hammer Strength Iso-Lateral Row](https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-row) describes four positions. The inner and outer overhand labels follow the app CSV. The independent arms share a resting frame and carry plates on lateral horns.
- [Technogym Low Row](https://www.technogym.com/en-US/product/selection-900-low-row_MNHP.html) provided a selectorized reference. The artwork represents a machine family. Its two widths come from the app choices.
- [Life Fitness Axiom Chest Press](https://www.lifefitness.com/en-gb/catalog/strength-training/selectorized/axiom-series-chest-press) supports neutral and prone hand positions. [BH Fitness PLR090](https://bh.fitness/en/equipment/plr-studio-en/strength/plr090/) informed the shoulder press lever arrangement.
- [Axiom Lat Pulldown and Low Row](https://www.lifefitness.com/en-us/catalog/strength-training/selectorized/axiom-series-lat-pulldown-low-row) informed the pulleys and lower-body support. The two handles follow the brief. The D-handle has a tapered frame and the close row attachment has parallel grips.

## Handoff review

The parent of Agent A's setup branch and the handoff is 4ba6127b. All 6,610 changed handoff WebPs overlap the rebuild. The handoff predates the new hardware menus. Integrate its glass, navigation, row hover and rotating handle description changes as a patch. Preserve the setup branch and apply partial coverage tinting only to exterior ink, leaving opacity intact.

The recovered manifest selects 319 sets. Compare alpha at 144px and include entire pose pairs when the sum of absolute coverage differences exceeds 10% of union coverage on a full frame. Skip the new grip and handle studies and separately authored setup stills. Also preserve the pedal stair climber and the rotating handle without an arrow. This comparison selects changes in framing and geometry and does not establish that every pose is anatomically correct. Keep app file dimensions when resizing recovered artwork.

## Review and next steps

Compare hand spacing, thumb direction, the far elbow behind the handle, pad contact, cable alignment and the relative size of the figure in the picker. These are schematic views. They do not certify exact dimensions or joint travel for a particular model. Some forearm and hand details overlap at small sizes. Physical-device tests and a per-exercise anatomy review remain open.

At 390 CSS pixels capture both guide frames for every choice in dark and light themes. Use the same renderer for old and new artwork, substituting the original CSV files for the comparison. Recheck the picker and an active workout using local mock data. Test 320, 360, 375, 390, 412 and 430px in dark, light, rose and clear glass. Keep the 2×2 row comparison and both strap states available when reviewing.

For additional grip coverage work from the CSV records and deduplicate by actual file and consumer. Ten previously generic grip choices have dedicated media here and the existing wideNeutral row has been replaced. Of the original 59 missing dedicated grip choices, 49 remain. Check the other 18 originally illustrated choices individually. Preserve unrelated hardware, straps and historical IDs. No deployment or release is part of this review.

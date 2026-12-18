# Phone review · Lat Pulldown

The source for the checks is Preview [a05c48a4](https://github.com/roguelineageaccmanager/gymapptest2-preview/tree/a05c48a487dc95dd95748c981be75447885d12aa), version 5.5.2. The lab works outside every production artwork path. There is no service-worker, manifest, version, account or catalog change. The interactive copy uses the current palette outline defaults and the isolated screenshot test invokes the app's own theme function.

## What the app actually selects

I parsed the `references` script in [machine-types.html](../../machine-types.html), passed those records to [buildBriefs](../../docs/exercise-art/briefs.js) and compared the result with `CATALOG.filter(isSelectableGuideExercise)`. I counted distinct file paths as well as option uses. The earlier CSVs under `docs/exercise-art` describe a different snapshot.

| Main inventory | Result |
| --- | ---: |
| Stored catalog records | 1,139 |
| Selectable exercise IDs and [catalog audit rows](../../docs/equipment-review/catalog-audit.csv) | 1,127 |
| Grip option uses, counting shortcuts | 87 |
| Distinct grip start paths and close-up paths | 78 each |
| Distinct foot placements | 15 |
| New-menu attachment IDs | 18 |
| Exercise and attachment combinations, counting shortcut rows once per attachment | 253 |
| Distinct model codes | 96 |
| Records with direct image URLs | 82 |
| Cardio references | 24, including 10 in Other cardio |
| Timed treadmill modes | 19 |
| Briefs flagged `needsStation` | 29 |
| Distinct local media paths in the briefs | 4,260, all present |

The missing-reference count comes from the brief's rule for machine entries without a matching station. A fallback match or an existing file cannot establish real-world correctness. For example, the MNLC record describes a side stack. See the [manufacturer geometry review](machine.md) for the correction. The single-arm, lever and full-range versions retain separate exercise identities.

The [setup menu](../../js/domain/attachments.js) and [guide lookup](../../js/domain/guide-media.js) agree for the eight bilateral setups. The historical held-image index knows 33 pulldown attachment keys. The new bilateral picker exposes these six.

| Attachment ID | Available grip IDs | Media used here |
| --- | --- | --- |
| `latbar` | `overhand`, `wide`, `underhand` | Proposed bar and three grips, with an original-art toggle |
| `neutralhandle` | Fixed | Existing close neutral |
| `ergowideover` | Fixed | Existing wide overhand |
| `mediumhandle` | Fixed | Existing medium neutral |
| `widehandle` | Fixed | Existing wide neutral |
| `vbar` | Fixed | Existing close V-bar |

Only the regular wide lat bar has new drawings. The other five previews retain the app's original art. The separate one-arm menu combines `handle` and `softhandle` and has no grip question. Wide-Grip Lat Pulldown, Underhand Lat Pulldown and V-Bar Pulldown are named shortcuts saving under Lat Pulldown. None is a new ID.

## Why the viewport matters

[Exercise picker](../../js/ui/exercise-picker.js) uses `setupArtwork` to load a selected full preview, four visible attachment choices and three selectors. The app already adjusts the grid to three columns. At a 390 px viewport, the existing hand-detail rule centers a 90 px square inside a **90 × 54 px window** and hides the overflow. The square loses 18 CSS pixels on each vertical edge, even if these are transparent in older art. The lab changes only the grip tile. The entire source square fits a 78–96 px square, preserving hand separation, camera scale and the clip. At 320 px a stable two-line label area accommodates bold “Wide overhand.”

The [guide canvas](../../js/ui/exercise-guide.js) only tints local square images up to 480 px. It derives tone from red, mixes in the accent and brightens edges against a dark background. It retains alpha, trims empty space on setup previews and thumbnails and leaves grip details and paired guide pictures at their source framing. High-resolution masters stay in the review viewer. Within the app, `-1` and `-2` are the paired poses, `-p` is the configured thumbnail and `-t` is the grip detail. With no grip, the base and held media follow different naming and fallback rules. A future integration needs an explicit decision about the shared default thumbnail and the bar-only guide, as well as the grip-specific assets.

## Local review and repeatable browser checks

Open the [review](../review/index.html) through the loopback server. The phone copy loads the existing app styles, focus map, labels and `wireGuideArt` in a same-origin frame. Picker shows the single scoped search result. Setup shows the six compatible attachments and the three positions on the lat bar. Guide opens the pose pair and enlarges either picture. Confirm exercise previews the guide, without writing a workout. “Original art” and “App crop” can be changed independently. Direct file viewing keeps unprocessed colours and text-only muscle labels because browsers limit local modules and canvas reads.

From the checkout root, with the lab's Playwright dependency and Chromium or Chrome available, run

```powershell
node artwork-lab/renderer/check-phone.mjs
```

Pass `--original` for the baseline alone. The headless check loads the actual [picker](../../js/ui/exercise-picker.js), [guide](../../js/ui/exercise-guide.js), sheet, CSS, fonts, focus panel and theme engine in an isolated browser context with a blank surrounding page. Browser requests are fulfilled from this checkout. Only the bilateral thumbnail and configured bar-asset responses change inside that session. The scoped grip CSS is enabled after the original crop comparison. There are no live app requests or saved accounts.

The [captures](../comparisons/mobile/) use simulated touch screens at 2× device pixel ratio, saved at CSS pixel size and 780 px height. The matrix exercises 320, 360, 375, 390, 412 and 430 px across Graphite, Ultra White, Ultra White Glass and a custom teal palette. Every grip is selected in every combination. Checks cover all eight tinted images, the live attachment and grip, the three choices, row visibility, horizontal overflow, minimum hit area and clipped source coverage. The browser numbers do not establish whether small hand rotations are visually obvious. These are desktop Chrome mobile emulations, without Android or iOS device validation.

## Result

The [measurements](../comparisons/mobile/measurements.json) cover 76 states. All 72 width, theme and grip combinations at 60° kept the three cards visible, retained all eight tinted canvases and passed the layout checks. The browser also measured the original, the proposed 60° drawings through the original crop and the alternate 45° and 75° views at 390 px. Measurements wait for finite CSS transitions before sampling. The proposed viewport clipped no painted samples at any tested angle. At 390 px the old crop hides 62, 48 and 63 source samples respectively in the three 60° images, counting samples with alpha of at least 32 out of 255. The original drawings lose only transparent margin.

| Phone width in CSS pixels | Visible grip square | Shortest button dimension |
| ---: | ---: | ---: |
| 320 | 78 | 84 |
| 360 | 90 | 96 |
| 375 | 95 | 101 |
| 390 | 96 | 105 |
| 412 | 96 | 112 |
| 430 | 96 | 117 |

I reviewed the four theme captures at each width, [the picker](../comparisons/mobile/390-variants.png), [guide](../comparisons/mobile/390-guide.png), [old drawings](../comparisons/mobile/390-original.png) and [old crop](../comparisons/mobile/390-crop.png). I favor [60°](../comparisons/mobile/390-dark.png) because the width relative to the shoulders and the elbow path both read well. At [45°](../comparisons/mobile/390-angle45.png) the arms fill more of the tile. At [75°](../comparisons/mobile/390-angle75.png) the foreshortening leaves too little upper back.

The weak point remains palm direction. In [the smallest light preview](../comparisons/mobile/320-light.png), each hand spans about five CSS pixels and the forearm contours are faint. The underhand tile is distinguishable by its closer spacing and tucked elbows, but a viewer cannot reliably read the thumb direction alone. Keep visible labels and a larger inspection view. The whole-machine preview also compresses the far leg and the hand beside the shoulder at the finish. Inspect those contacts at full size before accepting the camera.

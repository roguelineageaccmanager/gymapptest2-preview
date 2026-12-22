# Gym Tracker · Gym essentials

Open **review.html** for the searchable offline gallery. Select a group or enter a name, use the arrows to compare movements and tap either illustration to enlarge it. **overview.png** shows the seven new exercises alongside the parallel-bar dip.

## What made the cut

The starting assignment contains 393 IDs. Removing the shared Pendulum Squat leaves 392 IDs and 393 setups. This selection includes 38 IDs and keeps every other exercise out of the gallery and WebP set. Earlier studies are still available in the separate working checkout.

| Group | Included | Examples |
| --- | ---: | --- |
| Push | 6 | Push-up, dips, overhead triceps extension |
| Pull | 7 | Pull-up, chin-up, inverted row |
| Core | 10 | Plank, crunches, hanging knee raise, ab wheel rollout |
| Legs and back | 7 | Glute bridge, single-leg hip thrust, heels-elevated goblet squat |
| Shoulders | 2 | Band pull apart, lateral raise with bands |
| Carry and conditioning | 6 | Farmer carry, burpee, jump rope |

**priorities.csv** gives the canonical ID, category, reason and any blocker for all 392. The 41 reserves cover useful variations and accessories. The 313 parked entries include specialist events, repeated variations, mobility work and drills. The tiers apply only to this illustration project. No catalog, picker or user history changed.

The shortlist favors familiar movements, different loading or support needs, and broad coverage with limited equipment. Thirty-two selected IDs appear in the app’s base catalog. All 38 appear in guide searches by canonical ID. The picker uses personal history and favorites. Its eight fixed suggestions are outside this assignment. There were no aggregate Gym Tracker usage counts in the material reviewed.

I used [Everfit’s 2026 activity report](https://blog.everfit.io/most-popular-exercises-habits) to check the emphasis on push-ups, crunches, pull-ups, chin-ups and sit-ups. Its logs describe a different user population. The other selections reflect editorial judgment. Each name and equipment label stays attached to its own ID, including generic labels such as “other”.

## Equipment and visual review

The unbranded equipment uses the [Technogym PG04 adjustable bench](https://www.technogym.com/en-US/product/adjustable-bench_PG04.html), [PG05 lower back bench](https://www.technogym.com/en-INT/product/lower-back-bench_PG05.html), [PG10 half rack](https://www.technogym.com/en-US/product/olympic-half-rack_PG10.html), [PA11 dip station](https://www.technogym.com/en-RO/product/leg-raise-dip_PA11.html) and [multi-sided plyo box](https://www.technogym.com/en-US/product/multi-sided-plyo-box_A0001693.html) as shape references. Contact heights and mounting details are illustrative. The original guide pair supplies the straight barbell, kettlebell and heel wedges where written steps are absent. The floor and rope scenes use only the equipment they require.

Plank and Dead Hang are static holds. Their matched frames repeat intentionally. The jump rope and the starting lateral-raise band are faint at 48 px on dark backgrounds. The far hand in the hip thrust is hidden by the torso. The near forearm overlaps the shin in the single-leg deadlift finish. Per-record review notes are in the gallery and manifest.

There are no unresolved setup blockers among these 38. Sixteen excluded records have conflicts or a variant limitation in the CSV. Two reserves worth clarifying first are Captain’s Chair Knee Raise (bent knees in the supplied pair, straight legs in the written steps) and Nordic Hamstring Curl (floor restraint in the supplied pair, machine seat in the guide).

## Files and tests

- **manifest.json** is the delivery list. Paths are relative to artwork-lab. Each key combines ID, attachment and position. Both poses are 480 px square, and each thumbnail is 160 px square. All are lossless WebPs with alpha.
- **groups-01.png** through **groups-08.png** show five positions per exercise. Their matching **-phones.png** sheets show Light at 320 px, Dark at 375 px and Glass at 430 px with 48 px previews.
- Each family folder here contains a selected checkpoint and numerical checks. The app guide was checked locally at 320, 360, 375, 390, 412 and 430 px in each theme. The gallery backgrounds are illustrative. The phone sheets use the app styling.
- **tests.json** records ownership, paths, alpha, margins, camera and the kit comparison. **reproduction.json** records an independent render of each delivered file. **gallery-test.json** records offline gallery checks.
- Source modules preserve their original family definitions and helper imports. Only IDs in the manifest are delivered as artwork. To reproduce only these 38, use the focused command below. Running whole family modules can also draw out-of-scope variants.

## Reproduce the selected images

Use a separate checkout of Gym Tracker Preview at `5d4e39972eea96ed6ef9597711c43773b9befb84` with the supplied artwork-lab overlay, Node 24 and the supplied lockfile. Add the bundled artwork-lab files. Set the environment variable `AGENT3_ASSIGNMENTS` to the original agent-3-assignments.json path. From the checkout root, run the following commands. The first is only necessary if dependencies are missing.

```powershell
npm --prefix artwork-lab ci
node artwork-lab/library/agent3-reference.mjs
node artwork-lab/library/agent3-check.mjs
node artwork-lab/library/agent3-gallery-test.mjs
```

The check re-renders in memory with the same CPU Ink renderer, camera, scale and antialiasing and compares the SHA-256 of every output. The original study reproduced byte-for-byte, with zero differing color channels in the unobstructed contact-sheet crop. No shared generator or app assets are included.

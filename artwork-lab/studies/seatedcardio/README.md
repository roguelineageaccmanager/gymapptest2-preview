# Seated cardio checkpoint

The two bindings match Agent 1 base exercises and the reference records for other gyms. Both use a fixed cushioned seat, inclined back support, moving handles and two foot platforms.

| Exercise ID | Station | Variant | Illustrated motion |
| --- | --- | --- | --- |
| `recumbent elliptical` | OTHER-SEATED-ELLIPTICAL | `xride` | Inclined oval, changing foot pitch and low rocker pivots |
| `recumbent stepper` | OTHER-SEATED-STEPPER | `t4r` | Straight 210 mm stroke, constant platform angle and front pivots |

## Sources and interpretation

* The [Octane xRide xR6x](https://shop.octanefitness.com/products/recumbent-ellipticals/xride-xr6x/) has a nominal footprint of 89 × 181 cm. The [manufacturer's overview drawing on PDF page 5](https://octanefitness.com/app/uploads/sites/3/2023/12/XR6-X-OPERATIONS-MANUAL-AND-CONSOLE-INFORMATION.pdf#page=5) informed the foot plates, multi-position handles, front housing, console and inclined seat carrier. The brief establishes an oval path and alternating handles. Its dimensions and the opposite arm phase are illustration choices.
* The brief points to [NuStep's cross-trainer range](https://www.nustep.com/cross-trainer-comparison/). The [T4r manual, pages 8, 11 and 22](https://www.nustep.com/wp-content/uploads/2023/08/45500-User-Manual-T4r-English-REV-J.pdf#page=8) shows the arm adjustments, curved front support, side profile, contralateral action and maximum 22 cm stroke. This model illustrates the generic station in the brief.
* Both models use estimated dimensions for fittings and rocker travel. Pedal supports entering the housings are simplified. The concealed drivetrains are omitted. The arms overlap slightly in the stepper finish view. The camera keeps both hands and the pedal travel visible. No reference photos are distributed.

## Checks and reproducibility

Run `node artwork-lab/studies/build.mjs seatedcardio` followed by `node artwork-lab/studies/cycles/review.mjs seatedcardio` from the repository root. Machine-readable evidence and the two visual checks are in `artwork-lab/comparisons/seatedcardio/`.

* `views.json` records 402 samples across the two rendered half cycles. Checks include frame invariance, seat position, grip axes, all ten finger contacts at each endpoint, limb lengths, joint limits, heel and toe contact, contralateral phases, trajectory shape and continuity. The largest numerical residual was under 0.001. The nominal cushion overlap stayed under 7 mm during an additional 13-position inspection per machine.
* The extra clearance check found at least 16 mm between the xRide hub outline and the sampled lower leg and platform vertices. The loop grips were narrowed to clear the knee.
* `quality.json` records four 1536 px masters, four 480 px poses and two 160 px thumbnails. All ten transparent files had the requested dimensions, clear margins, antialiasing and distinct decoded pixels.
* `sheet.png` and `sizes.png` were reviewed at full sheet size and reductions down to 48 px. Scoped ESLint passed. All files remain in the artwork lab.

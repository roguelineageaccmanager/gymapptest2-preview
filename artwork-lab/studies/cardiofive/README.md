# Other-gym cardio stations

Each row in `bindings.json` is an Agent 1 base ID. These five generic categories use the equipment referenced by the exercise briefs. The dimensions of fittings, the arm travel and the drive linkages are estimates for these original illustrations.

| Exercise ID | Source and visual decisions |
| --- | --- |
| `arc trainer` | [Life Fitness Total Body Arc Trainer](https://www.lifefitness.com/en-us/catalog/cardio/arc-trainers/total-body-arc-trainer) with a 919 mm suspended rocker and 850 mm connecting rod. [Life Fitness describes the same-side handle and foot motion.](https://support.lifefitness.com/hc/en-us/articles/360036927034-Life-Fitness-Cybex-Arc-Trainer-Handle-and-pedal-movement) |
| `lateral elliptical` | [Octane LateralX](https://octanefitness.com/products/lateral-ellipticals/lateralx/) and its [product profile](https://shop.truefitness.com/wp-content/uploads/sites/2/2024/10/LateralX_V2-1.pdf). Rear view shows the side-to-side stroke, level changes and moving handles. |
| `continuous rope pull` | The [Ropeflex RX2100](https://www.ropeflex.com/shop/rx2100-classic-63/document/547#page=1) illustrates the generic rope station. A high rack mount carries a continuous loop, with the upper and lower grasps exchanging places. |
| `inclined ladder climber` | [StairMaster Jacobs Ladder X](https://www.balancefitout.com/products/stairmaster-jacobs-ladder-jlx) and [technical sheet](https://fitlineequipment.com/wp-content/uploads/2023/07/StairMaster-JLX-Jacobs-Ladder-X.pdf). The 40° ladder has 2-inch rungs and a waist tether. The grip opens for the wider rung. |
| `vertical climber` | [TSA VersaClimber](https://versaclimber.com/product/tsa-versaclimber/) with [contralateral motion](https://versaclimber.com/wp-content/uploads/2024/09/TSM_Manual_Sept_2024.pdf#page=26). The alternating pedals and grips slide along a near-vertical mast. |

Only the two endpoint poses are intended for display. The intermediate motion samples check limb geometry, continuity and reach. Rope and ladder contacts are inspected at the posed endpoints because one hand releases during the transition. In these views some far-side handles and lower legs are partly hidden by the machine or the athlete.

Rebuild with `node artwork-lab/studies/build.mjs cardiofive` and run `node artwork-lab/studies/cycles/review.mjs cardiofive`. The two sheets and machine-readable checks are under `artwork-lab/comparisons/cardiofive/`.

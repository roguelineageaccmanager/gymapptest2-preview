# MNWP · seated cable row

[All eight setups](../../comparisons/mnwp/sheet.png) · [Measured travel and frames](../../comparisons/mnwp/views.json) · [Source IDs](bindings.json)

## Station

The [Technogym Selection 900 Pulley](https://www.technogym.com/en-INT/product/selection-900-pulley_MNWP.html) and [Selection catalogue, printed page 34](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=FED0A3EF-1AB0-40AC-860C-AEE74F6EA9B3#page=36) give an envelope of 1,802 × 1,360 × 1,800 mm. The console is optional. The model omits the screen and logos. The [supplied photograph](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dwb86095e2/product/MNWP/selection_900_pulley_related.jpg) and [second product view](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw58d79042/product/MNWP/packshot_1_1_white.jpg) show the same angle. The split bench, side stack, two lower footplates, upper cradle and central low outlet follow those images.

The athlete faces +Y with the stack to the right. The illustrated 450 mm bench, 67 mm pitch radius at the low sheave, 1:1 transmission and concealed bends are estimates. The upper panel leaves an open centre slot for the cable. Heel and toe regions contact the two lower inclined plates. The real transmission ratio, detents and stop positions are unverified.

## Variations and camera

- Three parallel attachments reuse the MNLC bridges with unchanged sleeve length and diameter. The two straight-bar grips share one shaft and the same contacts. The underhand pull tucks the elbows. The rope has equal braided tails and two stops. Compare the [commercial 710 mm rope](https://originfitness.com/products/tricep-rope).
- The left hand rotates from overhand to neutral for the D and webbing handles. The free right hand rests on the modelled thigh, with finger height taken from its surface. The two base review images use the first listed setups, close neutral and moulded D-handle.
- The front three-quarter view uses yaw −126° and elevation 27°. The 80° overhead detail shows both hands at 13% travel. The upper guard hides part of the outlet in the full view. At 48 px, use the larger detail to read palm orientation or distinguish the two one-arm materials.

## Reproduce

Run `node artwork-lab/studies/build.mjs mnwp` from the repository root. Across 808 sampled positions, the minimum guarded cable margin was 12.59 mm, maximum wrist bend 24.5° and maximum sampled route-length change below 0.007 mm. The audit checks tangency, load direction, limb lengths, elbow continuity, hand contacts, equal rope tails, shoe-to-plate clearance, seam positions and ten digits. The mesh checks run at both endpoints and the detail time. These checks cover illustration geometry, with no certification of individual tissue contact or physical-machine limits. Inspected full-size crops, the sheet and 480, 192, 96, 64 and 48 px reductions. All 32 transparent WebPs and 24 masters passed size and edge checks.

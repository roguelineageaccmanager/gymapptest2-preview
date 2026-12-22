# MNDC Selection Multi Hip

[Pose sheet](../../comparisons/mndc/sheet.png) · [Motion and file manifest](../../comparisons/mndc/views.json) · [Bindings](bindings.json)

[Technogym](https://www.technogym.com/en-US/product/selection-700-multi-hip_MNDC.html) · [Selection catalog](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=FED0A3EF-1AB0-40AC-860C-AEE74F6EA9B3#page=87) · [Planning archive](https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263)

All four exercises use a fixed camera, platform, covered tower and side rails. The manufacturer planning geometry informed the 177 mm deck, 1,377 mm rails, 1,060 mm handle spacing and 65 mm roller radius. The hip pivot is set to the figure's standing height. The arm length, ranges, pin and stack movement illustrate one adjustment.

| Movement | Stance | Working leg | Roller surface |
| --- | --- | --- | --- |
| Abduction | Facing tower | Right | Outer thigh, opening 7° to 41° |
| Adduction | Facing tower | Right | Inner thigh, closing 41° to 16° |
| Extension | Facing left rail | Right | Posterior thigh, 5° forward to 23° back |
| Flexion | Facing right rail | Left | Anterior thigh, 1° to 61° forward |

The 16° adduction endpoint preserves space for the roller between the legs. A tapered-thigh tangent sets roller contact throughout each motion. Tests cover 404 motion samples and 20 mesh poses, including two grips, all fingers, stable planted shoe, moving shoe lift, contact and clearance from the supporting thigh. Twelve transparent exports and eight 1536 px masters passed size, alpha and duplicate checks with a three-pixel minimum border. Inspected full pairs and 192, 96, 64 and 48 px samples. Rebuild with `node artwork-lab/studies/build.mjs mndc`.

# Pure Strength MG50 lever leg press

[Review sheet](../../comparisons/mg50/sheet.png) · [Contacts and motion data](../../comparisons/mg50/views.json) · [Catalog bindings](bindings.json)

The plate-loaded leg press has five two-leg stances and a separate single-leg exercise. Its default and its standard option use one drawing. The named narrow and wide exercises point to their corresponding full pairs. The single-leg study has no selectable foot position.

## Reference and geometry

[Technogym station](https://www.technogym.com/en-INT/product/pure-strength-leg-press_MG50.html) · [Manufacturer photo](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dwc1fa9f19/product/MG50/pure-strength-leg-press_MG50_gallery01.jpg) · [Pure planning archive](https://www.technogym.com/marketing-support/download/AB506ADD-F3F7-4902-BC77-83BA3423AAAA) · [Model-specific description of the center rest, linkage and rotary load](https://blazepath.sg/equipment/technogym-pure-strength-leg-press/)

The station photo and the preview of the manufacturer's Leg Press Pure 3D drawing show a reclined bench, a low central rest, twin pivot arms and a high split platform. The product photo adds rear storage horns, which are included in these illustrations. The original drawing uses a parallel four-bar approximation. Both 450 mm load plates swing around a fixed axis. The other pair stays parked under the backrest. The 680 × 500 mm board holds its angle and the seat stays in place. The exact bar spacing, footboard inclination through the stroke, machine stops and support dimensions need physical verification.

Every setup uses 434 and 435 mm leg segments and a working knee bend from 88° to 19°. The left shoe stays on the lower rest during the right-leg press. The near disc partially obscures this shoe during extension. The five details share a single lever position and projection. The stance changes the paired full poses as well as the detail. The geometry check covers 606 continuous-motion samples and 18 rendered models. It checks lever radii, disc diameter, grip and finger contact, both shoes and fixed structure. The tightest working-sole clearance is 34.8 mm. These measurements describe the illustration.

Rebuild with `node artwork-lab/studies/build.mjs mg50` from the repository root. Add `--draft` to render only a quick sheet in the cache.

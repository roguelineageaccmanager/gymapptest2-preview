# Selection 700 MNAC leg press

[Review sheet](../../comparisons/mnac/sheet.png) · [Contacts and motion data](../../comparisons/mnac/views.json) · [Catalog bindings](bindings.json)

The stack leg press defaults to the standard stance. Its other options are narrow, wide, high and low. The single-leg press uses its own pair and thumbnail.

## Reference and geometry

[Technogym station](https://www.technogym.com/en-INT/product/selection-700-leg-press_MNAC.html) · [Manufacturer photo](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dwe74ed273/product/MNAC/selection_700_leg_press_related_2.jpg) · [Selection planning archive](https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263) · [Selection catalog](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=FED0A3EF-1AB0-40AC-860C-AEE74F6EA9B3#page=87)

The front, side and top projections of the archive's Leg Press Selection 700 IFC guided the foot support, enclosure, three-part back support, entry handle and seat carriage. Its SHA-256 is `1e13835b11df047190bcdc102f5261955f80027ebe6dd29322866f8edf20bfb3`. The catalog mentions 20° rails. The product photo and planning points show a shallower incline, approximately 8°, used here. Confirm the installed version before treating the rail angle as an exact specification. Only the exposed cable span under the rails is modeled. The concealed redirects and reduction ratio are approximations.

The seat, three back cushions, grips and athlete slide together on twin rails. The ridged 580 × 610 mm support stays fixed. The supported heel of the resting leg remains on the low step as the seat moves away and its toes lift. The working knee ranges from 88° to 19°. The five details share a 45° camera at 76 percent of the individual stroke, revealing both shoes on the fixed board. The tower partly overlaps the head and the far hand is largely hidden from this rear angle.

Checks span 606 motion samples and 18 rendered models including limb lengths, grip contacts, travel along the guides, fixed structure, foot support and the resting heel. The narrowest working-sole clearance is 25.1 mm. Values describe the study, with individual settings and physical stops still unverified.

Rebuild with `node artwork-lab/studies/build.mjs mnac` from the repository root. Add `--draft` for the cache-only study.

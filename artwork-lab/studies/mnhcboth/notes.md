# Machine Low Row · bilateral MNHC

[Pose sheet](../../comparisons/mnhcboth/sheet.png) · [Measurements](../../comparisons/mnhcboth/views.json) · [Binding](bindings.json) · [Single-arm geometry and source review](../mnhc/notes.md) · [Technogym](https://www.technogym.com/en-INT/product/selection-700-low-row_MNHC.html)

This separate study uses the reviewed MNHC station, seat, pegs, sloping handles and chest pad. The two independent levers move symmetrically. Both hands pull toward the lower ribs and the central brace stays empty. The base `machine low row` ID alone is assigned. The source views do not establish separate inner and outer grip pairs, so Close and Wide remain unassigned.

Modelled stack rise is half the combined extension of both working spans relative to the two parked levers. The selected load rises 314.24 mm between the illustrated endpoints. Internal redirects and travel are estimates. The checks cover 101 motion samples and five hand-contact meshes, with 1.74 mm chest compression, 93.55 mm minimum sampled finger clearance to the brace and under 0.016 mm cable length variation. The front oblique view separates both grips. The overhead inset shows the empty brace.

All four exports and three masters passed dimensions, transparency, duplicate and edge checks with at least three transparent pixels on every side. Reviewed the full pair, inset and reductions down to 48 px. The near upright partly obscures one foot in projection. Rebuild with `node artwork-lab/studies/build.mjs mnhcboth`.

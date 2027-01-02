# Selection 700 MNJC leg extension

[Pose sheet](../../comparisons/mnjc/sheet.png) · [Motion audit](../../comparisons/mnjc/views.json) · [Catalog bindings](bindings.json)

[Technogym MNJC](https://www.technogym.com/en-INT/product/selection-700-leg-extension_MNJC.html) · [Product photo](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw4d3f1b94/product/MNJC/selection_700_leg_extension_related_2.jpg) · [Planning archive](https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263) · [Selection catalog](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=FED0A3EF-1AB0-40AC-860C-AEE74F6EA9B3#page=85)

The archive's Leg Extension Selection 700 IFC (SHA-256 `74e81d773638e2871231d50c5439be746f5beed446f8c3cb248a856daaa3a584`) guided the 752 mm pivot height, inclined seat support, enclosed side tower and roller. The illustration uses a fixed axis through both knees. The roller travels below the front of the shins, contacting the lower legs about 103 mm above the ankle centers. The resting left leg remains behind the pad on the single-leg option, supported by the same thigh cushion. The camera leaves some overlap between the shins and the front pad. The exposed drive span is schematic. The hidden return, load ratio and physical machine stops are unverified.

The default leg-extension ID uses the standalone MNJC reference. Its alternative MNMC dual station remains a separate hardware study. There are no grip selectors on these exercises. The geometry audit checks 202 trajectory samples and ten mesh poses including actual shin contact, more than 26 mm of shoe clearance, fixed supports, both grip contacts and both knee centers.

Rebuild with `node artwork-lab/studies/build.mjs mnjc` from the repository root.

# MG65 plate-loaded leg extension

[Pose sheet](../../comparisons/mg65/sheet.png) · [Motion audit](../../comparisons/mg65/views.json) · [Catalog bindings](bindings.json)

[Technogym MG65](https://www.technogym.com/en-US/product/pure-strength-leg-extension_MG65.html) · [Product photo](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dweaa271d0/product/MG65/pure-strength-leg-extension_MG65_gallery01.jpg) · [Pure planning archive](https://www.technogym.com/marketing-support/download/AB506ADD-F3F7-4902-BC77-83BA3423AAAA)

The Black+Yellow group planning model supplied a 747 mm pivot height, a 170 mm diameter shin pad and 400 mm plate outlines. The near rear plate stays on its storage horn. The far front horn swings with the roller and loaded lever. The cam shape, upholstery and grip offsets are simplified, and the backrest and roller positions are set for this illustrated athlete.

Both exercises keep the knee on the pivot axis, moving from 90° to 11° of flexion. In the single-leg version the left leg stays relaxed just behind the pad, with the thigh supported. The three-quarter side view exposes both shoes and the load horn. The roller naturally hides part of each shin. No selectable grip was added. The audit checks 202 trajectory samples and ten mesh poses. It compares actual shin vertices with the roller, maintains at least 25 mm between it and the shoes, and tests both hands, limb lengths, the disc radius and fixed surfaces. Machine stops and physical pad compression are unverified.

Rebuild from the repository root with `node artwork-lab/studies/build.mjs mg65`.

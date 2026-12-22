# MQ0B · high trolley and pulldown seat

[Close and parallel pulldowns](../../comparisons/mq0b/sheet.png) · [Setup map](bindings.json) · [Cable checks](../../comparisons/mq0b/views.json)

The [Technogym Adjustable Pulley](https://www.technogym.com/en-INT/product/adjustable-pulley_MQ0B.html), [dimensioned catalogue and plan, printed page 165](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=F86AEAE5-E141-4282-8645-1EFED4C844F4#page=167) and [brief photograph](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw169d2505/product/MQ0B/MQ0B_gallery01.jpg) show the upper roller pair, travelling outlet, vertical column, rear stack and two extended feet. Nominal envelope 805 × 749 × 2,410 mm. The user requested an enclosed tower. The drawing keeps the selector slit and covers the exposed plates in the photo.

Both close-grip exercise IDs explicitly require a padded restraint. The station has no built-in bench. The scene pairs the column with a **separate padded seat**, using the approved MNLC roller and seated body geometry with an independent base. The arrangement is a drawing assumption. The manufacturer has not established compatibility. A [removable seat on a cable tower](https://www.roguefitness.com/rogue-ctm-1-functional-trainer) is a construction reference only. The neutral-grip setup uses the same support.

## Reuse the column

- All coordinates are millimetres. Place the athlete looking toward +Y. Call `outlet(y, height)` for the centre of the paired rollers on X = 0. Keep the chosen height constant through each repetition.
- Call `hardware(model, outlet, attachmentId, center, up, right, options)` to draw the attachment, or pass null for a kinematic solve. Its returned contacts define the hands. The rigid eye follows the handle and the swivel follows the free cable. Call `machine(model, parts.run)` to draw the housing, carriage and entire cable path.
- The upper and lower guide rollers share a cable passage. The cable enters from above, uses the upper roller and continues around the lower one for a downward pull. The return through a bottom wheel and two header wheels reaches an illustrated moving sheave on the stack. Its two legs shorten together. Plate travel uses half the change in free span plus wrap. Hidden routing, the 2:1 model, trolley detents and real stops are unverified engineering estimates.

Run `node artwork-lab/studies/build.mjs mq0b` from the repository root. Four scenes cover seven configured IDs and three base preview rows. Tests cover 404 positions and the two endpoint and detail meshes. All 16 exports and 12 masters passed dimensions, alpha and edge checks. The rear view hides the far foot and can obscure the far hand at a close finish. Compare the centred overhead detail for the actual hand spacing.

# Lat Machine MNLC · mechanical reference

The [reference inventory](../../machine-types.html) correctly identifies the Selection 700 Lat Machine and removable full bar. Its note places the stack at the side. The manufacturer's model puts the stack, two pulleys, attachment eye, seat and lower spine on **one centre plane**. The athlete faces the tower. Feet rest on the floor on either side of the spine. There is no separate footplate or chest support.

## Evidence

* [US product page](https://www.technogym.com/en-US/product/selection-700-lat-machine_MNLC.html), [international listing](https://www.technogym.com/en-INT/product/selection-700-lat-machine_MNLC.html), [Selection catalogue, printed page 81](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=FED0A3EF-1AB0-40AC-860C-AEE74F6EA9B3#page=83) and [Selection 700 service guide, revision 2, page 27](https://www.manualslib.com/manual/3564752/Technogym-Selection-700.html?page=27) agree on the metric envelope of **1,243 × 1,201 × 2,280 mm** in length, width and height. The standard and larger stacks are 90 and 130 kg. The marketing pages mix incompatible metric and imperial conversions. Use the metric values.
* I inspected the [supplied photograph at 1,000 px](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw59a92b75/product/MNLC/selection_700_lat_machine_related_2.jpg) and [second product image at 1,100 px](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw2dd28d23/product/MNLC/packshot_1_1_white.jpg). Both use the same angle. The tall shroud has a narrow pin slot and a smaller rounded cap. The bowed uprights carry a forward-swept hoop. The exposed pulley sits above this hoop on cheek plates. A stop and clip connect the centre of the shaped bar to the cable.
* The product page links the [manufacturer's Selection 700 drawing archive](https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263). Inside `BIM/Lat Machine Selection 700.zip` I read `Lat Machine Selection 700.ifc` and the machine's exercise placard. I inspected the IFC from the front, back, side and an oblique angle, including the cable and pulleys behind the covers. Local reference files stay in the ignored `references/private/machine/` folder. No vendor geometry or photography is part of the exercise artwork.
* The [placard QR](https://s.technogym.com/sel/lat_machine) redirected to a Technogym app invitation. A [reseller video](https://www.youtube.com/watch?v=g6UVtPgi8IA) surfaced in the search but could not be verified. For the movement, see the independent [pose and hand references](anatomy.md). Those images do not establish this machine's dimensions.

### Service guide cross-check · 18 December 2026

The **Selection 700 Technical Service Guide**, revision 2, supplies three additional views of the MNLC. The [front photograph, figure 46](https://www.easymanua.ls/technogym/selection-700/manual?p=52) aligns the seat and bar eye with the covered tower. The [routing diagram, figure 67](https://www.easymanua.ls/technogym/selection-700/manual?p=68) shows the cable rising from the stack, crossing two fixed upper pulleys and dropping to the stop and clip. The model coordinates and tangent measurements below come from the planning file.

The [front and side drawings, figure 24 at the top of page 28](https://www.easymanua.ls/technogym/selection-700/manual?p=28) dimension the bar at 1,201 mm across the tips. The handoff at `5d4e3997` measures 1,205.04 mm across the outside vertices of the bar caps in all six endpoints and all three grip studies. The centre-to-centre contact distances are 608, 962 and 448 mm. The illustrated station measures 1,221 × 1,205 × 2,275 mm overall, compared with 1,243 × 1,201 × 2,280 mm in the drawing. The study also uses level rollers where the front drawing shows a slight tilt. The user approved this visual treatment. These small geometric differences remain documented. Exact roller detents and exact-model demonstration footage remain unverified.

## Measured landmarks for the illustration

These are approximate reference measurements from the visual planning model. The lab can simplify them. They are unsuitable for fabrication. The IFC length unit is mm. I grouped surface loops by shared coordinates, measured the extrema of each connected component and inspected sections through the bar and sheaves. For reproducibility, the IFC SHA-256 is `2bf978213fa6021cfe068c12a8f26739ad22052f1f339a09401a45f71716bb46`.

The table uses **lateral x**, **depth d toward the tower** and **height h above the floor**. The origin lies on the floor under the hanging cable. In the IFC's local coordinate system use x = X + 35.5, d = Y − 11.6, h = Z, all in mm. The exported bar spans roughly 1,206 mm including rounded cap geometry, within about 0.5% of the catalogue's nominal width.

| Component | Approximate reference geometry, mm |
|---|---|
| Saddle | 252 wide by 456 long. Depth −273 to +183, padded top h 443. A curved tube returns up from the floor at d −356. |
| Restraints | Each pad is about 200 long and 130 in diameter. Centres near x ±175, d 167, h 712 at the model's setting. Slight outward tilt. The post at d 224 has a pin. Select a height that contacts the modelled thighs. The real detent increments are unverified. |
| Base | Centre spine 60 wide × 120 high between the curved seat support and transverse frame. Machine depth −424 to +819. Floor contact at h 0. |
| Stack | Plates approximately 450 wide, centred at d 622. Top near h 807 at rest. The shroud spans 558 across, h 267 to 2,002. A slot about 76 wide reveals the selector. The rounded upper pulley cover is about 298 wide and reaches h 2,275. |
| Outer supports | Tube centres x ±385 at d 589 up to h 1,037. They progressively bow to x ±370 at h 1,493 and ±344 at h 1,808 before curving in at the top. |
| Overhead hoop | Each branch runs from about (±350, 550, 1,710) to (±315, 300, 1,960), curves inward through (±237, 186, 2,074) and joins near (0, 172, 2,090). The pulley housing projects beyond the hoop toward the seat. |
| Pulleys | Tower axis (0, 567, 2,119), effective radius about 55. Outlet axis (0, 56, 2,180), effective radius about 56. Guard diameters exceed these pitch diameters. Cable diameter about 5. |
| Swivel | Bar centre h 1,942 when parked, eye about 53 above the bar centre, clip extends to about +111, cable stop starts near +115. |

### Bar profile

One 33 mm diameter shaft has a shallow central trough, a rise on each side, then long, progressively declining ends. Below are half-profile samples. Mirror x about the eye. Use one fixed profile at all grips. The hand should follow the local shaft tangent, including the shallow slope of the inner gripping area.

| Lateral distance from centre (mm) | 0 | 45 | 177 | 248 | 350 | 414 | 477 | 538 | 597 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Height relative to centre (mm) | 0 | 0 | +34 | +26 | +13 | 0 | −14 | −32 | −51 |

### Travel and mechanical checks

The model's 5 mm cable runs up from the top of the selected plates, wraps the concealed fixed sheave, slopes **up** to the exposed fixed sheave, then descends to one stop, clip and eye. The upper span is nearly tangent to both sheaves. The manufacturer model shows no movable pulley in the stack. This implies **1:1 travel**. A vertical 500 mm pull raises the selected plates 500 mm while the remaining plates stay put. If the attachment swings toward the chest, use the change in the free cable length plus the change in wrap length at the outlet. Do not equate that case with the vertical displacement alone.

Keep the cable continuous at both tangencies. Keep the exposed entry clear of the hoop. Assess the shoulders and rising hand path against the hoop in side view. Inspect toe clearance to the stack and shins against the centre post. Leave the gap between each roller and the seat open except where the thighs pass through it. The covered tower should stay visually quiet, with only the pin or the visible plate group indicating travel. A clean rear three-quarter angle can separate the arms from the tower while retaining enough of the bar width for comparison.

## Independent review of the early prototype

I inspected the early `mid`, `high`, `side`, `front` and `grip60` sheets alongside the [machine](../machines/mnlc.mjs), [bar](../attachments/latbar.mjs) and [poses](../poses/pulldown.mjs).

* **Full view.** The −39° rear view at 20° elevation separates the hanging lead from the right upright better than the −28° view. The seat return, near pad, selector movement and front sheave are legible. Part of the far foot is occluded by the base and the far pad by the athlete. The side view verifies that the shaft passes in front of the head, but shortens its projected span. The front view loses a hand behind the hoop at reach.
* **Grip view.** The 60° sheet retains the centre dip, angled ends, clip, both forearms and shoulders. The width change is clear. Only a short segment of the lead is visible. Use the full view to verify the rest of the cable path.
* **Geometry.** The two sheave axes, bar stations, seat top, width of the covered housing and swept supports agree with the rounded landmarks above. The prototype uses level roller axes at h 660, simplifying the slight cant in the BIM. The shortest sampled distance from a thigh surface vertex to the cylindrical roller was 0.035 mm. The shoe soles reach the floor plane and toes remain clear of the tower.
* **Travel.** I sampled 101 points per grip, including both endpoints. The analytical cable path through the bar centre remained 2,239.106 mm within numerical precision. Both tangent tests were within 0.000001 mm. The selected load rises 607.3 mm for standard, 578.6 mm for wide and 607.0 mm for underhand from the corresponding loaded starts. The length includes a virtual extension through the stop and clip. It is a kinematic check, not a cable replacement specification.
* **Correction flagged.** The early bar code added a short vertical stub from +142 to +160 mm even though the sloping lead already reached the stop at +141 mm along its path. At the finish the centre lines differ by about 6.94 mm there. Remove the vertical stub and let the angled lead enter the stop. The short lead also duplicated part of the full-view cable. Render that section once. At the tested contact-sheet scale the overlap was hard to see.
* **Follow-up.** The renderer now omits the stub and joins the free span to the short lead at a single point. I checked the revised meshes over the same 303 samples. The endpoint ring centres matched to within 0.000001 mm and every sampled vertex on the other end of the lead was inside the stop ellipsoid.

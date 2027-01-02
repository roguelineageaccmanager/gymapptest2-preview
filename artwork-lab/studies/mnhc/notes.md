# Single-Arm Machine Low Row · Selection 700 MNHC

The catalog ID is `single arm machine low row`. Its exercise brief has no selectable grip. `single` names this study only. The right hand pulls the machine's sloping grip. The left stays on the center support while the unused arm remains parked. No accessory, selectable position, console or app file was added.

## Evidence and interpretation

- Technogym's [product specification](https://www.technogym.com/en-INT/product/selection-700-low-row_MNHC.html) gives 1,067 × 1,213 × 1,498 mm, independent arms, a chest pad and a dedicated brace for unilateral exercise. The [supplied photo](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dw6ac78576/product/MNHC/selection_700_low_row_related_2.jpg) and [second product view](https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dwf8259558/product/MNHC/packshot_1_1_white.jpg) show the same angle.
- The Selection 700 Technical Service Guide, rev. 2, shows [front and side dimensions](https://www.easymanua.ls/technogym/selection-700/manual?p=22), [the installed machine](https://www.easymanua.ls/technogym/selection-700/manual?p=48) and [the cable route, fig. 63](https://www.easymanua.ls/technogym/selection-700/manual?p=64). The front drawing shows the wider envelope of the moving arms, about 1,305 mm.
- Inspected front, rear, side and oblique views of `BIM/Low Row Selection 700.zip` in the [manufacturer planning archive](https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263). The IFC SHA-256 is `90501e7df0073e733c08c538d8ca12678c02ebb84f819a3acef36d7faebc38e8`. Source files, photo and inspection views stay in ignored private storage. The illustration uses original swept sections and rounded shapes.

The seated athlete faces +Y, with the enclosed stack on their left. Axle centers are approximately (±395, 595, 131) mm. The axes sweep about 12° away from transverse, so the active contact naturally moves outward as the elbow comes back. The two sloping grips are identical. Each shoe rests across a 48 mm diameter foot rail whose top sits 86 mm above the floor.

The cable starts at the active arm, turns around its fixed upper pulley, travels around the lower guides, rises to the enclosed tower, loops below the moving sheave and returns to the parked arm. Modelled rise equals half the increase in the single working span including the wrap. The concealed redirects are simplified bends. The guide and IFC support this routing, but a real exercise trajectory, exact stops, adjustment detents and load travel were not independently measured.

## View and checks

Both full poses share one orthographic fit at yaw +57°, elevation 19°. The 60° detail looks from +43° at 20% travel. It retains the hands, shoulder girdle, chest pad, brace, carrier and levers. The full view partly obscures the far forearm and parked handle at reach. The detail separates all three grips. At 48 px, use the silhouette for recognition and the larger detail to inspect contact.

Run `node artwork-lab/studies/build.mjs mnhc` from the checkout. The [manifest](../../comparisons/mnhc/views.json) records 101 samples, elbow flexion 18.8–123.4°, maximum modelled wrist deviation 22°, and approximately 1.7 mm chest pad compression. The selected load rises about 157 mm between endpoints. The sampled cable polyline varies by under 0.01 mm. These checks cover geometry and the contact centerlines. They do not prove every finger or concealed component clears every other surface.

Reviewed the full masters, 480 px pair, 288 px detail, 160 px thumbnail and reductions at 192, 96, 64 and 48 px. All four WebPs have partial alpha, clear background and at least three transparent edge pixels.


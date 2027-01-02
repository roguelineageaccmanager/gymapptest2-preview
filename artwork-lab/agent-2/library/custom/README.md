# Gym Tracker Preview · 123 custom studies

Open [index.html](index.html) after extracting the archive. It works offline. Browse one exercise and one exact base setup at a time using the selectors, arrow keys or previous and next buttons. Tap a pose to enlarge it. The half-circle changes the backdrop. Both thumbnail squares display the same 40 px transparent image.

This is the follow-up to the 123 original-only entries in the prior library inventory. Every entry has two custom 3D poses, a contact view, a 160 px full-pose thumbnail and a 40 px PNG. Those 615 images sit alongside 369 unmodified comparisons. The earlier Bench Press, six-study checkpoint and 326-entry inventory remain separate. No app installation, guide rewrite, changed ID, binding, saved weight, device preference, release or production change is included.

## Artwork

| Area | Pairs | Examples |
| --- | ---: | --- |
| Mobility | 39 | [Adductor/Groin](proofs/adductor-groin.png), [Hamstring Stretch](proofs/hamstring-stretch.png) |
| Floor and strength | 33 | [Nordic Hamstring Curl](proofs/nordic-hamstring-curl.png), [Weighted Bench Dip](proofs/weighted-bench-dip.png) |
| Portable equipment | 28 | [Atlas Stones](proofs/atlas-stones.png), [Log Lift](proofs/log-lift.png) |
| Balls and rollers | 23 | [Adductor](proofs/adductor.png), [Foot-SMR](proofs/foot-smr.png) |

The athlete uses the private articulated rig with the frozen white figure, charcoal shorts and ink renderer. Open hands, bare feet for Foot-SMR, second figures, roller profiles, grips and supports use original geometry. A setup and held position remain distinct from a start and finish in 40 entries. These are endpoint illustrations. They do not depict the full sequence of a complex lift or a complete animation.

The frozen studyCamera angles are +65° yaw, +32° elevation and 0° roll for the full images and thumbnails. Both poses and every member of each shared equipment group use common bounds. The shared groups cover the loading platform, 55 cm mobility ball, support post and hanging station. Other exercises have a single base setup. The contact camera stays at +28° yaw, +61° elevation and 0° roll. In 72 detail crops selected mesh groups isolate relevant contact surfaces. The complete figure remains in both full views. No full view changes angle to expose hidden geometry.

## Plates and equipment

The two externally loaded implements in this set are the strongman log and the two-bench belt squat. There is no conventional plate-loaded resistance machine among these 123 IDs. The artwork applies the 20 kg convention to both setups. A [20 kg training plate](https://eleiko.com/en-ca/equipment/plates/weightlifting/3085440-20-eleiko-iwf-weightlifting-training-plate-20-kg) informs the 450 mm diameter, 50 mm width and 50.5 mm bore. The drawings are unbranded. Loads are illustrative.

- [Log Lift](proofs/log-lift.png) uses one disc on each 50 mm sleeve. The inner faces meet the barrel ends and the outer faces meet collars. Both discs touch the ground at pickup. The [strongman log](https://www.roguefitness.com/log-bar) informs the handle and loading layout. The illustrated barrel is a generic size.
- [Weighted Squat](proofs/weighted-squat.png) suspends one vertical disc on a 50 mm pin between two benches. The sampled plate rim clears the floor by 738 mm upright and about 239 mm at depth. Both shoes remain on the pads.
- Weighted Ball Side Bend and Weighted Ball Hyperextension hold a plate near the head. Those are handheld props without an assigned weight. Weighted Bench Dip keeps the guide’s dumbbell across the thighs. The [Technogym roller](https://www.technogym.com/en-GB/product/foam-roller_A0001110.html) and [training ball](https://www.technogym.com/en-AE/product/wellness-ball-training_A0001-FB.html) informed equipment shapes. Contact dimensions are fitted to the figure and do not claim exact measurements of a specific gym.

## Checks and unresolved details

- [Geometry evidence](contacts.json) covers 531 scenes and 588 human poses. The 28 implement studies were checked at the two key poses. The other 95 studies were tested at five phase values. Counts include partial holds and repeated positions. All checked frames have finite meshes, consistent bone lengths, five digits per hand and no clamped targets. Focused checks cover the plate assemblies, bench support, ankle and wrist targets, belt and partner holds, feet and roller tangencies. Rounded soft surfaces can overlap the nominal floor slightly, up to about 24 mm at the shorts. Mats extend below the floor plane. Sample checks cannot establish clearance at every point through a movement.
- [Phone evidence](phones/checks.json) contains 12 local Chrome cases with 24 screenshots. Six representative exercises run through the existing Preview Plan and Guide. Widths are 320, 375, 390 and 430 CSS px in Ultra White, Graphite and Midnight with Glass, Clear backgrounds and outlines variations. Each case shows all six Plan icons and one guide. The original Adductor control touches both sides of the canvas. Its replacement keeps a clear margin. The artwork was injected only into the local synthetic demo. No real user data, physical phone or APK was used.
- Gallery tests cover all 123 selections, ten filters, image and phone dialogs, plus mobile checks at four widths. The final targeted pass covers Foot-SMR, Log Lift and Weighted Squat at desktop and all four mobile widths.
- The **Check guide** filter preserves 21 discrepancies. For example, the Band Hip Adductions text describes moving the ankle away from the anchor. This study follows that text while retaining the original ID. The **Camera notes** filter preserves 29 visibility concerns. These include the partly concealed partner grip in Lying Hamstring Stretch and the contact under the thigh in Upper Back-Leg Grab. Ten entries have no written guide. Their individual movement references and assumptions are in the gallery. The Turkish Get-Up continues through standing where the prior pictures ended at half-kneeling.
- [Manifest](manifest.json) lists exact tuples, references, notes, image files, cameras, contact results for the plate assemblies, revisions and SHA-256 values. [Originals](originals.json) lists the media paths and consumers on the pinned Preview checkout.

## Reproduction

The gallery is portable. The build scripts use Node 24, PowerShell 7, Chrome and the existing private lab with its frozen source, installed lockfile dependencies and prior review checkpoints. Run these commands from agent-2/library/custom within that lab. The Preview checkout is a read-only input. The original-only queue is frozen to the previous manifest.

```powershell
node render.mjs --all
node contacts.mjs
node phones.cjs --test-routes
node phones.cjs
node review.mjs
node capture.mjs
node updates.mjs
node verify.mjs
./package.ps1
```

The renderer skips complete matching checkpoints. A scene.json file records the source fingerprint and fit group. Use verify.mjs --check for a read-only manifest comparison. The archive is reopened after writing and every listed digest is checked.


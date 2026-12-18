# Lat Pulldown · anatomy and hand study

## Review of the independent pose checks

The anatomy review identified an excessive mid-pull wrist bend in the first standard overhand study. Changing the elbow target during the middle of the stroke brought peak deviation from roughly 49° to 22.9°. The final wide and underhand sweeps peak at 24.3° and 15.3°. These are model measurements from the [sampled poses](../comparisons/quality.json). The elbow solver holds both segment lengths fixed. It changes the elbow guide with grip and travel.

The independent review favoured the centred 60° grip view. The thumbs and index fingers touched visually in the early underhand study. The revised thumb reaches across the finger row with a short overlap stroke. The palm and fingers use smooth overlapping volumes to represent soft tissue around the shaft. There can be several millimetres of local overlap. Hand anchors sit on the rail centreline and the renderer accounts for visibility. The checks cannot certify individual phalanx contact or exclude every mesh intersection.

The 5° rear frame makes both arms and shoes easier to locate. It obscures the clip at the bottom. The selected 35° angle favours station shape and cable visibility. Check the side view to inspect forward clearance and the tucked elbow on underhand. The opposing shoulder can hide part of the far wrist in projection. No clinician or physical trainer has certified these poses.

The exercise is the regular front cable pull with the **Wide lat bar**. The effective map in [attachments.js](../../js/domain/attachments.js) associates the `latbar` hardware with `overhand`, `wide` and `underhand`. Preserve these IDs. A fixed neutral attachment has its own contact geometry.

## What the old pictures hide

I compared all six original 480 px poses and the three `-t` grip images from [positions/grips](../../assets/guide/positions/grips). At the end of the pull, the far hand and forearm merge into the shoulder or head in the narrower views. The underhand elbows still flare. At the top, the standard and supinated hands have a similar height despite different reaches. The isolated grip tiles face the hands from a different direction and lose the athlete as a scale reference.

[The previous cable builder](../../tools/position-art.mjs#L361) gives every variation the same elbow guide vector. Its horizontal hand separations of 606, 900 and 412 mm are plausible starting points for an adult figure on a long bar. [The tile builder](../../tools/position-scene.mjs#L53) contracts those distances to approximately 334, 434 and 268 mm and supplies short synthetic cuffs. Those are physical distances in the generated tile scene before its camera fit. The corrected tile should change only the camera and visibility of irrelevant surroundings.

## Pose targets

Treat the distances below as drawing guides. Anatomical landmarks differ from the outside edges of the deltoids. The exercise studies describe experimental conditions, not a prescribed grip width.

| Grip | Contact and rear view | Elbow path |
|---|---|---|
| Overhand | Straight shaft, roughly 1.4–1.5 times the distance between shoulder tips. The back of the hand faces the rear camera. The thumb originates near the centre of the bar. | Downward arc in the shoulder-blade plane. Elbows descend toward the sides. |
| Wide | Both centres on the sloping sections with clearance for the entire hand. Aim for roughly twice shoulder breadth if the bend allows. Rotate the knuckles with the shaft. | Larger lateral arc, with the elbows still below and usually inside the hands at the bottom. |
| Underhand | Approximately shoulder width, straight shaft. Palm faces the athlete. A rear camera sees the curled finger pads. The opposed thumb originates on the outside. | More forward at the top and close to the ribs at the bottom. Keep the forearm clear of the upper arm. |

1. Keep the pelvis supported. Seat the thighs below the two pads with contact above the knees. Both shoe soles meet the same support plane.
2. Keep the sternum raised, the neck long and the trunk slightly reclined. At reach, show some upward movement of the shoulder girdle. Draw the shoulders lower at the finish without changing torso length.
3. Keep the entire bar in front of the face as it approaches the upper chest. Validate intermediate heights, especially the chin and nose. From a rear camera the head can legitimately hide the middle of the bar at the finish. Use an earlier point in the same movement for the grip tile.
4. Fix the hand frame relative to the shaft before solving the elbows. For each side, offset the wrist from the grip centre using the hand length and wrap orientation. Keep segment lengths fixed. With upper arm length (u), elbow-to-wrist length (f) and shoulder-to-wrist distance (d), check `|u − f| < d < u + f` and compute flexion from straight as `acos((d² − u² − f²) / (2uf))`. Keep a soft elbow at reach. If the reach fails, shift the bar height or seat, or adjust the physical contact in the permitted band.
5. Account for the drop of the angled grips before comparing the available vertical reach. The same bar height can produce different wrist heights. Keep the hardware continuous behind every hand. Use the same finger thickness and wrist taper in all three views.
6. Judge the tile without labels at phone scale. Look for an uninterrupted forearm-to-palm transition, a closed silhouette on the shaft, a knuckle row versus folded finger pads, opposed thumbs and visibly different elbow paths. At 75° the back of the head and the upper arms may overlap in projection. A modest azimuth adjustment can separate them, applied to all three grips together.

## Visual sources checked

The photographs are for private comparison. Copies reside only in the ignored `artwork-lab/references/private/hands/` directory. They are excluded from exports. Other machines in these photos supply posture and hand evidence only. None establishes MNLC dimensions.

| Local file and direct image | Reference and observation |
|---|---|
| [starting.jpg](https://www.strengthlog.com/wp-content/uploads/2023/03/Lat-pulldown-starting-position.jpg) and [bottom.jpg](https://www.strengthlog.com/wp-content/uploads/2023/03/Lat-pulldown-bottom-position.jpg) | [StrengthLog, pronated pulldown](https://www.strengthlog.com/lat-pulldown-with-pronated-grip/). The rear photos show dorsal hands, raised shoulders at reach, lowered elbows at the finish and stable hips. This station uses a straight bar. |
| [underhand.gif](https://www.strengthlog.com/wp-content/uploads/2020/04/lat-pulldown-with-supinated-grip.gif) | [StrengthLog, supinated pulldown](https://www.strengthlog.com/lat-pulldown-with-supinated-grip/). The rear view shows fingers folding toward the athlete and an outer thumb root. |
| [wide.jpg](https://cdn.mos.cms.futurecdn.net/aZhRjwgf6hEcEAejZWdmw-1000-80.jpg) | [Tom’s Guide, pulldown variations](https://www.tomsguide.com/news/build-bigger-lats-with-these-3-lat-pulldown-variations). Useful for contact on each angled end. One thumb appears to rest on top of the shaft. Draw a closed grip on both sides. |
| [wide-start.jpg](https://musqle.fr/Media/Default/Exercise%20images/BIG59281.jpg?preset=hd) and [wide-end.jpg](https://musqle.fr/Media/Default/Exercise%20images/BIG59282.jpg) | [Musqle, tirage à la poulie prise large](https://musqle.fr/tirage-a-la-poulie-prise-large). Both ends of the movement show how lateral elbow position changes with a wide hold. The shaft has an unusual central bend. |
| [grips.jpg](https://cdn.ncbi.nlm.nih.gov/pmc/blobs/c8b3/12452428/18a12493ccb5/jfmk-10-00345-g002.jpg) | [Buonsenso et al., 2025, Figure 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC12452428/#jfmk-10-00345-f002), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Columns a–c compare wider pronation, shoulder-width pronation and shoulder-width supination from the side and rear. The oblique perspective of the forearms can disguise elbow flexion when viewed only from behind. |

[Andersen et al., 2014](https://pubmed.ncbi.nlm.nih.gov/24662157/) used 1, 1.5 and 2 times shoulder breadth for pronated grips. [Lusk et al., 2010](https://pubmed.ncbi.nlm.nih.gov/20543740/) varied width and rotation independently. [Muscle & Strength](https://www.muscleandstrength.com/exercises/lat-pull-down.html) describes shoulder movement in the standard pull. These references guide the drawing and provide no clinical or coaching sign-off.

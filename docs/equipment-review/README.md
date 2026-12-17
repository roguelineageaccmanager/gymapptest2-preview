# Gym equipment and catalog review

## Equipment preferences

Plan → Training contains Gym weight plates and Stack and bar loading. The plate prompt appears when an automatic warm-up first uses plates and there is no inventory preference. Use defaults saves an explicit empty list. Closing the prompt leaves the inventory unconfigured. Plate sizes represent stock available in sufficient quantities. They do not model physical plate counts.

Stack and bar loading is keyed by the existing exercise ID. An exact list represents the labels on one stack, including nonuniform steps or a maximum. An increment uses a positive first weight and a constant step. This works independently for different exercise IDs. Two physical stations that share one exercise ID share the same preference, and there is no gym profile switcher yet. An explicit empty bar weight supports counterbalanced Smith machines. For the standard barbell category the existing 20 kg convention applies without an override. With custom plates and an unknown specialty or Smith bar the app leaves the suggestion blank. Recorded sets and saved manual warm-ups are untouched.

Both preferences use the existing account preference store and synchronization. There is no schema change. Retest any concurrent changes in the Plan training panel and workout warm-up flow, then regenerate the Preview service worker with `npm run sw-hash`.

## Exercise library

[Catalog audit](catalog-audit.csv) covers all 1,127 selectable records, ordered by group, equipment and exercise. Columns include canonical ID, display name, primary and secondary muscles, guide-step count, movement, family and candidates with overlapping aliases. Flags are screening findings. A shared source or common alias should never be used on its own to merge a saved tracking ID.

| Group | Finding | Recommendation |
| --- | --- | --- |
| All | 106 entries lack guide steps. There is no separate short-description field in the current catalog/guide schema. | Prioritize common movements before edge-case variants. Add short purpose text as separate metadata, with technique kept in guide steps. |
| All | No duplicate folded display titles. Eight entries share a source record. The CSV lists overlapping aliases. | Inspect source overlaps and search labels. Keep identities while testing alternate display names or aliases. |
| Calves | Seated, standing and leg-press calf raises share source records in places. Their muscle emphasis and load conventions differ. | Keep these tracking identities. Group unilateral and bilateral variants where the setup model supports them. |
| Abs and calisthenics | Some bodyweight moves share the generic equipment classification with Ab Wheel Rollout, Captain’s Chair Knee Raise and suspension exercises. | Review the 242 unclassified entries. An ab wheel or captain’s chair deserves its own equipment mapping. Floor-based bodyweight drills should remain searchable without a machine. |
| Quads and glutes | Pendulum Squat and Belt Squat currently show generic equipment. Leg press names mix frame types, loading methods and stance. | Add accurate equipment tags to pendulum and belt stations. Keep sled, stack and independently logged unilateral presses separate. Consider surfacing stance as a position in search while retaining legacy fixed IDs. |
| Hamstrings and conditioning | Single-Arm Kettlebell Swing is categorized under conditioning, while Kettlebell Swing lists hamstrings. Vertical Swing is a confusing title. | Group swing instruction and search where the hinge pattern matches. Review posterior-chain muscles for single-arm swings and retain distinct kettlebell and dumbbell load semantics. |
| Chest and triceps | Assisted Dip and Assisted Triceps Dip look similar in search. Chest emphasis and arm path can matter. | Use explanatory display text and common dip navigation. Keep exercise IDs until comparison confirms equivalent tracking. |
| Abs and fitness skills | Otis-Up is opaque, and Sledgehammer Swings need a tire and space. | Add plain-language aliases and prerequisites. Keep unusual drills lower in search instead of deleting them. |
| Coverage | Dedicated equipment is sometimes represented by a generic exercise or closely related variant. | The generic tibialis raise and Belt Squat entries leave machine setup ambiguous. Consider dedicated plate-loaded tibialis and selectorized belt squat entries only if their logging or setup differs. Standing Leg Curl is already available in machine and plate-loaded versions. |

The scan checks metadata across the full selectable catalog. It does not establish form correctness or definitive real-world usefulness for every exercise.

## Graz directory

[Graz gym dataset](graz-gyms.json) is a starter directory of verified city branches and independent operators. An address coordinate identifies the building, which can differ from the entrance. Sources include each operator or official venue directory and the [City of Graz address service](https://geodaten.graz.at/server/rest/services/Adresssuche/MapServer/0). Unknown membership terms are null. McFIT access varies by plan, as shown on the [Graz club page](https://www.mcfit.com/at/studio/graz). Do not infer cross-branch access from a shared chain label.

For future Gym Dates, keep a stable branch ID separate from its display name and permit an explicit custom venue. Preserve the chosen address in a date so catalog updates do not silently move a meetup. The dataset is documentation only and does not request device location.

[Notification audit](notifications.md) · [Localization plan](localization.md)

# Exercise weights in Preview

Training settings and workout logging share one calculation. The [coverage table](EXERCISE_LOADS.csv) lists every current setup and the supported historical formats. The [review list](LOAD_EXCEPTIONS.md) groups the IDs whose equipment or logging basis needs confirmation.

## Using the controls

In **Settings → Training → Defaults → Equipment at this gym → Weight units and equipment**, choose the workout display unit and the unit printed on the equipment separately. Save the available dumbbells and kettlebells as individual sizes. Record the empty standard and EZ bars separately. The optional count for each plate size is the number of physical plates at the gym, across both sides. Omitting counts keeps the earlier size-only convention, which allows repeated plates. Enter counts for limited stock.

Use **Stack and bar loading** for an individual exercise. A single override can apply to every setup or only to one compatible handle, grip or foot placement. For uneven stacks, list exact pins. For regular stacks, enter the first pin, spacing and the last weight if known. A sequence without a last pin has a bounded scrolling range. That range says nothing about the actual machine capacity. Clearing a setup override restores the exercise setting. Clearing the exercise override leaves any setup-specific settings intact.

The picker starts with no selection on first use. A known inventory can be browsed immediately. Exact entry accepts a value outside the inventory without changing the saved equipment. Unknown equipment stays on exact entry. Warm-ups need a comparable working load and a lighter achievable choice. The optional Warm-up action lets the lifter enter a round manually.

## Reading one number

| Setup | Entry |
|---|---|
| Barbell, EZ, Smith | Total including the configured bar. Smith, landmine and specialty bars need their own confirmed mass. |
| Dumbbell bench press | Two 12 kg dumbbells mean 12 kg on each side. The table shows kg each. A goblet squat with one shared dumbbell records it once. |
| Kettlebell | One bell per entry. Paired lifts show the weight per bell. |
| Plate machine | Total plates on the working side or sides, excluding machine starting resistance. Pair plates only where the loading points are known. |
| Stack or cable | Number on the stack, per side for single-side rows. An EZ cable attachment uses the cable stack. |
| Pull-up | Blank or zero for bodyweight alone, otherwise only added load. Assistance records the machine assistance separately. Without a recorded weigh-in, added mass is still known and assisted effective mass is unavailable. |
| Band | Reps and a set note for the band. Combined band and free-weight lifts use the named implement for the numeric load. |
| Plank or timed hold | Seconds in `r`. Optional extra resistance stays separate. Historical rep targets retain their meaning. |
| Distance | Use the set note for distance, with trips or reps for drills and elapsed seconds for timed cardio. |

## Integration example

```js
import {weightPickerOptions, entryKilograms} from './js/domain/weight-picker.js';

const exercise = {name:'Machine Low Row', grip:'wide'};
const settings = {
  weightUnit:'lb',
  loadEquipment:{other:{unit:'lb',overrides:{
    'machine low row':{stack:[10,20,30,40,50,60]}
  }}}
};
const plan = weightPickerOptions(exercise, settings, {
  workingKg:entryKilograms('60', 'lb')
});
// plan.label is "lb shown on stack"
// plan.values.map(item => item.value) gives [10,20,30,40,50,60]
// plan.warmups.map(item => item.value) gives [40]
// Save the chosen item's kg or convert an exact entry once.
const exactKg = entryKilograms('42.5', plan.unit);
```

- `exerciseLoad(exercise)` returns a canonical ID, the logging convention, measurement and setup key. The key contains ID, side mode, attachment and position. Only applicable selections belong in it. A missing required choice blocks automatic weights. Earlier blank records remain readable. Pass `historical:true` for history editing to preserve old combined loads.
- `settings.loadEquipment[locationId || 'other']` holds the native `unit`, `plates`, optional `counts` keyed by size, `bar`, `ezBar`, `dumbbellRack`, `kettlebellRack` and `overrides`. An override uses the setup key or canonical ID. A setup-specific pin list takes priority over an exercise list. Old global kg profiles remain a fallback until the gym has its own profile. Older kg plate lists remain available when native plates are absent.
- Existing logs, working loads, manual preferences and `item.kg` use kg. The session converts a new lb entry to six decimal places in kg and leaves untouched stored values intact. Display changes leave equipment markings, history, bodyweight records and existing kg progression settings intact.
- Supply `workingKg`, current `workingRows` or `logs` with `date` and optional `side`. The latter two respect recorded setup. Prior entries outside a configured inventory remain visible in Previous and are omitted from new weight prefills. A saved set with no gym identifier can still qualify by setup and current stock. An explicit current entry remains editable even outside the list.
- The first working weight on each side drives the automatic warm-up. It remains editable while the warm-up is pending. Reps and completion unlock after finishing or skipping the warm-up. The app preserves completed, manually adjusted and annotated warm-up sets.
- For a known plate or bar load, the picker uses the fewest available plates and breaks ties in favor of one size. The automatic warm-up follows that layout from the largest plate out. It chooses the stage nearest the target fraction, so the lifter can leave those plates in place. For a 120 kg sled with three 20 kg plates per side, the warm-up is 80 kg with two per side, even when 5 kg plates are available. When the working load uses one plate per side, the app favors one smaller plate to swap. If the working load cannot be built from the saved inventory, the usual closest available weight applies. A manual selection can still use any available lighter weight.
- Leg presses target 75% and use the lighter option on an equal-distance tie. With 20 kg steps, changing the first work set from 120 to 160 kg changes the automatic suggestion from 80 to 120 kg. Other compound and isolation lifts target 70% and 60%, or 60% and 50% on cables. Suggestions must be available, positive and lighter than the working load. A saved weight applies only to its matching working load. Optional `fractions` request multiple rounds. Repeated pins collapse to one round and `excludeKg` removes prior choices on the same side. These are app rounding rules for known loads. They do not assign a starting weight or determine LP.

## Maintaining the map

The inputs are the bundled catalogue, canonical IDs, selectable attachment and position menus, side variants, logging conventions and equipment descriptions. The generator records reviewed exceptions by ID. The app does not download machine specifications. If an exercise guide offers an alternative bar, confirm its empty weight in the exercise override before using that alternative.

After catalogue edits, run `node tools/build-exercise-load-data.mjs`, then `node tools/load-audit.mjs`. Both accept `--check` to verify the generated files. The audit rejects missing IDs, incompatible current selections and duplicate combinations. Run the normal service-worker hash, lint, unit and local Playwright checks after app changes.

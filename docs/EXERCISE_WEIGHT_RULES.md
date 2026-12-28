# Exercise weights in Preview

Training settings and workout logging share one calculation. The [coverage table](EXERCISE_LOADS.csv) lists every current setup and the supported historical formats. The [review list](LOAD_EXCEPTIONS.md) groups the IDs whose equipment or logging basis needs confirmation.

## Using the controls

Open **Plan → Training → Weights** for the selected gym. Use **Plates** for a simple kg list. In **Weight units and equipment**, you can set the workout display unit and equipment markings separately, enter empty standard and EZ bar weights, list individual kettlebells, and specify plate sizes with counts. Enter the number of physical plates of each size across both sides, in the same order as the sizes. Size-only lists allow repeated plates. Clearing the equipment sizes and counts restores the kg plate selector.

Open **Dumbbells** and select the marked weight of each available dumbbell. Range buttons select several sizes at once. Tap individual sizes to adjust them and use **Other sizes** for gaps or decimals. Save an empty rack for exact entry. Each gym keeps its own rack, including any irregular sizes. Dumbbell choices apply per hand and stay separate from machine add-ons.

Use **Stack and bar loading** for an individual exercise. A single override can apply to every setup or only to one compatible handle, grip or foot placement. For uneven stacks, list exact pins. For regular stacks, enter the first pin and spacing. A sequence without a maximum has a bounded scrolling range. That range says nothing about the actual machine capacity. Clearing a setup override restores the exercise setting. Clearing the exercise override leaves any setup-specific settings intact.

**Stack add-ons** are optional. Enter the sizes of compatible add-ons for this machine. For pins of 5, 10 and 15 kg with a 1 kg add-on, the picker offers 5, 6, 10, 11, 15 and 16 kg. Selecting 11 shows 10 + 1 and saves the total once. Each choice uses at most one listed add-on. If a normal pin gives the same total, it takes priority. **Maximum total** limits the resulting weight including any add-on. Clear **Stack add-ons** to return to the original pins.

The picker starts with no selection on first use. A known inventory can be browsed immediately. Exact entry accepts a value outside the inventory without changing the saved equipment. Unknown equipment stays on exact entry. Warm-ups need a comparable working load and a lighter achievable choice. The optional Warm-up action lets the lifter enter a round manually.

Programmed automatic warm-ups on a regular straight bar can prefill editable totals before the gym is fully set up. A missing bar uses 20 kg or 45 lb. An unset plate list uses common sizes for rounding. A saved plate list, counts and bar weight take precedence. An explicitly empty plate list keeps exact entry. These suggestions never populate the gym inventory, show an unconfirmed plate breakdown or apply to specialty bars. The weight picker still requires confirmed equipment for its list.

## Reading one number

| Setup | Entry |
|---|---|
| Barbell, EZ, Smith | Total including the configured bar. Smith, landmine and specialty bars need their own confirmed mass. |
| Dumbbell bench press | Two 12 kg dumbbells mean 12 kg on each side. The table shows kg each. A goblet squat with one shared dumbbell records it once. |
| Kettlebell | One bell per entry. Paired lifts show the weight per bell. |
| Plate machine | Total plates on the working side or sides, excluding machine starting resistance. Pair plates only where the loading points are known. |
| Stack or cable | Pin weight plus any configured add-on, per side for single-side rows. An EZ cable attachment uses the cable stack. |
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
- With **Automatic warm-ups** on, setting a count on the exercise requests that many rounds even when the general setting is **First lift only**. The planner starts with the heaviest target and reserves distinct lighter steps for earlier rounds. For two programmed leg press warm-ups, the targets are 50% and 75%. With enough 20 kg plates, a 160 kg working set uses 80 then 120 kg. A 120 kg working set uses 40 then 80 kg. When there are too few distinct steps, unfilled programmed rows remain available for manual entry or Skip. Turning automatic warm-ups off leaves programmed rows manual.
- For a known plate or bar load, the picker uses the fewest available plates and breaks ties in favor of one size. The automatic warm-up follows that layout from the largest plate out. It chooses the stage nearest the target fraction, so the lifter can leave those plates in place. For a 120 kg sled with three 20 kg plates per side, the warm-up is 80 kg with two per side, even when 5 kg plates are available. When the working load uses one plate per side, the app favors one smaller plate to swap. If the working load cannot be built from the saved inventory, the usual closest available weight applies. A manual selection can still use any available lighter weight.
- Leg presses target 75% and use the lighter option on an equal-distance tie. With 20 kg steps, changing the first work set from 120 to 160 kg changes the automatic suggestion from 80 to 120 kg. Other compound and isolation lifts target 70% and 60%, or 60% and 50% on cables. Suggestions must be available, positive and lighter than the working load. A saved weight applies only to its matching working load. Optional `fractions` request multiple rounds. Repeated pins collapse to one round and `excludeKg` removes prior choices on the same side. These are app rounding rules for known loads. They do not assign a starting weight or determine LP.

## Maintaining the map

The inputs are the bundled catalogue, canonical IDs, selectable attachment and position menus, side variants, logging conventions and equipment descriptions. The generator records reviewed exceptions by ID. The app does not download machine specifications. If an exercise guide offers an alternative bar, confirm its empty weight in the exercise override before using that alternative.

After catalogue edits, run `node tools/build-exercise-load-data.mjs`, then `node tools/load-audit.mjs`. Both accept `--check` to verify the generated files. The audit rejects missing IDs, incompatible current selections and duplicate combinations. Run the normal service-worker hash, lint, unit and local Playwright checks after app changes.

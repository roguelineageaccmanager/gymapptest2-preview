# Exercise load coverage and exceptions

Run `node tools/load-audit.mjs` to rebuild [the coverage table](EXERCISE_LOADS.csv) and this report. Use `--check` to verify both without writing.

| Coverage | Count |
|---|---:|
| Catalogue rows | 1139 |
| Canonical exercise IDs | 1135 |
| Selectable IDs | 1127 |
| Retired IDs | 8 |
| Current setups | 1311 |
| Historical variants | 1101 |
| IDs requiring review | 47 |

## Reading the table

- Current rows include every compatible menu combination. A blank attachment or position means no separate selection applies. Named presets keep the original ID and identify their base movement. One-arm Cable Curl can still save the base ID and a side flag.
- Historical rows document compatible earlier input formats, hardware and positions. They cover supported data formats only. Their presence does not imply a logged session or a recommended setup. Grip aids do not change the recorded load.
- Per-side rows describe the set layout. The logging convention tells you whether a number means the combined bar load, one dumbbell, one side of a machine, assistance or another quantity.
- For example, enter 12 kg for each side of a press with two 12 kg dumbbells. Record one shared 12 kg dumbbell once for a goblet squat. Old combined-weight records stay in their original units.
- Weight labels use the stored kg convention. Changing display units must preserve that value. A bodyweight pull-up records only added load. An assisted pull-up records assistance. Neither needs a guessed weigh-in.
- Record distance in the set note. For drills, count completed reps or trips. For timed cardio, log seconds and add distance to the note.
- Warm-up eligibility still requires a usable working load and a lighter achievable option. A blank loading-point count gives no instruction to divide plates between sides.

## IDs requiring review

- Confirm stack or plate loading on the actual station. (19) — `belt squat`, `calf machine shoulder shrug`, `calf press machine`, `donkey calf raise`, `four way neck machine`, `hack squat`, `kneeling machine leg curl`, `leg curl`, `machine crunch`, `machine decline chest press`, `pendulum squat`, `reverse hyperextension`, `seated calf raise`, `single arm machine row`, `single leg calf press machine`, `single leg seated calf raise`, `single leg standing calf raise`, `standing calf raise`, `standing leg curl`
- One loaded end. Confirm whether the logged total includes the bar. (8) — `landmine linear jammer`, `landmine press`, `landmine rotation`, `landmine squat`, `meadows row`, `single arm landmine row`, `single arm linear jammer`, `t bar row`
- No unique implement in this record. Confirm the equipment and load basis. (7) — `heels elevated goblet squat`, `overhead triceps extension`, `seated tibialis raise`, `single leg romanian deadlift`, `turkish get up`, `wood chop`, `y raise`
- Implements vary. Confirm whether the logged load is per hand or combined. (4) — `crucifix`, `farmer carry`, `single arm farmer carry`, `suitcase carry`
- Confirm whether the working leg drives an independent arm or a sled with paired pegs. (3) — `single leg leg press calf raise`, `single leg plate loaded leg press`, `single leg plate loaded standing calf raise`
- Added plates are logged as a total. Confirm the number of loaded pegs. (2) — `plate loaded standing abductor`, `viking press`
- The guide uses an EZ bar but the catalogue lists a barbell. Confirm the bar. (1) — `preacher curl`
- Reviewed Smith variant. The imported description also mentions a free bar. (1) — `jm press`
- Two bells in guide. Existing logging has no paired-bell flag. Confirm one bell or total. (1) — `kettlebell thruster`
- Guide holds one plate at the chest. The catalogue equipment is barbell. (1) — `weighted sissy squat`

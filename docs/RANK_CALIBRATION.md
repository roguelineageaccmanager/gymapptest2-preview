# LP references and selected setups

LP is calculated by this app, not supplied by FreeExerciseDB. That library
provides exercise metadata and demonstrations, not strength standards. The
previous scale used broad muscle/movement targets; many machines still need
those estimates because their displayed loads are not interchangeable.

## Reviewed lifting-data references

The original review was on 2026-11-17. The setup review on 2026-12-22
added movement and attachment references from Strength Level.
These are self-selected reported lifts, not a representative population sample.
We use a small number of factual intermediate bodyweight ratios to improve
**relative movement difficulty**, not copy the site's tables, media, calculator,
percentiles or database. Links below are the source notices/attribution.

The app benchmark is Gold 4 at an 80 kg barbell-bench e1RM. We do not silently assume the user's sex or age. For each reviewed
movement, normalize its published male and female intermediate ratios against
the corresponding bench ratio, then equally average the two comparisons:

`reference = round2(((male × implements / 1.25) + (female × implements / .75)) / 2)`

This averaging, rounding, Gold anchor and every LP threshold are **our game-design
choices**, not validated sex-neutral standards. They improve relative difficulty
without claiming that Gold means intermediate on Strength Level. No demographic
profile, ranking data collection or personal workout upload was added.

| Reviewed movement/source | Male ratio | Female ratio | Loads in normalized total | App reference |
|---|---:|---:|---:|---:|
| [Barbell bench](https://strengthlevel.com/strength-standards/bench-press) | 1.25 | .75 | 1 | 1.00 |
| [Dumbbell bench](https://strengthlevel.com/strength-standards/dumbbell-bench-press) | .50 | .30 | 2 | .80 |
| [Incline barbell press](https://strengthlevel.com/strength-standards/incline-bench-press) | 1.00 | .65 | 1 | .83 |
| [Incline dumbbell press](https://strengthlevel.com/strength-standards/incline-dumbbell-bench-press) | .50 | .30 | 2 | .80 |
| [Smith flat bench](https://strengthlevel.com/strength-standards/smith-machine-bench-press) | 1.25 | .70 | 1 | .97 |
| [Barbell overhead press](https://strengthlevel.com/strength-standards/shoulder-press) | .80 | .50 | 1 | .65 |
| [Dumbbell shoulder press](https://strengthlevel.com/strength-standards/dumbbell-shoulder-press) | .40 | .25 | 2 | .65 |
| [Dumbbell lateral raise](https://strengthlevel.com/strength-standards/dumbbell-lateral-raise) | .20 | .15 | 2 | .36 |
| [Cable lat pulldown](https://strengthlevel.com/strength-standards/lat-pulldown) | 1.00 | .75 | 1 | .90 |
| [Seated cable row](https://strengthlevel.com/strength-standards/seated-cable-row/lb) | 1.00 | .75 | 1 | .90 |
| [Barbell row](https://strengthlevel.com/strength-standards/bent-over-row/lb) | 1.00 | .70 | 1 | .87 |
| [T-bar row](https://strengthlevel.com/strength-standards/t-bar-row/lb) | 1.00 | .70 | 1 | .87 |
| [Cable curl](https://strengthlevel.com/strength-standards/cable-bicep-curl/lb) | .65 | .40 | 1 | .53 |
| [Triceps pushdown](https://strengthlevel.com/strength-standards/tricep-pushdown/lb) | .70 | .45 | 1 | .58 |
| [Rope pushdown](https://strengthlevel.com/strength-standards/tricep-rope-pushdown/lb) | .60 | .40 | 1 | .51 |
| [Reverse-grip pushdown](https://strengthlevel.com/strength-standards/reverse-grip-tricep-pushdown/lb) | .60 | .45 | 1 | .54 |
| [Cable overhead triceps extension](https://strengthlevel.com/strength-standards/cable-overhead-tricep-extension/lb) | .55 | .35 | 1 | .45 |
| [Underhand pulldown](https://strengthlevel.com/strength-standards/reverse-grip-lat-pulldown/lb) | 1.25 | .80 | 1 | 1.03 |
| [Chest press machine](https://strengthlevel.com/strength-standards/chest-press/lb) | 1.00 | .55 | 1 | .77 |
| [Machine shoulder press](https://strengthlevel.com/strength-standards/machine-shoulder-press/lb) | 1.00 | .50 | 1 | .73 |
| [Leg extension](https://strengthlevel.com/strength-standards/leg-extension/lb) | 1.25 | 1.00 | 1 | 1.17 |
| [Seated leg curl](https://strengthlevel.com/strength-standards/seated-leg-curl/lb) | 1.00 | .75 | 1 | .90 |
| [Lying leg curl](https://strengthlevel.com/strength-standards/lying-leg-curl/lb) | .75 | .60 | 1 | .70 |

The app applies these references to the named movements and their existing
side families. Named bench, pulldown and pushdown variations start with their
family reference and use one setup adjustment where supported below.
Cable lateral raise was researched but not imported as an observed reference
because the source does not establish its per-stack/per-arm load convention.

Other supported exercises retain explicit estimated movement targets. Plate-loaded
Row, Low Row and Pulldown remain different exercises, with separate histories;
they are not calibrated to a particular manufacturer's lever resistance. Cuffs
change lever arms; handles, pulley ratios, machine starts and technique vary.
No universal multiplier for those differences is established here. Unsupported
holds, assistance, bands and power drills remain explicitly unrated for strength.

## How one setup changes the benchmark

The app calculates the base benchmark in kg, applies at most one factor, then
converts to per-side kg where applicable. A factor below one means the same
weight and reps earn a higher score. Each rule has a source link. The app
labels setup-specific scores as estimates even for a directly studied setup.

| Setup | Factor on the base benchmark | Evidence and limits |
|---|---|---|
| Close or wide seated row | 50.2 / 45.8 or 41.4 / 45.8 | [Padovan et al., seated rows](https://jhk.termedia.pl/pdf-209550-132332?filename=High-Density-Surface-Elec.pdf#page=6) compared eight-rep maximums in 14 trained men on a Technogym cable station. Handle, elbow path and pull height also changed. The midpoint of the two means keeps medium and unspecified setups at the base benchmark. |
| Independent lever rows, low rows, T-bar rows and alternate row handles | Same close or wide ratio as above | The cable results are a proxy. The study did not measure these levers, their starting resistance, or a separate effect of rotating the wrist. High rows and shrug variations are excluded. |
| Close or wide pulldown | 80.3 / 80 or 77.3 / 80 | [Andersen et al., pulldowns](https://pubmed.ncbi.nlm.nih.gov/24662157/) compared six-rep maximums at three widths in 15 men. Neutral fixed handles use the corresponding width as an estimate. A long bar alone does not establish hand spacing. |
| Close or wide bench | 103.7 / 108.9 or 109.8 / 108.9 | [Larsen et al., bench press](https://pubmed.ncbi.nlm.nih.gov/33554113/) compared one-rep maximums in 14 trained men. Applying the close ratio to a Smith press is an estimate. |
| Underhand pulldown | 1.03 / .90 | The community ratios above compare different groups. This rule uses a recorded underhand grip or the named variation. It does not stack with the width rule. |
| Rope pushdown | .51 / .58 | The rope and general pushdown pages report separate groups. A single rope and retired rope lengths use this estimate. A V-bar and a straight bar keep separate histories with the general benchmark. |

### Worked example

For a bilateral plate-loaded row, 80 kg on each side means 160 kg total.
Eight reps give an unrounded estimated max of 160 × (1 + 8 / 30). For the
one-arm version, enter 80 kg for each side and use half the benchmark.

| Recorded grip | Gold 4 benchmark | Strength score | Rank and LP |
|---|---:|---:|---|
| Close neutral | 87.69 kg | 693 | Diamond 1 · 72 LP |
| Historical set without a grip | 80.00 kg | 760 | Master · 60 LP |
| Wide neutral | 72.31 kg | 840 | Grandmaster · 140 LP |

All three bilateral entries show the same 202.7 kg estimated max and 1,280 kg
volume. The game compares underlying scores across tiers. Displayed LP resets
at division boundaries below Master. See [division rules](RANK_DIVISIONS.md).

## Catalogue coverage and history

Run `node tools/rank-audit.mjs` to regenerate the
[movement rules](RANK_MODELS.csv) and [setup audit](RANK_SETUPS.csv).
The movement file describes raw models, including legacy side conventions.
The setup file applies current side flags and includes 1,470 distinct
combinations across 1,135 exercise IDs, including unspecified history and
named presets. Of 342 combinations with an explicit position or attachment
on selectable exercises, 5 use direct comparisons, 47 use estimates from
related setups or different groups, 279 retain the base benchmark and 11
are excluded from strength scoring. The setup scope identifies 160 historical
combinations and 1,310 current combinations. Independent one-arm rows use
the same station handle choices as bilateral rows. The calculator requires a
real choice for every applicable attachment and position.
Across the full file, 1,066 combinations support strength scores and 404 are
unrated. Catalogue tests cover setup validation, calculator results, plan
and workout sanitizers, local stats and the shared snapshot.

- The exercise ID, side mode, attachment and grip or foot placement together
  determine the rank key. Each setup keeps its own best sets and graph.
  Switching handles during a workout preserves the setup on completed sets.
  Updated profile snapshots retain these separate setups. Older clients can omit
  this metadata and may display only one same-name setup until updated.
- Only setups in the current assigned plan contribute to overall/muscle rank.
  Other setup history remains visible in Analytics. Hiding an exercise still hides
  all its attachments, and restoring it restores them together.
- Fixed handles determine spacing. Stale bar grips cannot add an adjustment
  on top of them. Choices without measured adjustments keep separate records
  and a factor of one. Lifting straps alone do not change the benchmark.
- A named preset can supply its known grip or attachment. Unspecified history
  stays unspecified, and an older width-only record keeps its original width.
  The calculation never writes back into historical sets.

For a single-arm or single-leg lift, enter kilograms per side. Each left/right
pair is one working set. The weaker side's estimated max determines the pair’s
score. The app evaluates every working set and keeps the strongest score. Two
sets of 40 kg × 10 per arm therefore compare with two bilateral sets of 80 kg
× 10 on the same plate-loaded pulldown. They give 53.3 kg per side and
106.7 kg total respectively and both reach Platinum 4. Dumbbell loads use the
per-implement convention shown in the calculator.

If only one side of a round is logged, the same load conversion gives a local
estimate. Stats labels it and also shows a lower confirmed score when present.
The overall rank and shared leaderboard require a complete pair. Each side stays in its recorded round. Very old compacted logs may
have lost side positions before they reached this version.

Warm-ups are separate. One rep uses the actual equivalent load. Two or more
use the Epley estimate, with the rep input capped at 12 for scoring.

The base benchmark equals the movement reference ratio multiplied by 80 kg.
Calisthenics use the same standard body load for
every lifter, scaled by the movement factor. Personal weigh-ins are tracked
separately.

The score formula is `floor(300 × e1RM / setup benchmark in kg)`, bounded
0–999, with existing four divisions and 100 displayed LP per division. Updated
references recalculate derived ranks from unchanged logs; some LP moves up or
down. Shared scores update after sync from an updated client. This remains a game
rating, not a population percentile, technique assessment or calibrated machine
comparison. The separate exercise-realism catalogue audit is still deferred.

## Picker muscle filters

The picker now uses the bodygraph's regional names rather than broad Arms,
Legs and Core chips: Chest, Traps, Mid-back, Lats, Shoulders, Biceps, Triceps,
Forearms, Quads, Hamstrings, Calves, Glutes, Abductors, Adductors, Abs, Obliques
and Lower back, plus All/Conditioning. Abductors now have their own regional
bodygraph rank instead of sharing the Glutes label. This is a regional display
split; the underlying hips contribution to overall rank is still counted once.
Rows still appear for Mid-back and Traps, and crunches for Abs and Obliques.
Legacy broad search terms remain usable. Saved categories/IDs stay unchanged.

## Which workout supplies current LP

For an eligible setup in the weekly split, the latest scored workout supplies
its best working round. Older sessions still supply personal records and lift
history. A newer incomplete one-sided workout can supply a local estimate.
Overall and shared ranks continue to use the most recent confirmed result for
each setup, taking the highest of those current scores in each muscle group.
Editing a saved session preserves its workout time so an earlier session on the
same day cannot become the latest merely because it was edited.

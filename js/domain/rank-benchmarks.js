// Relative difficulty anchors and dates in docs/RANK_CALIBRATION.md.
// Small factual observations, not a copied standards dataset or percentiles.
import {exerciseId} from './exercises.js';
const observations=[
 ['bench-press',1.25,.75,1,['Barbell Bench Press','Close-grip Bench Press','Wide-Grip Barbell Bench Press']],
 ['dumbbell-bench-press',.5,.3,2,['Flat Dumbbell Bench Press','Dumbbell Bench Press']],
 ['incline-bench-press',1,.65,1,['Incline Barbell Press']],
 ['incline-dumbbell-bench-press',.5,.3,2,['Incline Dumbbell Press']],
 ['smith-machine-bench-press',1.25,.7,1,['Smith Machine Bench Press','Smith Machine Close-Grip Bench Press']],
 ['shoulder-press',.8,.5,1,['Overhead Press']],
 ['dumbbell-shoulder-press',.4,.25,2,['Dumbbell Shoulder Press']],
 ['dumbbell-lateral-raise',.2,.15,2,['Dumbbell Lateral Raise']],
 ['lat-pulldown',1,.75,1,['Lat Pulldown','Wide-Grip Lat Pulldown','Underhand Lat Pulldown','V-Bar Pulldown',
   'Close-grip Lat Pulldown','Close-Grip Front Lat Pulldown','Neutral-Grip Lat Pulldown']],
 ['seated-cable-row',1,.75,1,['Seated Cable Row']],
 ['bent-over-row',1,.70,1,['Barbell Row']],
 ['t-bar-row',1,.70,1,['T-Bar Row']],
 ['cable-bicep-curl',.65,.40,1,['Cable Curl']],
 ['tricep-pushdown',.70,.45,1,['Triceps Pushdown','Straight-Bar Triceps Pushdown','V-Bar Triceps Pushdown','Rope Triceps Pushdown']],
 ['reverse-grip-tricep-pushdown',.60,.45,1,['Reverse-Grip Triceps Pushdown']],
 ['cable-overhead-tricep-extension',.55,.35,1,['Cable Overhead Triceps Extension','Rope Overhead Cable Triceps Extension']],
 ['chest-press',1,.55,1,['Chest Press Machine']],
 ['machine-shoulder-press',1,.50,1,['Machine Shoulder Press']],
 ['leg-extension',1.25,1,1,['Leg Extension']],
 ['seated-leg-curl',1,.75,1,['Seated Leg Curl']],
 ['lying-leg-curl',.75,.60,1,['Lying Leg Curl']],
];
const benchmark=(slug,male,female,loads)=>({
 reference:Math.round(((male*loads/1.25+female*loads/.75)/2)*100)/100,
 source:'https://strengthlevel.com/strength-standards/'+slug,
});
export const RANK_BENCHMARKS=new Map(observations.flatMap(([slug,male,female,loads,names])=>
 names.map(name=>[exerciseId(name),benchmark(slug,male,female,loads)])));
export const ROPE_PUSHDOWN = benchmark('tricep-rope-pushdown',.60,.40,1);
export const REVERSE_PULLDOWN = benchmark('reverse-grip-lat-pulldown',1.25,.80,1);

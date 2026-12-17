import { ARM_SIDE_BASES, LEG_SIDE_BASES, SIDE_VARIANTS } from './side-variants.js';
import { BODY_REGION_GROUPS, liftBodyRegions } from './body-regions.js';
import { IMPORTED_EXERCISES, CURATED_EXERCISES } from './catalog-details.js';
import { exerciseDisplayName, exerciseId, exerciseName } from './exercises.js';
import { CARDIO_MACHINE_ALIASES, isCardioMachine, isTimedCardioExercise } from './measurement.js';
import { EXERCISE_SEARCH_ALIASES } from './exercise-aliases.js';
// Original exercise identities plus the pinned offline catalogue expansion.

export const CATEGORIES = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps',
  forearms: 'Forearms', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves', abs: 'Abs',
  lowerback: 'Lower back', hips: 'Hips & glutes', conditioning: 'Conditioning', other: 'Other',
};

export function categoryLabel(cat) {
  return CATEGORIES[cat] || (cat ? String(cat) : 'Other');
}

const LIST = {
  quads: [
    "Barbell Back Squat",
    "Front Squat",
    "Goblet Squat",
    "Bulgarian Split Squat",
    "Walking Lunge",
    "Reverse Lunge",
    "Leg Press",
    "Hack Squat",
    "Leg Extension",
    "Step-up",
    "Sissy Squat",
    "Back Squat",
    "High-Bar Back Squat",
    "Low-Bar Back Squat",
    "Pause Squat",
    "Box Squat",
    "Safety Bar Squat",
    "Zercher Squat",
    "Landmine Squat",
    "Belt Squat",
    "Smith Machine Squat",
    "Smith Machine Hack Squat",
    "Pendulum Squat",
    "V-Squat Machine",
    "Single-Leg Press",
    "Narrow-Stance Leg Press",
    "Wide-Stance Leg Press",
    "Single-Leg Extension",
    "Spanish Squat",
    "Cyclist Squat",
    "Heels-Elevated Goblet Squat",
    "Front-Foot Elevated Split Squat",
    "Rear-Foot Elevated Split Squat",
    "Single-Leg Box Step-Up",
    "Lateral Lunge",
    "Curtsy Lunge",
    "Cossack Squat",
    "Reverse Nordic Curl",
    "Sled Push",
    "Sled Drag",
  ],
  hamstrings: [
    "Romanian Deadlift",
    "Sumo Deadlift",
    "Leg Curl",
    "Seated Leg Curl",
    "Good Morning",
    "Stiff-Leg Deadlift",
    "Dumbbell Romanian Deadlift",
    "Single-Leg Romanian Deadlift",
    "Single-Leg Dumbbell RDL",
    "Single-Leg Cable RDL",
    "Barbell Good Morning",
    "Seated Good Morning",
    "Nordic Hamstring Curl",
    "Glute-Ham Raise",
    "Lying Leg Curl",
    "Standing Leg Curl",
    "Single-Leg Seated Leg Curl",
    "Single-Leg Lying Leg Curl",
    "Cable Pull-Through",
    "Kettlebell Swing",
    "Reverse Hyperextension",
  ],
  back: [
    "Conventional Deadlift",
    "Back Extension",
    "Pull-up",
    "Chin-up",
    "Lat Pulldown",
    "Close-grip Lat Pulldown",
    "Barbell Row",
    "One-arm Dumbbell Row",
    "Seated Cable Row",
    "Chest-supported Row",
    "T-Bar Row",
    "Straight-arm Pulldown",
    "Shrug",
    "Pendlay Row",
    "Seal Row",
    "Meadows Row",
    "Single-Arm Cable Row",
    "Single-Arm Machine Row",
    "Single-Arm Lat Pulldown",
    "Single-Arm Straight-Arm Pulldown",
    "Wide-Grip Lat Pulldown",
    "Neutral-Grip Lat Pulldown",
    "Underhand Lat Pulldown",
    "Assisted Pull-Up",
    "Weighted Pull-Up",
    "Wide-Grip Pull-Up",
    "Neutral-Grip Pull-Up",
    "Inverted Row",
    "TRX Row",
    "Machine High Row",
    "Plate-Loaded Row",
    "Iso-Lateral Row Machine",
    "Cable Face Pull",
    "Dumbbell Pullover",
    "Cable Pullover",
    "Rack Pull",
    "Snatch-Grip Deadlift",
    "Deficit Deadlift",
    "Trap-Bar Deadlift",
    "Single-Arm Dumbbell Row",
    "Single-Arm Landmine Row",
    "Single-Arm Chest-Supported Row",
    "Single-Arm Kneeling Lat Pulldown",
    "Single-Arm Reverse Fly",
    "Single-Arm Face Pull",
    "Single-Arm Shrug",
    "Assisted Pull-Ups",
  ],
  hips: [
    "Hip Thrust",
    "Glute Bridge",
    "Hip Abduction",
    "Hip Adduction",
    "Single-Leg Hip Thrust",
    "Barbell Glute Bridge",
    "Cable Glute Kickback",
    "Single-Leg Cable Kickback",
    "Hip Thrust Machine",
    "Frog Pump",
    "Clamshell",
    "Banded Lateral Walk",
    "Cable Hip Abduction",
    "Cable Hip Adduction",
    "Hip Abduction Machine",
    "Hip Adduction Machine",
  ],
  calves: [
    "Standing Calf Raise",
    "Seated Calf Raise",
    "Single-Leg Calf Raise",
    "Leg Press Calf Raise",
    "Donkey Calf Raise",
    "Tibialis Raise",
    "Seated Tibialis Raise",
  ],
  chest: [
    "Barbell Bench Press",
    "Incline Barbell Press",
    "Incline Dumbbell Press",
    "Dumbbell Floor Press",
    "Push-up",
    "Cable Fly",
    "Pec Deck",
    "Chest Press Machine",
    "Dips",
    "Flat Dumbbell Bench Press",
    "Decline Barbell Bench Press",
    "Decline Dumbbell Press",
    "Smith Machine Bench Press",
    "Smith Machine Incline Bench Press",
    "Smith Machine Decline Press",
    "Machine Incline Chest Press",
    "Machine Decline Chest Press",
    "Single-Arm Chest Press Machine",
    "Single-Arm Cable Fly",
    "Low-to-High Cable Fly",
    "High-to-Low Cable Fly",
    "Cable Crossover",
    "Dumbbell Fly",
    "Incline Dumbbell Fly",
    "Decline Dumbbell Fly",
    "Svend Press",
    "Landmine Press",
    "Deficit Push-up",
    "Incline Push-up",
    "Decline Push-up",
    "Diamond Push-up",
    "Wide Push-up",
    "Weighted Push-up",
    "Assisted Dip",
    "Ring Dip",
    "Single-Arm Machine Chest Press",
  ],
  shoulders: [
    "Overhead Press",
    "Dumbbell Lateral Raise",
    "Cable Lateral Raise",
    "Face Pull",
    "Rear Delt Fly",
    "Arnold Press",
    "Upright Row",
    "Dumbbell Shoulder Press",
    "Seated Dumbbell Shoulder Press",
    "Machine Shoulder Press",
    "Shoulder Press Machine",
    "Push Press",
    "Z Press",
    "Seated Barbell Press",
    "Smith Machine Shoulder Press",
    "Cable Front Raise",
    "Dumbbell Front Raise",
    "Plate Front Raise",
    "Lean-Away Lateral Raise",
    "Machine Lateral Raise",
    "Single-Arm Cable Lateral Raises",
    "Single-Arm Dumbbell Lateral Raise",
    "Single-Arm Machine Lateral Raise",
    "Bent-Over Rear Delt Raise",
    "Reverse Pec Deck",
    "Cable Rear Delt Fly",
    "Single-Arm Cable Rear Delt Fly",
    "Y Raise",
    "Lu Raise",
    "Upright Cable Row",
    "Cable External Rotation",
    "Dumbbell External Rotation",
    "Reverse Chest Fly Machine",
  ],
  biceps: [
    "Dumbbell Curl",
    "Hammer Curl",
    "Preacher Curl",
    "Cable Curl",
    "Concentration Curl",
    "Spider Curl",
    "Bayesian Cable Curl",
    "Incline Dumbbell Curl",
    "EZ-Bar Curl",
    "Drag Curl",
    "Zottman Curl",
    "Rope Hammer Curl",
    "Machine Biceps Curl",
    "Single-Arm Cable Curl",
    "Single-Arm Preacher Curl",
    "Single-Arm Concentration Curl",
  ],
  triceps: [
    "Triceps Pushdown",
    "Overhead Triceps Extension",
    "Skull Crusher",
    "Close-grip Bench Press",
    "Rope Triceps Pushdown",
    "Straight-Bar Triceps Pushdown",
    "V-Bar Triceps Pushdown",
    "Single-Arm Tricep Pushdowns",
    "Single-Arm Reverse-Grip Pushdown",
    "Single-Arm Overhead Cable Extension",
    "Cable Overhead Triceps Extension",
    "Dumbbell Overhead Triceps Extension",
    "Single-Arm Dumbbell Triceps Extension",
    "EZ-Bar Skull Crusher",
    "Dumbbell Skull Crusher",
    "JM Press",
    "Triceps Kickback",
    "Single-Arm Cable Kickback",
    "Bench Dip",
    "Close-Grip Push-up",
    "Assisted Triceps Dip",
    "Machine Triceps Extension",
  ],
  abs: [
    "Plank",
    "Side Plank",
    "Hanging Leg Raise",
    "Cable Crunch",
    "Ab Wheel Rollout",
    "Pallof Press",
    "Russian Twist",
    "Decline Sit-Up",
    "Weighted Crunch",
    "Machine Crunch",
    "Abdominal Crunch Machine",
    "Reverse Crunch",
    "V-Up",
    "L-Sit",
    "Hollow Body Hold",
    "Dead Bug",
    "Bird Dog",
    "Bicycle Crunch",
    "Wood Chop",
    "Cable Wood Chop",
    "Single-Arm Cable Wood Chop",
    "Landmine Rotation",
    "Hanging Knee Raise",
    "Captain’s Chair Knee Raise",
    "Dragon Flag",
    "Stability Ball Rollout",
    "Barbell Rollout",
  ],
  forearms: [
    "Meow Curls",
    "Farmer Carry",
    "Reverse Curl",
    "Wrist Curl",
    "Reverse Wrist Curl",
    "Wrist Roller",
    "Plate Pinch",
    "Dead Hang",
    "Suitcase Carry",
    "Single-Arm Farmer Carry",
    "Reverse Cable Bicep Curls",
  ],
  conditioning: [
    "Jump Rope",
    "Burpee",
    "Mountain Climber",
    "Treadmill Run",
    "Cycling",
    "Elliptical",
    "Rowing Machine",
    "Stair Climber",
    "Ski Erg",
    "Air Bike",
    "Assault Bike",
    "Incline Treadmill Walk",
    "Outdoor Run",
    "Sled Sprint",
    "Battle Ropes",
    "Box Jump",
    "Jumping Jack",
    "High Knees",
    "Burpee Broad Jump",
    "Bear Crawl",
    "Kettlebell Clean and Press",
    "Turkish Get-Up",
    "Single-Arm Kettlebell Swing",
  ],
  lowerback: [
    "45-Degree Back Extension",
  ],
};

// Same rule as the original app: these names are trained one side at a time.
export const UNILATERAL_PATTERN = /\b(?:(?:single|one|1)[- ](?:arm|leg)|unilateral)\b/i;
const EXTRA_UNILATERAL = ['Bulgarian Split Squat', 'Concentration Curl', 'Reverse Chest Fly Machine'];

export function looksUnilateral(name) {
  return UNILATERAL_PATTERN.test(name || '') || EXTRA_UNILATERAL.includes(name);
}

const inferEquipment = name => /smith/i.test(name) ? 'smith machine' : /plate.loaded/i.test(name) ? 'plate-loaded machine' : /cable|pulldown|pushdown|face pull/i.test(name) ? 'cable' : /machine|pec deck|leg press|leg extension|leg curl|hip abduction|hip adduction/i.test(name) ? 'machine' : /dumbbell/i.test(name) ? 'dumbbell' : /barbell|ez.bar|jm press/i.test(name) ? 'barbell' : /kettlebell/i.test(name) ? 'kettlebells' : /band/i.test(name) ? 'bands' : 'other';
const base = Object.entries(LIST).flatMap(([cat, names]) => names.map(name => ({ name, cat, unilateral: looksUnilateral(name), equipment: inferEquipment(name) })));
const details = new Map(IMPORTED_EXERCISES.map(x => [exerciseId(x.name), x]));
for (const x of CURATED_EXERCISES) {
  const source = x.sourceMatch ? IMPORTED_EXERCISES.find(y => y.sourceId === x.sourceMatch) : null;
  details.set(exerciseId(x.name), { ...source, ...x });
}
// Keep new guide entries separate from the pinned import.
for (const [name, cat, equipment, terms, setup, motion] of [
  ["Incline Treadmill Jog","conditioning","machine","","Set a positive treadmill incline.","Jog on a raised belt with a short, steady stride."],
  ["Incline Treadmill Run","conditioning","machine","","Set a positive treadmill incline.","Run uphill with alternating arm drive and a slight forward lean."],
  ["Decline Treadmill Walk","conditioning","machine","","Use a treadmill that supports a negative grade.","Walk downhill with short steps on a gently descending belt."],
  ["Decline Treadmill Run","conditioning","machine","","Use a treadmill that supports a negative grade.","Run at a controlled pace down the slope."],
  ["Treadmill Sprint","conditioning","machine","","Start on a level treadmill at a comfortable pace.","Use a brief fast running interval followed by recovery."],
  ["Treadmill Intervals","conditioning","machine","","Start on a level treadmill at a comfortable pace.","Alternate work and recovery speeds. Record the full block."],
  ["Treadmill Sled Push","conditioning","machine","","Use a treadmill with a dedicated resisted push mode.","Hold both push bars and drive the resisted belt back."],
  ["Treadmill Parachute Run","conditioning","machine","","Use the dedicated parachute mode and its compatible harness.","Run against the resistance of the waist tether."],
  ["Curved Treadmill Walk","conditioning","machine","","Stand on the curved, self-powered treadmill.","Walk at a steady cadence, powering the belt with each step."],
  ["Curved Treadmill Jog","conditioning","machine","","Stand on the curved, self-powered treadmill.","Jog at an easy pace on the self-powered belt."],
  ["Curved Treadmill Sprint","conditioning","machine","","Stand on the curved, self-powered treadmill.","Drive the belt through a short sprint and recover."],
  ["Curved Treadmill Sled Push","conditioning","machine","","Use a treadmill with a dedicated resisted push mode.","Brace both hands on the push bars and drive the resisted belt back."],
  ["Manual Treadmill Walk","conditioning","machine","","Use a non-motorized flat-belt treadmill rated for this activity.","Walk on the straight, self-powered belt."],
  ["Manual Treadmill Run","conditioning","machine","","Use a non-motorized flat-belt treadmill rated for this activity.","Run on the straight, self-powered belt."],
  ["Indoor Cycling","conditioning","machine","","Adjust the saddle and secure both feet on the pedals.","Pedal on the studio bike with hands on the forward bars."],
  ["Revolving Stair Mill", "conditioning", "machine", "StairMaster,StepMill,8Gx", "Stand on the revolving stairs facing the console.", "Step onto consecutive treads as the staircase descends."],
  ["Vertical Climber", "conditioning", "machine", "VersaClimber,vertical climbing", "Place each foot on a pedal and hold both sliding grips.", "Alternate the high and low positions in a steady climbing rhythm."],
  ["Inclined Ladder Climber", "conditioning", "machine", "Jacobs Ladder,JLX", "Face the inclined ladder with both feet supported on rungs.", "Alternate hands and feet as the ladder moves."],
  ["Recumbent Stepper", "conditioning", "machine", "NuStep,seated stepper", "Sit against the backrest with both feet supported.", "Alternate straight pushes on the pedals and move the handles with them."],
  ["Recumbent Elliptical", "conditioning", "machine", "seated elliptical,Octane xR6", "Sit back and place each foot on its platform.", "Follow the oval pedal path while alternating the handles."],
  ["Lateral Elliptical", "conditioning", "machine", "LateralX,lateral trainer", "Stand on the platforms holding both handles.", "Follow the side-to-side stride as the pedals change height."],
  ["Arc Trainer", "conditioning", "machine", "total body arc trainer", "Stand on the pedals and take the moving grips.", "Sweep each foot through the curved path in turn."],
  ["Continuous Rope Pull", "conditioning", "machine", "Ropeflex,endless rope,Marpo", "Face the loop with one hand above the other.", "Pull down hand over hand and reach back up in turn."],
  ["Kneeling Machine Leg Curl", "hamstrings", "machine", "kneeling hamstring curl", "Support one knee on the pad and position the working ankle at the roller.", "Bend the working knee to raise the roller and lower it under control. Repeat on the other side."],
  ["Four-Way Neck Machine", "other", "machine", "4 way neck,neck flexion machine", "The illustration shows the forward-facing pad setting.", "The head moves against the pad while the torso stays supported."],
  ["Wall Ball Shot", "conditioning", "medicine ball", "wall balls", "Hold the ball at chest height in a squat facing the target.", "Stand and send the ball up toward the target. Catch it at chest height."],
  ["Sandbag Walking Lunge", "quads", "other", "sandbag lunge", "Hug the sandbag against your chest.", "Step into a lunge, stand and continue with the other leg."],
  ["Barbell Thruster", "quads", "barbell", "front squat to press", "Squat with the bar across the front of your shoulders.", "Stand and continue into an overhead press. Return the bar to the shoulders."],
  ["Burpee Box Jump-Over", "conditioning", "other", "burpee box jump over", "Perform a burpee facing the box.", "Jump onto the box with both feet and descend on the opposite side."],
  ["Wall Walk", "shoulders", "body only", "wall walks", "Start in a plank with feet at the wall.", "Walk feet up and hands toward the wall, then reverse."],
  ["Handstand Walk", "shoulders", "body only", "handstand walking", "Begin in a balanced handstand.", "Transfer weight from one hand to the other as you step forward."],
  ["Toes-to-Bar", "abs", "body only", "toes to bar,T2B", "Hang from a horizontal bar.", "Raise both feet toward the bar and lower them together."],
  ["GHD Sit-Up", "abs", "machine", "glute ham developer sit up", "Sit on the pad with feet secured at the rollers.", "Bring your torso up toward your feet and return under control."],
  ["Medicine Ball Clean", "conditioning", "medicine ball", "med ball clean", "Stand over the ball and take it with both hands.", "Extend the hips, receive the ball at chest level in a squat and stand."],
  ["Copenhagen Adduction", "hips", "body only", "Copenhagen plank", "Support the upper leg on the bench and rest on the lower forearm.", "Lift the hips into a side plank and draw the lower leg up. Repeat on both sides."],
]) {
  const entry = { name, cat, equipment, aliases: terms ? terms.split(',') : [], instructions: [setup, motion],
    unilateral: ['Kneeling Machine Leg Curl', 'Copenhagen Adduction'].includes(name) };
  base.push(entry);
  details.set(exerciseId(name), entry);
}
const known = new Set(base.map(x => exerciseId(x.name)));
const extraSearchAliases = new Map([
  ['Machine Preacher Curls', ['stack preacher curl','preacher machine','preacher curl machine']],
  ['Abdominal Crunch Machine', ['ab crunch machine','fixed pelvis crunch']],
  ['Total Abdominal Machine', ['dual action total abdominal']],
  ['Walking, Treadmill', ['walk on treadmill']],
  ['Reverse Chest Fly Machine', ['reverse fly', 'reverse fly machine', 'pec deck reverse fly', 'reverse pec deck', 'reverse pec deck fly', 'rear delt machine', 'rear delt fly machine']],
  ['Reverse Pec Deck', ['reverse fly', 'reverse fly machine', 'pec deck reverse fly', 'reverse pec deck fly', 'rear delt machine', 'rear delt fly machine']],
  ['Cable Rear Delt Fly', ['cable reverse fly', 'reverse fly', 'Kinesis One rear delt fly', 'M5800']],
  ['Chest Press Machine', ['machine chest press']],
  ['Machine Incline Chest Press', ['incline chest press machine']],
  ['Cable Shrug', ['standing cable shrug', 'low cable shrug']],
  ['Cable Curl', ['cable biceps curl']],
  ['Single-Arm Tricep Pushdowns', ['single arm cable triceps pushdown']],
  ['Seated Lumbar Extension Machine', ['seated back extension', 'Lower Back Machine', 'stack back extension', 'lumbar extension']],
  ['Lying Leg Curl', ['lying hamstring curl', 'lying hamstring machine', 'lying hamstring']],
  ['Reverse Cable Bicep Curls', ['reverse cable curl']],
  ['Cable Wrist Flexion', ['supported cable wrist flexion']],
  ['Cable Wrist Extension', ['supported cable wrist extension']],
  ['Smith Machine Incline Bench Press', ['smith incline chest press', 'smith incline press']],
  ['Smith Machine Shoulder Press', ['smith shoulder press']],
  ['Plate-Loaded Triceps Dip', ['plate loaded dip machine', 'plate loaded dip']],
  ['Single-Arm Cable Lateral Raises', ['single arm cable lateral raise']],
  ['Incline Dumbbell Curl', ['recline curl', 'reclined curl']],
  ['JM Press', ['JM bench press', 'JM triceps press', 'smith jm press', 'smith machine jm press']],
  ['Lying T-Bar Row', ['chest supported t bar row', 'wide grip chest supported t bar row', 'plate loaded t bar row']],
  ['Leg Press', ['horizontal leg press', 'weight stack leg press']],
  ['Hip Abduction', ['seated abductor machine', 'seated outer thigh machine']],
  ['Hip Adduction', ['seated adductor machine', 'seated inner thigh machine']],
  ['Lat Pulldown', ['lat machine', 'cable lat machine']],
  ['Seated Cable Row', ['low pulley row', 'seated pulley row']],
  ['Pec Deck', ['pectoral machine', 'dual pectoral reverse fly']],
  ['Reverse Pec Deck', ['reverse fly machine', 'dual pectoral reverse fly']],
  ['Machine Biceps Curl', ['arm curl machine', 'selectorized arm curl']],
  ['Machine Triceps Extension', ['arm extension machine', 'selectorized arm extension']],
  ['Lying Leg Curl', ['prone leg curl', 'prone hamstring curl']],
  ['Plate-Loaded Decline Chest Press', ['wide chest press', 'plate loaded wide chest press', 'decline path wide chest press']],
  ['Plate-Loaded Preacher Curl', ['plate loaded biceps machine']],
  ['Plate-Loaded Standing Calf Raise', ['plate loaded calf machine']],
  ['Chest Press Machine', ['selectorized chest press']],
  ['Machine Shoulder Press', ['selectorized shoulder press']],
]);
for (const x of [...IMPORTED_EXERCISES, ...CURATED_EXERCISES]) {
  const id = exerciseId(x.name);
  if (!known.has(id)) { base.push({ ...x, unilateral: x.unilateral ?? looksUnilateral(x.name) }); known.add(id); }
}
// Equipment describes the station in the guide, not every implement that
// could be used for a similarly named movement. Preserve the stored names.
const equipmentReview = new Map();
function classify(equipment, names) {
  for (const name of names) equipmentReview.set(name,equipment);
}
classify('barbell', [
  'Back Squat','High-Bar Back Squat','Low-Bar Back Squat','Pause Squat','Safety Bar Squat',
  'Landmine Squat','Cyclist Squat','Pendlay Row','Seal Row','Meadows Row','Snatch-Grip Deadlift',
  'Landmine Press','Push Press','Reverse Curl','Wrist Curl','Reverse Wrist Curl',
]);
classify('smith machine',['JM Press','Chair Squat','Lunge Sprint']);
classify('machine',['Assisted Pull-Up','Assisted Pull-Ups','Assisted Dip','Assisted Triceps Dip']);
classify('plate-loaded machine',[
  'Lying T-Bar Row','V-Squat Machine','Narrow-Stance Leg Press','Wide-Stance Leg Press',
  'Leg Press Calf Raise','Narrow Stance Hack Squats',
]);
classify('dumbbell',[
  'Chest-supported Row','Single-Arm Chest-Supported Row','Incline Bench Pull','Single-Arm Reverse Fly',
  'Single-Arm Shrug','Single-Arm Preacher Curl','Single-Arm Concentration Curl',
  'Rear Delt Fly','Bent-Over Rear Delt Raise','Lean-Away Lateral Raise',
]);
classify('e-z curl bar',['Close-Grip EZ Bar Curl','Decline EZ Bar Triceps Extension','Skull Crusher']);
classify('weight plate',['Plate Front Raise','Car Drivers','Svend Press','Reverse Plate Curls','Plate Pinch',
  'Plate Twist','Standing Olympic Plate Hand Squeeze','Lying Face Down Plate Neck Resistance','Lying Face Up Plate Neck Resistance']);
classify('bands',['Band Assisted Pull-Up','Seated Band Hamstring Curl','Weighted Sit-Ups - With Bands','Spanish Squat']);
classify('exercise ball',['Stability Ball Rollout','Crunch - Legs On Exercise Ball']);

// Earlier versions logged one undifferentiated row for these movements.
// New entries explicitly save both sides. A missing flag on old logs still
// means unpaired rows, including when a previous performance is repeated.
const pairedDefaults = new Set([
  'Cable Hip Adduction','Cable Hip Abduction','Cable Glute Kickback','Standing Leg Curl',
  'Cable Internal Rotation','Cable External Rotation','Shotgun Row','Bent Over Low-Pulley Side Lateral',
  'Cable Front Raise','Meadows Row','Lean-Away Lateral Raise','Kettlebell Pistol Squat',
  'Kettlebell Clean and Press','Kettlebell Dead Clean','Bottoms-Up Clean From The Hang Position',
  'Kettlebell Turkish Get-Up (Lunge style)','Kettlebell Turkish Get-Up (Squat style)',
  'Turkish Get-Up','Smith Machine Pistol Squat','Kettlebell Seesaw Press',
  'Front-Foot Elevated Split Squat','Rear-Foot Elevated Split Squat','Bodyweight Split Squat',
]);
const cardioSteps = {
  'Incline Treadmill Walk':['Select an uphill grade on a powered treadmill.', 'Walk at a steady pace with alternating strides.'],
  'Ski Erg':['Face the station with one overhead handle in each hand.', 'Pull both handles down together, then let both cables retract.'],
  'Assault Bike':['Sit on the fan bike with both feet on the pedals.', 'Pedal while alternating the push and pull of the handles.'],
  'Outdoor Run':['Choose a clear route.', 'Run at a steady pace and record elapsed time.'],
};
export const CATALOG = base.map(x => {
  const original = details.get(exerciseId(x.name));
  // The imported Air Bike record is a floor crunch. This app tracks Air Bike as timed cardio.
  const detail = x.name === 'Air Bike' ? { ...details.get('assault bike'), images: [], sourceName: 'Fan bike',
    instructions: ['Use the fan-resistance cycle with moving handles.', 'Pedal while alternating the push and pull of the handles.'] } : original;
  const equipment = equipmentReview.get(x.name) || detail?.equipment || x.equipment;
  return { ...detail, ...x, equipment: isCardioMachine(x.name) ? 'machine' : equipment,
    ...(!x.unilateral && pairedDefaults.has(x.name) ? {unilateral:true, legacyUnpaired:true} : {}),
    ...(equipment==='dumbbell' && equipmentReview.has(x.name) ? {legacyTotalLoad:true} : {}),
    aliases: [...(detail?.aliases || []), ...(detail?.sourceName ? [detail.sourceName] : []), ...(CARDIO_MACHINE_ALIASES[x.name] || []), ...(extraSearchAliases.get(x.name) || [])],
    instructions: cardioSteps[x.name] || detail?.instructions || [], images: detail?.images || [],
    primaryMuscles: detail?.primaryMuscles || [x.cat], secondaryMuscles: detail?.secondaryMuscles || [],
  };
});
// These versions are for independent-arm machines. Keep bilateral images out of the side-specific entries.
for (const name of ARM_SIDE_BASES) {
  const source = CATALOG.find(x => x.name === name);
  CATALOG.push({ name: 'Single-Arm ' + name, modeVariantOf: name, cat: source.cat, equipment: source.equipment,
    unilateral: true, aliases: ['one arm ' + name, 'independent arm ' + name],
    primaryMuscles: [...source.primaryMuscles], secondaryMuscles: [...source.secondaryMuscles],
    images: [], instructions: ['Use a machine with independently moving arms. Record both arms separately.', ...source.instructions],
  });
}
// Curated execution variants use their own IDs; do not borrow bilateral media.
for(const name of LEG_SIDE_BASES){
 const source=CATALOG.find(e=>e.name===name);
 CATALOG.push({...source,name:'Single-Leg '+name,modeVariantOf:name,unilateral:true,
  aliases:['one leg '+name,'single legged '+name],images:[],
  instructions:['Use a machine that supports single-leg execution. Keep your hips supported, move through a controlled range without bouncing, and repeat the same working sets on each leg.']});
}
// Only call a station a stack if the movement has a known stack version.
// "machine" also covers benches, assisted stations and cardio in old plans.
const stackStations = new Set([
  'Leg Press','Single-Leg Press','Leg Extension','Single-Leg Extension','Seated Leg Curl','Lying Leg Curl',
  'Hip Abduction','Hip Adduction','Hip Thrust Machine','Stack Calf Raise','Pec Deck','Reverse Pec Deck',
  'Chest Press Machine','Machine Incline Chest Press','Machine Shoulder Press','Machine Lateral Raise',
  'Abdominal Crunch Machine','Total Abdominal Machine','Seated Lumbar Extension Machine','Machine Preacher Curls',
  'Machine Low Row','Machine Lat Pulldown','Vertical Traction Machine','Rear Delt Row Machine','Rotary Torso Machine',
  'Selectorized Squat','Glute Press Machine','Standing Hip Abduction Machine','Standing Hip Adduction Machine',
  'Standing Hip Flexion Machine','Standing Hip Extension Machine',
]);
export const usesWeightStack = entry => entry.equipment === 'machine' &&
  (stackStations.has(entry.name) || stackStations.has(entry.name.replace(/^Single-(?:Arm|Leg) /,'')));

export const EQUIPMENT_FILTERS = ['All equipment', ...new Set(CATALOG.map(x => x.equipment))];

// Legacy broad search terms remain supported; visible filters follow the bodygraph.
export const MUSCLE_GROUPS = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', triceps: 'Arms', biceps: 'Arms', forearms: 'Arms',
  quads: 'Legs', hamstrings: 'Legs', calves: 'Legs', hips: 'Legs', abs: 'Core', lowerback: 'Core', conditioning: 'Conditioning',
};
export const GROUP_FILTERS = ['All', ...BODY_REGION_GROUPS.map(([,label])=>label), 'Conditioning'];
const regionNames=new Map(BODY_REGION_GROUPS);
const entriesById=new Map(CATALOG.map(e=>[exerciseId(e.name),e]));
const sideBases=new Map(SIDE_VARIANTS.flatMap(([both,one,,aliases=[]])=>[both,one,...aliases].map(name=>[exerciseId(name),both])));
export function catalogueRegionLabels(entry){
 const id=exerciseId(entry.name),base=entriesById.get(exerciseId(sideBases.get(id)||entry.name))||entry;
 const muscle=/upright[ -]row|rear[ -]delt[ -]fly/i.test(entry.name)?'shoulders':exerciseId(base.name)==='two arm kettlebell clean'?'hamstrings':base.cat;
 return liftBodyRegions({name:entry.name,muscle}).map(id=>regionNames.get(id)||categoryLabel(id));
}

const canonicalEntries = new Map(CATALOG.map(x => [x.name, x]));
const searchText = value => String(value || '').normalize('NFKD').toLowerCase()
  .replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/\b(t) (bar)\b|\b(pull|push|chin) (ups?|downs?)\b/g, part => part.replace(' ', ''))
  .replace(/\b(db|d b|dumbells?)\b/g, 'dumbbell')
  .replace(/\b(bb|b b)\b/g, 'barbell')
  .replace(/\b(tricep|bicep)\b/g, '$1s')
  .trim();

const termsOf = phrases => [...new Set(phrases.filter(Boolean).flatMap(phrase => phrase.split(' ')))];
const searchIndex = CATALOG.map(entry => {
  const title = searchText(entry.name);
  const broadGroup = MUSCLE_GROUPS[entry.cat];
  const groups = catalogueRegionLabels(entry);
  if (broadGroup && !GROUP_FILTERS.includes(broadGroup)) groups.push(broadGroup);
  const tags = [entry.kind, usesWeightStack(entry) ? 'stack' : '', isTimedCardioExercise(entry.name) ? 'cardio' : '', ...groups, ...[entry.cat, ...entry.primaryMuscles, ...entry.secondaryMuscles]
    .flatMap(muscle => [muscle, categoryLabel(muscle), MUSCLE_GROUPS[muscle]])].map(searchText);
  const display = searchText(exerciseDisplayName(entry.name));
  const preferred = (EXERCISE_SEARCH_ALIASES.get(entry.name) || []).map(searchText);
  const aliases = [...new Set(entry.aliases.map(searchText))].filter(alias => alias && alias !== title && !tags.includes(alias));
  const phrases = [...new Set([title, display, ...preferred, ...aliases])];
  const names = termsOf(phrases);
  return { entry, id: exerciseId(entry.name), groups, title, display, preferred, aliases, phrases, names, terms: termsOf([...names, searchText(entry.equipment), ...tags]) };
});
const searchEntries = new Map(searchIndex.map(item => [item.entry.name, item]));

function exactScore(item, text) {
  if (!item || !text) return 0;
  if (item.preferred.includes(text)) return 110;
  if (item.title === text || item.display === text) return 100;
  if (item.aliases.includes(text)) return 90;
  return 0;
}

function equipmentPhrase(query, equipment) {
  return equipment && equipment !== 'All equipment' ? searchText(equipment) + ' ' + query : '';
}

export function matchesCatalogueName(name, query, equipment) {
  const item = searchEntries.get(name), text = searchText(query);
  return !!text && (exactScore(item, text) > 0 || exactScore(item, equipmentPhrase(text, equipment)) > 0);
}

export function matchesCatalogueSpelling(name, query) {
  const item = searchEntries.get(name), text = searchText(query);
  return !!item && text.length >= 5 && [item.title, item.display, ...item.preferred].some(phrase => oneEdit(phrase, text));
}

export function matchesCataloguePhrase(name, query) {
  const phrase = searchText(query);
  return phrase.includes(' ') && !!searchEntries.get(name)?.phrases.some(label => (' ' + label + ' ').includes(' ' + phrase + ' '));
}

function matchesTerm(term, word) {
  return term.startsWith(word) || (word.length > 3 && word.endsWith('s') && term === word.slice(0, -1));
}

function searchScore(item, query, words, qualified) {
  const exact = exactScore(item, query);
  if (exact) return exact;
  if (exactScore(item, qualified)) return 88;
  if (item.title === query + 's' || query === item.title + 's') return 85;
  if (item.preferred.some(phrase => phrase.startsWith(query + ' '))) return 74;
  if (item.title.startsWith(query + ' ') || item.display.startsWith(query + ' ')) return 70;
  if (item.phrases.some(phrase => (' ' + phrase + ' ').includes(' ' + query + ' '))) return 60;
  if (item.phrases.some(phrase => phrase.startsWith(query))) return 50;
  if (words.every(word => item.names.some(term => matchesTerm(term, word)))) return 20;
  if (words.every(word => item.terms.some(term => matchesTerm(term, word)))) return 10;
  return 0;
}

// Accept a missing letter, extra letter, substitution or adjacent transposition.
// Restrict this fallback to named exercises and apply it only when search found nothing.
function oneEdit(term, word) {
  if (Math.abs(term.length - word.length) > 1) return false;
  let index = 0;
  while (index < term.length && term[index] === word[index]) index++;
  const a = term.slice(index), b = word.slice(index);
  if (a.length !== b.length) return a.length > b.length ? a.slice(1) === b : b.slice(1) === a;
  return a.slice(1) === b.slice(1) || (a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2));
}

export function searchCatalog(query, group = 'All', equipment = 'All equipment') {
  const text = searchText(query);
  const words = text ? text.split(' ') : [];
  const qualified = equipmentPhrase(text, equipment);
  const eligible = searchIndex.filter(item =>
    (group === 'All' || item.groups.includes(group)) &&
    (equipment === 'All equipment' || item.entry.equipment === equipment));
  let matches = eligible;
  if (words.length) {
    const ranked = eligible.map(item => ({ item, score: searchScore(item, text, words, qualified) }));
    const floor = words.length > 1 && ranked.some(hit => hit.score >= 85) ? 50 : 1;
    matches = ranked.filter(hit => hit.score >= floor)
      .sort((a, b) => b.score - a.score || a.item.display.length - b.item.display.length)
      .map(hit => hit.item);
    if (!matches.length && words.some(word => word.length >= 4)) {
      matches = eligible.flatMap(item => {
        const missing = words.filter(word => !item.names.some(term => matchesTerm(term, word)));
        if (missing.length !== 1 || missing[0].length < 4 || !item.names.some(term => oneEdit(term, missing[0]))) return [];
        const closePhrase = [item.title, item.display, ...item.preferred].some(phrase => oneEdit(phrase, text));
        return [{item, closePhrase}];
      }).sort((a, b) => Number(b.closePhrase) - Number(a.closePhrase) || a.item.display.length - b.item.display.length)
        .map(hit => hit.item);
    }
  }
  const seen = new Set();
  return matches.filter(item => !seen.has(item.id) && seen.add(item.id))
    .map(({ entry }) => canonicalEntries.get(exerciseName(entry.name)) || { ...entry, name: exerciseName(entry.name) });
}

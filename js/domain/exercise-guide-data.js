import { ATTACHMENTS, setupAttachments } from './attachments.js';
import { CATALOG, CATEGORIES, MUSCLE_GROUPS, categoryLabel } from './catalog.js';
import { EXERCISE_SEARCH_ALIASES } from './exercise-aliases.js';
import { exerciseFamily } from './exercise-families.js';
import { exerciseDisplayName, exerciseId, exerciseName } from './exercises.js';
import { MOVEMENTS, equipmentLabel, movementFor } from './movement-groups.js';

const entries = new Map();
for (const entry of CATALOG) {
  const id = exerciseId(entry.name);
  if (!entries.has(id) || exerciseName(entry.name) === entry.name) entries.set(id, entry);
}

const guideCache = new Map();
const lowerBodySource = 'https://www.acefitness.org/resources/pros/expert-articles/5028/6-lower-body-exercises-to-do-instead-of-squats/';
// A few source-reviewed summaries. The exact machine and exercise identity
// matter. The old Leg Press photos show a sled, not the selectorized setup.
const reviewed = {
  'single arm cable fly': {
    source:'https://www.youtube.com/watch?v=6svKUFLUEYM',
    steps:['Stand side-on to one pulley. Connect one handle or cuff on the working side.',
      'With a slight bend in that elbow, bring the arm across your chest. Return slowly, then repeat on the other side.'],
  },
  't bar row': {
    source:'https://www.roguefitness.com/rogue-cg-1-cable-landmine-attachment',
    steps:['Use a secured landmine with a row handle. Straddle the bar and hold a matching pair of grips with both hands.',
      'Hinge at the hips and keep your torso steady. Pull the handle toward your torso and lower it under control.'],
  },
  'seated cable row': {
    source:'https://www.seannal.com/BodyTransformationBlueprint/exercisedatabase182/back/seated-cable-row.html',
    steps:['Sit facing the low pulley with your feet supported. Hold the selected attachment with both hands.',
      'Pull toward your torso without rocking back. Return the attachment slowly.'],
  },
  'machine high row': {
    source:'https://www.panattasport.com/en/free-weight-special/high-row/',
    steps:['Set the seat so you can reach both handles. Use the same hand position on each side.',
      'Pull the handles down toward your torso and return along the machine’s path under control.'],
  },
  'chest press machine': {
    source:'https://www.lifefitness.com/en-us/catalog/strength-training/selectorized/axiom-series-chest-press',
    steps:['Adjust the seat to bring the handles to chest height. Use matching grips on the two sides.',
      'Keep your back supported as you press forward. Return slowly to the starting position.'],
  },
  'plate loaded shoulder press': {
    source:'https://bh.fitness/en/equipment/plr-studio-en/strength/plr090/',
    steps:['Adjust the seat so the handles start near shoulder height. Choose a matching pair of handles.',
      'Keep your back against the pad. Press the handles up and lower them under control.'],
  },
  'leg press': {
    source:'https://www.acefitness.org/resources/everyone/exercise-library/154/seated-leg-press/', replaceMedia:true,
    steps:['Sit with your back and pelvis against the pad. Adjust the seat so your knees are bent and your heels rest flat on the platform.',
      'Press the platform away without locking your knees. Reverse slowly, keeping your pelvis against the seat.'],
    mistakes:['Locking the knees at the end of the press.', 'Letting the pelvis lift from the seat as the platform comes back.'],
  },
  'bulgarian split squat': {
    source:'https://www.nasm.org/resource-center/exercise-library/bulgarian-split-squat',
    steps:['Stand facing away from a bench and rest your rear foot on it. Plant your front foot firmly on the floor.',
      'Bend your front hip and knee to lower. Press through the front leg to stand, then finish the set before changing sides.'],
    mistakes:['Using a load that makes it hard to keep your balance.', 'Allowing the front knee to fall inward.'],
  },
  'step up': { source:lowerBodySource, steps:['Plant one foot on a stable step. Drive through that foot to bring yourself up.',
    'Step down under control and repeat on the other side.'] },
  'reverse lunge': { source:lowerBodySource, steps:['Start tall with your feet hip-width apart. Step backward and bend both knees to lower.',
    'Press through the front foot to come back to standing.'] },
};
// Keep short, exercise-specific setup cues separate from the imported data.
// In particular, do not copy instructions for two arms to a one-arm machine.
function reviewSteps(names, source, ...steps) {
  for (const name of names.split('|')) reviewed[exerciseId(name)] = {source,steps};
}
const strengthLog = page => 'https://www.strengthlog.com/' + page + '/';
reviewSteps('Lat Pulldown',strengthLog('lat-pulldown-variations'),
  'Sit facing the high pulley with your thighs under the pad. Take the selected attachment in both hands.',
  'Draw your elbows down toward your sides, then let the attachment rise under control.');
reviewSteps('Close-grip Lat Pulldown|Close-Grip Front Lat Pulldown',strengthLog('neutral-close-grip-lat-pulldown'),
  'Use the close handle on the overhead cable. Secure your thighs under the pad.',
  'Pull toward your upper chest with your elbows close to your sides. Return slowly.');
reviewSteps('Neutral-Grip Lat Pulldown',strengthLog('neutral-close-grip-lat-pulldown'),
  'Select parallel handles and hold them with your palms facing each other.',
  'Draw the handles toward your upper chest. Keep the same grip as you return.');
reviewSteps('Single-Arm Kneeling Lat Pulldown','https://liftag.fit/exercises/kneeling-single-arm-lat-pulldown',
  'Kneel facing a high pulley with one handle in the working hand.',
  'Pull the elbow down toward your ribs. Return slowly and repeat on the other side.');
reviewSteps('Single-Arm Cable Row','https://fitvibe.gr/en/askiseis/single-arm-standing-low-cable-row-1341',
  'Face the pulley in a stable stance with a single handle in one hand.',
  'Draw your elbow back, keeping your torso steady. Return and repeat on the other side.');
reviewSteps('Single-Arm Straight-Arm Pulldown','https://dcft.hohl.dev/en/exercises/single-arm-straight-arm-pulldown/',
  'Face the high pulley and take the attachment in one hand.',
  'Keep a slight bend in the elbow as you sweep the arm down toward your hip. Return and switch sides.');
reviewSteps('Cable Pullover|Straight-arm Pulldown','https://www.muscleandstrength.com/exercises/straight-arm-lat-pull-down.html',
  'Face the high pulley with both hands on the attachment.',
  'Keep the angle at your elbows steady as you pull in an arc toward your thighs. Reverse the arc slowly.');
reviewSteps('Cable Face Pull',strengthLog('face-pull'),
  'Face the cable with a rope end in each hand.',
  'Draw the rope toward your face, separating the ends as your elbows move back. Return slowly.');
reviewSteps('Single-Arm Face Pull','https://www.ugokuhealth.com/exercises/cable-face-pull',
  'Face the pulley with one hand on the attachment at about face height.',
  'Pull toward the same side of your face. Return without rotating your torso and repeat on the other side.');
reviewSteps('Cable Glute Kickback',strengthLog('cable-glute-kickback'),
  'Connect one ankle cuff to the low pulley and face the machine. Hold the frame for balance.',
  'Move the working leg behind you, keeping the rest of your body steady. Return and switch legs.');
reviewSteps('Cable Hip Abduction',strengthLog('cable-machine-hip-abduction'),
  'Stand sideways to the low pulley. Attach the cuff to the ankle farther from the machine.',
  'Move that leg out to the side, return under control and switch legs.');
reviewSteps('Single-Leg Cable RDL','https://lifvo.com/exercises/single-leg-cable-romanian-deadlift/',
  'Face a low cable with one handle and stand on the working leg.',
  'Hinge at the hip as the free leg travels behind you. Stand back up and repeat on the other side.');
reviewSteps('Cable Fly',strengthLog('standing-cable-chest-fly'),
  'Stand between two pulleys at chest height with one attachment on each side.',
  'Bring your arms together in front of your chest in an arc. Return with a slight bend in both elbows.');
reviewSteps('Low-to-High Cable Fly',strengthLog('standing-cable-chest-fly'),
  'Start between two low pulleys with your arms out to the sides.',
  'Sweep both arms upward and inward toward your upper chest. Return along the same path.');
reviewSteps('High-to-Low Cable Fly',strengthLog('standing-cable-chest-fly'),
  'Start between two high pulleys with your arms out to the sides.',
  'Sweep both arms downward and inward toward your lower chest. Return along the same path.');
reviewSteps('Cable Lateral Raise',strengthLog('cable-lateral-raise'),
  'Use both low pulleys with a handle or cuff on each side. Choose the single-arm version for one cable.',
  'Raise your arms out to the sides, then lower them under control.');
reviewSteps('Cable External Rotation',strengthLog('cable-external-shoulder-rotation'),
  'Stand sideways with the pulley at elbow height and the working arm farther from the stack.',
  'Keep your elbow bent and close to your side. Rotate your forearm outward, then return slowly.');
reviewSteps('Bayesian Cable Curl',strengthLog('bayesian-curl'),
  'Face away from two low pulleys with one handle per hand and your upper arms slightly behind you.',
  'Bend your elbows to curl the handles, then lower under control. Use the single-arm version for one cable.');
reviewSteps('Straight-Bar Triceps Pushdown',strengthLog('tricep-pushdown-with-bar'),
  'Face a high cable holding the straight bar with palms down.',
  'Keep your upper arms close to your sides while straightening your elbows. Let the bar rise slowly.');
reviewSteps('Cable Overhead Triceps Extension',strengthLog('overhead-cable-triceps-extension-upper-position'),
  'Face away from the pulley with both hands on the attachment behind your head.',
  'Keep your upper arms steady as you extend your elbows and return under control.');
reviewSteps('Single-Arm Cable Kickback','https://www.motra.com/exercises/singleArmCableTricepKickback',
  'Hinge forward facing the cable with one arm bent and your upper arm beside your torso.',
  'Straighten the working elbow, then bend it again slowly. Repeat on the other side.');
reviewSteps('Cable Wood Chop','https://today.tmcc.org.sg/rotational-exercises/',
  'Stand sideways to a high pulley with both hands on one handle.',
  'Guide the handle diagonally toward the opposite hip. Return slowly and repeat facing the other way.');
reviewSteps('Single-Arm Cable Wood Chop','https://www.majorfitness.com/blogs/training-tips/cable-machine-workouts',
  'Stand sideways to a high pulley with one hand on the handle and the other hand free.',
  'Draw the handle diagonally across your body. Return slowly and change sides.');
reviewSteps('Assisted Pull-Up|Assisted Pull-Ups',strengthLog('assisted-pull-up'),
  'Select the assistance and use the support pad. Take a matching pair of overhead handles.',
  'Pull yourself upward and lower under control. Log the assistance shown on the machine.');
reviewSteps('Assisted Dip|Assisted Triceps Dip',strengthLog('assisted-dips'),
  'Set the assistance, use the support pad and take the matching dip handles.',
  'Bend your elbows to lower, then press back up. Record the assistance setting.');
reviewSteps('Machine Incline Chest Press|Machine Decline Chest Press',strengthLog('machine-chest-press'),
  'Set the seat to align the handles with your chest. Choose matching grips and keep your back supported.',
  'Press along the path of the machine. Control the return to the start.');
reviewSteps('Single-Arm Chest Press Machine|Single-Arm Machine Chest Press|Single-Arm Plate-Loaded Chest Press|Single-Arm Plate-Loaded Incline Chest Press|Single-Arm Plate-Loaded Decline Chest Press',
  'https://www.lifefitness.com/en-us/catalog/strength-training/plate-loaded/plate-loaded-iso-lateral-bench-press',
  'Use a press with independently moving arms. Keep your back supported and hold one handle.',
  'Press along the machine’s path without twisting. Return slowly and log each side separately.');
reviewSteps('Single-Arm Machine Row|Single-Arm Machine Low Row|Single-Arm Iso-Lateral Row Machine|Single-Arm Plate-Loaded Row|Single-Arm Plate-Loaded Low Row',
  'https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-row',
  'Choose a machine with independent arms. Set the seat so you can reach one handle with your chest supported.',
  'Pull the working elbow back without turning your torso. Return slowly and repeat on the other side.');
reviewSteps('Single-Arm Machine High Row','https://shop.lifefitness.com/products/hammer-strength-iso-lateral-high-row',
  'Sit at an independent-arm high row and reach for one elevated handle.',
  'Draw the elbow down and back, then return slowly. Log each arm separately.');
reviewSteps('Single-Arm Machine Lat Pulldown|Single-Arm Vertical Traction Machine|Single-Arm Plate-Loaded Pulldown',
  'https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-front-lat-pulldown',
  'Use a machine with independent arms. Adjust the seat and thigh support and take one overhead handle.',
  'Pull the handle down along its arc. Return slowly and repeat on the other side.');
reviewSteps('Single-Arm Plate-Loaded Shoulder Press','https://bh.fitness/en/equipment/plr-studio-en/strength/plr090/',
  'Use independent arms and adjust the seat so the working handle starts near shoulder height.',
  'Keep your back supported, press upward with one arm and lower slowly. Repeat on the other side.');

const trainingTags = new Set([
  ...Object.keys(CATEGORIES), ...Object.values(CATEGORIES), ...Object.values(MUSCLE_GROUPS),
  'abdominals', 'quadriceps', 'adductors', 'abductors', 'glutes', 'middle back', 'lats', 'traps',
  'lower back', 'neck', 'strength', 'cardio', 'stretching', 'plyometrics', 'powerlifting', 'strongman',
].map(label => label.toLowerCase()));

const movements = new Map(MOVEMENTS.map(movement => [movement.id, movement]));
// Reviewed adjacent press angles. These relationships are for discovery only.
const chestPressGroups = ['bench press', 'incline chest press', 'decline chest press'];

export const guideCatalogEntry = id => entries.get(exerciseId(id));
export const guideEquipmentId = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Keep these old records addressable, without suggesting them for new workouts.
const hiddenSetups = new Set([
  'Dumbbell External Rotation', 'Lying Cable Curl', 'Lying Close-Grip Bar Curl On High Pulley',
  'Rocky Pull-Ups/Pulldowns', 'Balance Trainer Cable Crunch With Side Bends', 'Cable Judo Flip',
  'Calf-Machine Shoulder Shrug',
]);
export function isSelectableGuideExercise(entry) {
  return !!entry && exerciseName(entry.name) === entry.name && !hiddenSetups.has(entry.name)
    && !(entry.equipment === 'smith machine' && movementFor(entry.name)?.id === 'leg press');
}

function aliasesFor(entry) {
  const names = [entry.name, exerciseDisplayName(entry.name), entry.sourceName,
    ...(EXERCISE_SEARCH_ALIASES.get(entry.name) || []), ...entry.aliases];
  const canonical = entry.name.toLowerCase(), seen = new Set([canonical]);
  return names.filter(value => {
    const key = value?.trim().toLowerCase();
    if (!key || trainingTags.has(key) || key === entry.equipment || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function variantsFor(entry, id) {
  const movement = movementFor(entry.name);
  const related = chestPressGroups.includes(movement?.id)
    ? chestPressGroups.filter(group => group !== movement.id).flatMap(group => movements.get(group)?.variants || [])
    : [];
  const matchingEquipment = related.filter(variant => variant.equipment === entry.equipment);
  const variants = [...(exerciseFamily(entry.name)?.variants || []), ...matchingEquipment, ...(movement?.variants || []), ...related];
  return [...new Set(variants.map(variant => exerciseId(variant.name)))].filter(key =>
    key !== id && isSelectableGuideExercise(entries.get(key)));
}

const freeze = list => Object.freeze(list);
export function getExerciseGuide(exerciseIdOrName) {
  const id = exerciseId(exerciseIdOrName);
  if (guideCache.has(id)) return guideCache.get(id);
  const entry = entries.get(id);
  if (!entry) return null;
  const override = Object.hasOwn(reviewed,id) ? reviewed[id] : undefined;
  const guide = Object.freeze({
    id, name:entry.name, aliases:freeze(aliasesFor(entry)),
    primaryMuscles:freeze([...new Set(entry.primaryMuscles)]),
    secondaryMuscles:freeze([...new Set(entry.secondaryMuscles)].filter(muscle => !entry.primaryMuscles.includes(muscle))),
    equipmentIds:freeze(entry.equipment && entry.equipment !== 'other' ? [guideEquipmentId(entry.equipment)] : []),
    attachmentIds:freeze(setupAttachments(entry.name).filter(key => key !== 'none' && Object.hasOwn(ATTACHMENTS,key))),
    steps:freeze((override?.steps || entry.instructions).filter(step => typeof step === 'string' && step.trim()).map(step => step.trim())),
    commonMistakes:freeze(override?.mistakes || []),
    variantIds:freeze(variantsFor(entry,id)),
    mediaKey:id,
  });
  guideCache.set(id, guide);
  return guide;
}

export const guideInstructionSource = id => Object.hasOwn(reviewed,id) ? reviewed[id].source : null;
export const guideCatalogueImages = id => (Object.hasOwn(reviewed,id) && reviewed[id].replaceMedia) ? [] : guideCatalogEntry(id)?.images || [];

export function guideMuscleLabel(muscle) {
  if (Object.hasOwn(CATEGORIES, muscle)) return categoryLabel(muscle);
  return muscle.charAt(0).toUpperCase() + muscle.slice(1);
}

export function guideVariantDetail(id) {
  const entry = guideCatalogEntry(id);
  if (!entry) return '';
  const movement = movementFor(entry.name);
  const namedSetup = entry.name.match(/neutral[- ]grip|wide[- ]grip|close[- ]grip|reverse[- ]grip|chest[- ]supported|chest support/i)?.[0];
  const family = exerciseFamily(entry.name);
  return [equipmentLabel(entry.equipment,movement), movement?.name.match(/^(incline|decline)/i)?.[0],
    namedSetup, entry.unilateral ? (family?.limb === 'leg' || /single[- ]leg/i.test(entry.name) ? 'One leg' : 'One side at a time') : '']
    .filter(Boolean).join(' · ');
}

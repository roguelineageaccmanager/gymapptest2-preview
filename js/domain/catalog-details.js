import { PLATE_LOADED_EXERCISES } from './plate-loaded-exercises.js';
import { MACHINE_EXERCISES } from './machine-exercises.js';
import { FREE_EXERCISES, SOURCE_COMMIT } from '../../vendor/free-exercise-db.js';

const muscles = { abdominals: 'abs', quadriceps: 'quads', adductors: 'hips', abductors: 'hips', glutes: 'hips', 'middle back': 'back', lats: 'back', traps: 'back', 'lower back': 'lowerback', neck: 'other' };
const muscle = name => muscles[name] || name;
// These source instructions explicitly describe loading weight pins. Keep the
// existing names/identities, but make their plate-loaded equipment searchable.
const PLATE_LOADED_SOURCE_ALIASES = {
  Leverage_High_Row: ['plate-loaded high row', 'plate loaded high row machine'],
  Leverage_Iso_Row: ['plate-loaded iso-lateral row', 'plate loaded independent arm row'],
  Leverage_Deadlift: ['plate-loaded deadlift', 'lever deadlift machine'],
  Leverage_Shrug: ['plate-loaded shrug', 'plate loaded shrug machine'],
};
export const IMPORTED_EXERCISES = FREE_EXERCISES.map(x => ({
  ...x, cat: x.kind === 'cardio' ? 'conditioning' : muscle(x.primaryMuscles[0]),
  // The original description assumes a hand grip for every attachment.
  instructions: x.name === 'Single-Arm Overhead Cable Extension' ? [
    'Connect a wrist cuff, handle or single rope to a low pulley. Face away and bring the working upper arm beside your head.',
    'Bend your elbow to lower the cable behind your head. Keep your upper arm still as you straighten your elbow, then switch sides.',
  ] : x.instructions,
  unilateral: /single[- ]arm|one[- ]arm|single[- ]leg|one[- ]leg|alternat(?:e|ing)/i.test(x.name),
  primaryMuscles: [...new Set(x.primaryMuscles.map(muscle))],
  secondaryMuscles: [...new Set(x.secondaryMuscles.map(muscle))],
  aliases: [...(PLATE_LOADED_SOURCE_ALIASES[x.sourceId] || []), ...(x.aliases || []), x.sourceName, ...x.primaryMuscles, ...x.secondaryMuscles, x.kind || '', ...(x.name === 'Reverse Cable Bicep Curls' ? ['reverse cable biceps curl'] : [])], equipment: /smith/i.test(x.name) ? 'smith machine' : (/plate-loaded/i.test(x.name) || PLATE_LOADED_SOURCE_ALIASES[x.sourceId]) ? 'plate-loaded machine' : x.equipment || 'other',
  images: x.images.map(path => `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${SOURCE_COMMIT}/exercises/${path}`),
}));

// Explicit equipment/angle variants. Search aliases never change saved identities.
export const CURATED_EXERCISES = [
  {
    name: 'Meow Curls', cat: 'forearms', equipment: 'cable', defaultAttachment: 'bar', defaultTarget: '12–20',
    instructions: ['Use a high pulley and set your stance so the cable pulls the wrists toward flexion at the start.', 'Keep your elbows still. Bring the backs of your hands toward your forearms against the cable, then return slowly through a comfortable range.'],
  },
  {
    name: 'Behind-the-Back Cable Wrist Curl', cat: 'forearms', equipment: 'cable', defaultAttachment: 'bar', defaultTarget: '12–20',
    instructions: ['Attach a straight bar to a low pulley. Face away and hold it behind your hips with your arms still.', 'Curl the bar up using your wrists, then lower it slowly. Keep the movement at the wrist throughout.'],
  },
  {
    name: 'Single-Arm Cross-Body Overhead Cable Extension', cat: 'triceps', equipment: 'cable', unilateral: true, defaultAttachment: 'handle',
    instructions: ['Take a low or mid cable handle across your body to the opposite shoulder and step forward. Set your upper arm beside your head.', 'Straighten your elbow along the line of the cable, then bend it slowly. Finish the set and switch sides.'],
  },
  {
    name: 'Cable Y-Raise', cat: 'shoulders', equipment: 'cable', defaultAttachment: 'handles', secondaryMuscles: ['back'],
    instructions: ['From two low pulleys, take the opposite handle in each hand. Stand centered with both elbows softly bent.', 'Raise your hands diagonally to form a Y, then lower under control with your torso still.'],
  },
  {
    name: 'Kroc Dumbbell Row', cat: 'back', equipment: 'dumbbell', unilateral: true, defaultTarget: '12–20',
    instructions: ['Brace your free hand on a bench or rack and let the dumbbell hang beneath your shoulder.', 'Row toward your lower ribs for a higher-rep set and lower under control. Repeat on the other side.'],
  },
  {
    name: 'Lu Raise', cat: 'shoulders', equipment: 'weight plate', defaultTarget: '12–20',
    instructions: ['Hold a light plate in each hand with soft elbows. Raise your arms out to the sides and continue overhead through a comfortable range.', 'Move smoothly and keep your ribs down. Enter the combined weight of the two plates.'],
  },
  {
    name: 'Bodyweight Split Squat', cat: 'quads', equipment: 'body only', unilateral: true,
    instructions: ['Take a staggered stance with both feet on the floor and keep your front foot flat.', 'Bend both knees to lower, then stand through your front leg. Complete the same sets with your other leg forward.'],
  },
  {
    name: 'Feet-Off Barbell Bench Press', cat: 'chest', equipment: 'barbell',
    instructions: ['Set a spotter or safeties and lie flat on the bench. Extend your legs with your feet held just off the floor.', 'Keep your upper back and hips supported while lowering the bar to your chest and pressing it back up.'],
  },
  {
    name: 'Hover-Pause Barbell Bench Press', cat: 'chest', equipment: 'barbell',
    instructions: ['Set a spotter or safeties as for a flat bench press. Lower the bar until it is just above your chest.', 'Pause without touching down, then press back up while keeping your upper back braced.'],
  },
  {
    name: 'Bench-Edge Chest-Supported Dumbbell Row', cat: 'back', equipment: 'dumbbell',
    instructions: ['Set the bench so the top end supports your chest while your feet stay planted. Hold a dumbbell in each hand.', 'Pull your elbows toward your hips while keeping your chest supported, then lower under control.'],
  },
  {
    name: 'Lean-Away Cable Lateral Raise', cat: 'shoulders', equipment: 'cable', unilateral: true, defaultAttachment: 'handle',
    instructions: ['Take a low cable handle in your far hand, hold the upright with your other hand and lean outward slightly.', 'Raise the working arm out to the side from that position. Lower smoothly, then repeat on the other side.'],
  },
  { name: 'Z Press', cat: 'shoulders', equipment: 'barbell', instructions: ['Sit upright on the floor with your legs forward. Press the bar overhead while keeping your torso stable, then lower to shoulder height.'] },
  { name: 'Weighted Chin-Up', cat: 'back', equipment: 'body only', aliases: ['weighted chinup'] },
  { name: 'Weighted Dip', cat: 'chest', equipment: 'body only', aliases: ['weighted dips', 'weighted parallel-bar dip'] },
  { name: 'Weighted Plank', cat: 'abs', equipment: 'body only', aliases: ['weighted forearm plank'] },
  { name: 'Side Plank with Hip Lift', cat: 'abs', equipment: 'body only', unilateral: true, aliases: ['side plank hip dips'] },
  { name: 'Dumbbell Goblet Squat', cat: 'quads', equipment: 'dumbbell', aliases: ['goblet squat with dumbbell'] },
  { name: 'Dumbbell Kelso Shrug', cat: 'back', equipment: 'dumbbell', aliases: ['incline dumbbell kelso shrug'] },
  { name: 'Single-Arm Dumbbell Zottman Curl', cat: 'biceps', equipment: 'dumbbell', unilateral: true, aliases: ['one arm zottman curl'] },
  { name: 'Incline Dumbbell Triceps Extension', cat: 'triceps', equipment: 'dumbbell', aliases: ['incline dumbbell skull crusher'] },
  { name: 'Plate-Loaded Row', cat: 'back', equipment: 'plate-loaded machine', aliases: ['plate loaded row', 'lever row'], instructions: ['Set the seat so the handles align with the middle of your torso. Keep your chest against the pad.', 'Pull the handles back with elbows moving behind you, without lifting your chest or shrugging.', 'Return slowly until your arms extend comfortably. This horizontal row is separate from a low row or pulldown.'] },
  { name: 'Plate-Loaded Low Row', cat: 'back', equipment: 'plate-loaded machine', aliases: ['low row machine', 'plate loaded low row'], instructions: ['Adjust the seat and chest pad so you can reach the low handles without rounding your back.', 'Keep your chest supported and pull the handles toward your hips with elbows close to your sides.', 'Pause, then return slowly along the machine’s path. Do not replace this with a cable row.'] },
  {
    name: 'Plate-Loaded Wide Row', cat: 'back', equipment: 'plate-loaded machine',
    aliases: ['plate loaded wide grip row', 'wide grip lever row', 'wide row machine'],
    instructions: [
      'Adjust the seat and chest pad so you can reach the wide handles with your chest supported.',
      'Pull the handles back with your elbows out at a comfortable angle and your shoulders down.',
      'Slowly extend your arms along the machine’s path.',
    ],
  },
  {
    name: 'Stack Calf Raise', cat: 'calves', equipment: 'machine',
    aliases: ['standing stack calf raise', 'selectorized standing calf raise', 'pin loaded calf raise', 'weight stack calf raise'],
    instructions: [
      'Set the weight pin and adjust the shoulder pads on a standing calf raise machine.',
      'Stand with the balls of your feet on the platform and your heels free. Raise your heels while keeping your knees softly bent.',
      'Lower slowly to a comfortable stretch and keep the weight stack under control.',
    ],
  },
  {
    name: 'Side-Lying Dumbbell External Rotation', cat: 'shoulders', equipment: 'dumbbell',
    unilateral: true, defaultTarget: '12–20',
    aliases: ['side lying dumbbell external rotation on a bench', 'lying dumbbell external rotation', 'bench dumbbell external rotation', 'side lying rotation', 'side lying external rotation', 'griedly rotation'],
    instructions: [
      'Lie on your side on a bench with a light dumbbell in the top hand. Bend that elbow to 90 degrees and keep it at your side.',
      'Rotate the forearm upward without rolling your torso back or lifting your elbow.',
      'Lower under control, then repeat on the other side.',
    ],
  },
  {
    name: 'T-Bar Row Kelso Shrug', cat: 'back', equipment: 'plate-loaded machine',
    aliases: ['kelso shrug', 'kelso shurg', 'chest-supported shrug'],
    instructions: [
      'Set up on a chest-supported T-bar row machine with your arms extended and your chest against the pad.',
      'Keep your elbows nearly straight and squeeze your shoulder blades together to move the handles.',
      'Let your shoulder blades move forward slowly before starting the next rep.',
    ],
  },
  {
    name: 'Wide Row Machine Kelso Shrug', cat: 'back', equipment: 'plate-loaded machine',
    defaultSets: 1, defaultTarget: '12–15',
    aliases: ['kelso shrugs on the wide row machine', 'wide row kelso shrug', 'plate loaded wide row shrug'],
    instructions: [
      'Set the chest pad so you can reach the wide row handles with your arms extended.',
      'Keep your chest supported and your elbows nearly straight. Draw your shoulder blades together to move the handles.',
      'Let your shoulder blades move forward under control before the next rep.',
    ],
  },
  {
    name: 'Behind-the-Back Single-Arm Cable Lateral Raise', cat: 'shoulders', equipment: 'cable',
    unilateral: true,
    aliases: ['behind the body cable lateral raise', 'behind the back cable lateral raise', 'single arm behind the back lateral raise'],
    instructions: [
      'Stand side-on to a low pulley with the cable passing behind you. Hold the handle in the hand farthest from the pulley.',
      'With a soft elbow bend and your torso steady, raise your arm out to the side through a comfortable range.',
      'Lower under control, then repeat on the other side.',
    ],
  },
  {
    name: 'Seated Single-Arm Cable Lateral Raise', cat: 'shoulders', equipment: 'cable',
    unilateral: true,
    aliases: ['seated one arm cable lateral raise', 'bench seated cable lateral raise'],
    instructions: [
      'Place a bench next to a low pulley and sit sideways with the handle in your far hand.',
      'Keep your torso stable and raise your arm out to the side with a soft elbow bend.',
      'Lower under control, then repeat on the other side.',
    ],
  },
  {
    name: 'Chest-Supported Single-Arm Cable Rear Delt Fly', cat: 'shoulders', equipment: 'cable',
    unilateral: true,
    aliases: ['bench supported cable rear delt fly', 'chest supported one arm cable reverse fly'],
    instructions: [
      'Set an incline bench alongside the pulley so your chest stays supported and the cable can move freely.',
      'With a soft elbow bend, sweep your working arm outward without rotating your torso.',
      'Return slowly and repeat on the other side.',
    ],
  },
  {
    name: 'Cross-Body Single-Arm Cable Triceps Pushdown', cat: 'triceps', equipment: 'cable',
    unilateral: true,
    aliases: ['cross body triceps pushdown', 'cross cable pushdown', 'one arm cross body pushdown'],
    instructions: [
      'Face a high pulley at an angle. Use a wrist cuff, handle or single rope on the opposite arm.',
      'Keep the working elbow close to your side and extend it down toward your hip.',
      'Return under control without swinging the upper arm, then switch sides.',
    ],
  },
  {
    name: 'Linear Leg Press', cat: 'quads', equipment: 'plate-loaded machine',
    aliases: ['linear leg press machine', 'plate loaded linear press', 'straight plate loaded leg press'],
    instructions: [
      'Set the seat and safeties so your feet sit flat on the platform and your hips stay supported.',
      'Lower the carriage with control while keeping your knees in line with your toes.',
      'Press through your feet and secure the carriage before stepping away.',
    ],
  },
  { name: 'Plate-Loaded Pulldown', cat: 'back', equipment: 'plate-loaded machine', aliases: ['plate loaded lat pulldown', 'lever pulldown'], instructions: ['Adjust the seat and thigh restraint so your feet are supported and you can reach the overhead handles.', 'Keep your torso steady and pull your elbows down toward your sides. Follow the machine’s arc without swinging.', 'Return under control to a comfortable overhead stretch. This uses loaded lever arms rather than a cable stack.'] },
  { name: 'Seated Lumbar Extension Machine', cat: 'lowerback', equipment: 'machine', aliases: ['seated lower back machine', 'lumbar extension', 'lower-back machine'], instructions: ['Adjust the seat, pelvis restraint and back pad according to the machine’s labels. Start with a light load.', 'Keep the pelvis secured and extend your lower back slowly through a comfortable range.', 'Return gently without bouncing or forcing the spine past neutral. Stop if the movement causes pain.'] },
  { name: 'Supinating Dumbbell Curl', cat: 'biceps', equipment: 'dumbbell', aliases: ['supination curl', 'rotating dumbbell curl'], instructions: ['Stand with a dumbbell in each hand, palms facing your thighs and elbows beside your ribs.', 'Curl the weights while gradually turning your palms upward. Keep your upper arms still.', 'Lower slowly while rotating back to the starting grip. A fixed palms-up curl is a different variant.'] },
  { name: 'Rope Overhead Cable Triceps Extension', cat: 'triceps', equipment: 'cable', aliases: ['rope overhead extension', 'overhead rope triceps extension'], instructions: ['Attach a rope to a low pulley and face away, holding the ends above your head with a stable stance.', 'Keep your upper arms beside your head. Bend your elbows to lower the rope behind your head.', 'Extend your elbows without moving your upper arms, then return slowly. This is distinct from an arm-at-side pushdown.'], sourceMatch: 'Cable_Rope_Overhead_Triceps_Extension' },
  { name: 'Cable Wrist Flexion', cat: 'forearms', equipment: 'cable', aliases: ['cable wrist curl', 'wrist flexion cable'], instructions: ['Attach a straight bar to a low cable. Sit with forearms supported on your thighs, palms up and wrists free.', 'Keep your forearms still and curl your hands upward using only the wrists.', 'Lower slowly through a comfortable range without letting the cable pull your wrists sharply.'], sourceMatch: 'Cable_Wrist_Curl' },
  { name: 'Cable Wrist Extension', cat: 'forearms', equipment: 'cable', aliases: ['reverse cable wrist curl', 'wrist extension cable'], instructions: ['Hold a low-cable bar with palms down and support your forearms with wrists free.', 'Keep your forearms supported and lift the backs of your hands by extending the wrists.', 'Lower slowly without swinging your elbows. Use a lighter load than for wrist flexion.'] },
  { name: 'Single-Arm Cable Rear Delt Fly', cat: 'shoulders', equipment: 'cable', unilateral: true, aliases: ['one arm rear delt fly', 'single arm cable reverse fly'], instructions: ['Set a single cable handle near shoulder height and stand sideways to the pulley.', 'Reach across with the far arm, keeping a soft elbow bend. Open the arm out to the side without twisting your torso.', 'Return slowly, then repeat on the other arm.'] },
  { name: 'Single-Arm Tricep Pushdowns', cat: 'triceps', equipment: 'cable', unilateral: true, aliases: ['single arm cable triceps extension', 'single arm cable triceps extension elbow by ribs', 'arm at side triceps extension', 'upper arm beside ribs', 'one arm pushdown'], instructions: ['Connect a wrist cuff, handle or single rope to a high pulley. Keep your upper arm against your ribs and your torso still.', 'Extend your elbow to bring the hand toward your hip. Do not lift the upper arm overhead or move the shoulder.', 'Return slowly to a bent elbow, then repeat on the other arm.'] },
  { name: '45-Degree Back Extension', cat: 'lowerback', equipment: 'other', aliases: ['45° back extension', '45 degree hyperextension', 'roman chair'], instructions: ['Set the 45-degree bench pad below your hip crease and secure your feet.', 'Brace your trunk and hinge forward at the hips through a comfortable range.', 'Raise your torso until it aligns with your legs. Do not swing or arch past that line.'] },
  ...PLATE_LOADED_EXERCISES,
  ...MACHINE_EXERCISES,
  // Cable fly angles and setups (owner's request, 7 Dec 2026). Each is its own exercise, so ranks and history stay apart.
  { name: 'Seated Cable Fly', cat: 'chest', equipment: 'cable', aliases: ['seated cable chest fly', 'seated cable crossover', 'bench cable fly seated'], instructions: ['Set both pulleys at about chest height and place an upright bench between them.', 'Sit with your back on the pad, soft bend in the elbows, and bring the handles together in front of your chest.', 'Open your arms slowly until you feel a stretch across the chest, keeping your shoulders down on the pad.'] },
  { name: 'Decline Bench Cable Fly', cat: 'chest', equipment: 'cable', aliases: ['decline cable fly', 'decline cable flye', 'lower chest cable fly'], instructions: ['Set both pulleys low and place a decline bench between them.', 'Lie back with a soft bend in the elbows and press the handles together above your lower chest.', 'Lower the handles out to the sides under control, then squeeze them back together.'] },
  { name: 'Single-Arm Low-to-High Cable Fly', cat: 'chest', equipment: 'cable', unilateral: true, aliases: ['one arm low to high cable fly', 'single arm upper chest cable fly'], instructions: ['Set a pulley at the lowest position and stand side-on with the handle in the far hand.', 'Keep a soft elbow and sweep the handle up and across to about eye level in front of your face.', 'Lower slowly back to the stretch, finish the set, then switch arms.'] },
  { name: 'Single-Arm High-to-Low Cable Fly', cat: 'chest', equipment: 'cable', unilateral: true, aliases: ['one arm high to low cable fly', 'single arm lower chest cable fly', 'single arm cable crossover'], instructions: ['Set a pulley above shoulder height and stand side-on with the handle in the far hand.', 'Keep a soft elbow and sweep the handle down and across toward the opposite hip.', 'Return slowly to the stretch, finish the set, then switch arms.'] },
  // JM press comes in two versions (owner's request, 7 Dec 2026): JM Press (done on the Smith machine;
  // "Smith JM press" was always this exercise, so history keeps its name) and on a chest press machine.
  { name: 'Chest Press JM Press', cat: 'triceps', equipment: 'machine', aliases: ['machine jm press', 'chest press machine jm press', 'seated jm press', 'jm press on chest press'], instructions: ['Sit at a chest press machine with a close grip and your elbows pointing forward, not out.', 'Let the handles come back toward your chest by bending the elbows, keeping them in front of the torso.', 'Press out by straightening the elbows. The movement is mostly triceps, so use less weight than a normal chest press.'] },
  { name: 'Single-Arm Bayesian Cable Curl', cat: 'biceps', equipment: 'cable', unilateral: true, aliases: ['one arm bayesian curl', 'single arm bayesian curl', 'behind the body cable curl'], instructions: ['Set a pulley low and face away from it with the handle in one hand, arm slightly behind your body.', 'Keep the upper arm still and curl the handle up without letting the elbow drift forward.', 'Lower slowly to the full stretch, finish the set, then switch arms.'] },
];

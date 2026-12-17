// Explicit aliases only. Distinct equipment, angles and assistance stay distinct.
export const normalizedExerciseName = name => String(name || '').normalize('NFKC').toLowerCase().replace(/[–—_-]/g, ' ').replace(/\s+/g, ' ').trim();
const aliases = {
  'recline curl': 'Incline Dumbbell Curl',
  'recline curls': 'Incline Dumbbell Curl',
  'reclined curl': 'Incline Dumbbell Curl',
  'reclined curls': 'Incline Dumbbell Curl',
  'preacher curls': 'Preacher Curl',
  'leg extensions': 'Leg Extension',
  'standing calf raises': 'Standing Calf Raise',
  'seated calf raises': 'Seated Calf Raise',
  'hip abduction machine': 'Hip Abduction',
  'hip adduction machine': 'Hip Adduction',
  'reverse chest fly machine': 'Reverse Pec Deck',
  'smith jm press': 'JM Press',
  'smith machine jm press': 'JM Press',
  'shoulder press machine': 'Machine Shoulder Press',
};
const canonical = new Map(Object.entries(aliases));
for (const name of Object.values(aliases)) canonical.set(normalizedExerciseName(name), name);
export const exerciseName = name => canonical.get(normalizedExerciseName(name)) || String(name || '').trim();
export const exerciseId = name => normalizedExerciseName(exerciseName(name));
export const sameExercise = (a, b) => exerciseId(a) === exerciseId(b);
const displayNames = new Map([
  ['barbell bench press', 'Bench Press'],
  ['bench press powerlifting', 'Competition Bench Press'],
  ['incline barbell press', 'Incline Barbell Bench Press'],
  ['close grip bench press', 'Close-Grip Bench Press'],
  ['overhead triceps', 'Partner Overhead Triceps Stretch'],
  ['split squats', 'Alternating Split Squat Jump'],
  ['meow curls', 'High-Pulley Cable Wrist Extension'],
  ['lu raise', 'Overhead Plate Lateral Raise'],
  ['kroc dumbbell row', 'High-Rep One-Arm Dumbbell Row'],
  ['single arm cross body overhead cable extension', 'Single-Arm Cross-Body Cable Triceps Extension'],
  ['hip abduction', 'Hip Abduction Machine'],
  ['hip adduction', 'Hip Adduction Machine'],
  ['jm press', 'Smith JM Press'],
  ['seated lumbar extension machine', 'Back Extensions'],
  ['abdominal crunch machine', 'Abdominal Machine Crunch'],
  ['total abdominal machine', 'Total Abdominal'],
  ['machine preacher curls', 'Preacher Curls · Stack'],
  ['plate loaded preacher curl', 'Preacher Curls · Plate Loaded'],
  ['selectorized squat', 'Squat · Stack'],
  ['leverage deadlift', 'Deadlift · Plate Loaded'],
  ['walking, treadmill', 'Treadmill Walk'],
  ['upper body ergometer', 'Arm Bike'],
  ['revolving stair mill', 'Stair Mill'],
  ['inclined ladder climber', 'Ladder Climber'],
  ['vertical traction machine', 'Vertical Pull · Stack'],
  ['single arm vertical traction machine', 'Single-Arm Vertical Pull · Stack'],
  ['plate loaded decline chest press', 'Wide Chest Press · Plate Loaded'],
  ['single arm plate loaded decline chest press', 'Single-Arm Wide Chest Press · Plate Loaded'],
  ['plate loaded pulldown', 'Plate-Loaded Lat Pulldown'],
  ['single arm plate loaded pulldown', 'Single-Arm Plate-Loaded Lat Pulldown'],
]);
// "Lying Hamstring" was the catalog's name for a partner stretch (now "Lying Hamstring
// Stretch"); in plans and logs it always meant the lying leg curl machine (7 Dec 2026).
export const storedExerciseName = name => normalizedExerciseName(name) === 'lying hamstring' ? 'Lying Leg Curl' : name;
export const exerciseDisplayName = name => displayNames.get(exerciseId(name)) ?? name;
export const isTBarRow = name => ['t bar row', 'lying t bar row'].includes(exerciseId(name));
export const isPlateLatPulldown = name => /^(single arm )?plate loaded pulldown$/.test(exerciseId(name));
export function workoutExerciseTitle(name, unilateral = false) {
  if (isTBarRow(name)) return 'T-Bar Row';
  if (exerciseId(name) === 'plate loaded pulldown') {
    return unilateral ? exerciseDisplayName('Single-Arm Plate-Loaded Pulldown') : 'Plate-Loaded Lat Pulldown';
  }
  return exerciseDisplayName(name);
}
export const matchesExerciseName = (name, query) => exerciseId(name) !== 't bar row' &&
  (sameExercise(name, query) || sameExercise(exerciseDisplayName(name), query));
export function exerciseBest(bests, name) {
  return Math.max(0, ...Object.entries(bests || {}).filter(([key]) => sameExercise(key, name)).map(([, value]) => Number(value) || 0));
}
export function lastExerciseUse(lastUsed, name) {
  return Object.entries(lastUsed || {}).filter(([key]) => sameExercise(key, name)).sort((a,b) => (Number(b[1]?.updatedAt) || 0) - (Number(a[1]?.updatedAt) || 0))[0]?.[1];
}

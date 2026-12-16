import { CATALOG, UNILATERAL_PATTERN } from './catalog.js';
import { exerciseId, normalizedExerciseName } from './exercises.js';
import { isTimedCardioExercise, measurement } from './measurement.js';

const entries = new Map(CATALOG.map(entry => [exerciseId(entry.name), entry]));
const ids = names => new Set(names.map(exerciseId));
const sharedDumbbells = ids([
  'Dumbbell Pullover', 'Straight-Arm Dumbbell Pullover', 'Bent-Arm Dumbbell Pullover',
  'Seated Triceps Press', 'Close-Grip Dumbbell Press', 'Dumbbell Overhead Triceps Extension',
  'Plie Dumbbell Squat', 'Single Dumbbell Raise', 'Dumbbell Goblet Squat',
  'Dumbbell Seated Box Jump', 'Vertical Swing',
]);
const oneDumbbellPerSide = ids(['Dumbbell Seated One-Leg Calf Raise', 'Dumbbell Side Bend',
  'Dumbbell Lying Pronation', 'Dumbbell Lying Supination', 'Standing Concentration Curl', 'Single-Leg Dumbbell RDL']);
const twoDumbbellsPerSide = ids(['Dumbbell Lunges', 'Dumbbell Reverse Lunge', 'Dumbbell Step Ups',
  'Split Squat with Dumbbells', 'Spell Caster']);
const extraSideExercises = ids([
  'Side Plank', 'Side Plank with Hip Lift', 'Single-Arm Dead Hang',
  'Kettlebell Arnold Press', 'Kettlebell Seated Press', 'Leg-Over Floor Press',
]);

// These names explicitly identify two implements. Alternating versions use
// per-side rows and count the load of the working side.
export function usesKettlebellPair(name) {
  const id = exerciseId(name);
  return entries.get(id)?.equipment === 'kettlebells' &&
    /\btwo arm\b|\bdouble kettlebell\b|\btwo kettlebells\b/.test(id);
}

export function dumbbellLoad(name) {
  const id = exerciseId(name), entry = entries.get(id);
  if (entry?.equipment !== 'dumbbell' && !(entry == null && /\bdumbbells?\b/i.test(name))) return '';
  if (sharedDumbbells.has(id) || /\bgoblet\b|\bsingle dumbbell\b/.test(id)) return 'shared';
  if (twoDumbbellsPerSide.has(id)) return 'pair-per-side';
  if (oneDumbbellPerSide.has(id)) return 'one-per-side';
  if (['quads', 'hamstrings', 'hips', 'calves', 'conditioning'].includes(entry?.cat)) return 'pair';
  return 'one-per-side';
}

// Session layout can change without rewriting saved routines or old workout rows.
export function needsLoggingSides(name) {
  const load = dumbbellLoad(name);
  const id = exerciseId(name);
  return UNILATERAL_PATTERN.test(id) || extraSideExercises.has(id)
    || entries.has(id) && (load === 'one-per-side' || load === 'pair-per-side');
}

// Storage side flags alone also describe single-arm and alternating work.
// Only reviewed simultaneous catalogue movements can start with linked inputs.
const simultaneous = ids([
  'Flat Dumbbell Bench Press', 'Incline Dumbbell Press', 'Decline Dumbbell Press',
  'Dumbbell Floor Press', 'Dumbbell Shoulder Press', 'Seated Dumbbell Shoulder Press',
  'Dumbbell Fly', 'Dumbbell Lateral Raise', 'Two-Arm Dumbbell Preacher Curl',
]);
export function simultaneousSides(exercise) {
  const id = exerciseId(exercise.name);
  return !!exercise.unilateral && !exercise.side && simultaneous.has(id) &&
    entries.get(id)?.equipment === 'dumbbell' && measurement(exercise) === 'reps' &&
    (!exercise.attachment || exercise.attachment === 'none') &&
    (!exercise.grip || exercise.grip === 'default');
}

export function withLoggingSides(exercise) {
  if (exercise.unilateral || !needsLoggingSides(exercise.name)) return exercise;
  return { ...exercise, unilateral: true, sides: 'both', sets: exercise.sets * 2,
    ...(exercise.warmupSets !== undefined ? { warmupSets: Math.min(12, exercise.warmupSets * 2) } : {}) };
}

export function bodyLoadMode(name) {
  const id = normalizedExerciseName(name).replace(/\b(pull|chin|push) ?ups?\b/g, '$1 up');
  const equipment = entries.get(exerciseId(name))?.equipment;
  if (/^(?:seated|plate loaded|machine|leverage) .*\bdips?\b|\bdip machine\b|\bdip squat\b/.test(id)) return '';
  const dip = /\bdips?\b/.test(id) && !/\bbench\b/.test(id);
  const vertical = !/\bpulldowns?\b/.test(id) && /\b(?:pull up|chin up)\b/.test(id);
  if (vertical || dip) {
    if (/\bband\b/.test(id)) return 'band';
    return /\bassisted\b/.test(id) ? 'assisted' : 'full';
  }
  if (/\bpush up\b|\bbench dips?\b|\bplank\b|\bhangs?\b|\bwall sit\b|\bl sit\b|\bhollow body hold\b/.test(id)
      && !/\b(?:clean|snatch|jerk|good morning)\b/.test(id)) return 'context';
  return equipment === 'body only' || /\bbodyweight\b/.test(id) ? 'context' : '';
}

export function hasComparableWeight(name) {
  return !['assisted','band'].includes(bodyLoadMode(name));
}

export function cleanBodyWeight(value) {
  return typeof value === 'number' && value >= 0.01 && value < 1000 ? Math.round(value * 100) / 100 : null;
}

export function bodyWeightOn(weights, date) {
  return cleanBodyWeight((weights || []).filter(entry => entry.date <= date && cleanBodyWeight(entry.weight))
    .reduce((latest, entry) => !latest || entry.date >= latest.date ? entry : latest, null)?.weight);
}

export function loggingWeightLabel(exercise, modelUnit = '') {
  if (isTimedCardioExercise(exercise.name) && measurement(exercise, false) === 'seconds') return 'Load';
  const body = bodyLoadMode(exercise.name);
  if (body === 'assisted') return 'Assist kg';
  if (body === 'band') return 'Band';
  if (body) return 'Added kg';
  const dumbbell = dumbbellLoad(exercise.name);
  if (dumbbell && dumbbell !== 'shared') return 'kg / dumbbell';
  if (modelUnit === 'kg per kettlebell' || !exercise.unilateral && usesKettlebellPair(exercise.name)) return 'kg / kettlebell';
  return exercise.unilateral ? 'kg / side' : 'kg';
}

export function loggingHint(exercise, bodyWeightKg, inferUnit = true) {
  const {name, unilateral} = exercise;
  const body = bodyLoadMode(name), dumbbell = dumbbellLoad(name);
  const timed = measurement(exercise, inferUnit) === 'seconds';
  const count = timed ? 'seconds' : 'reps';
  if (timed && isTimedCardioExercise(name)) return 'Log elapsed time in seconds. You can put speed, distance, or machine settings in the set note.';
  const pairing = unilateral ? ' Check both left (L) and right (R) to complete one set.' : '';
  if (body) {
    const snapshot = bodyWeightKg === undefined ? 'Uses the latest weigh-in on or before the workout date.'
      : bodyWeightKg === null ? 'No body weight recorded for this workout.' : `Body weight: ${bodyWeightKg} kg.`;
    if (timed) return `Log seconds held. Enter only extra weight, if used. ${snapshot} Hold progress is measured in seconds.${pairing}`;
    if (body === 'band') return `Log reps and put the band used in the set note. ${snapshot} Band assistance varies through the rep.${pairing}`;
    if (body === 'assisted') return `Enter the machine’s assistance in kg and your reps. ${snapshot} Estimated load is body weight minus assistance when a weigh-in is available.${pairing}`;
    if (body === 'full') return `Log reps and any added kg. Leave kg blank or enter 0 for bodyweight only. ${snapshot} ${bodyWeightKg === null ? 'Volume includes added weight only.' : 'Volume includes recorded body weight.'}${pairing}`;
    return `Log reps and any added kg. ${snapshot} Effective resistance varies with position.${pairing}`;
  }
  if (dumbbell === 'shared') return `Enter the weight of the one dumbbell and your ${count}.${pairing}`;
  if (dumbbell) {
    const sides = unilateral ? dumbbell === 'pair-per-side' || /\b(?:one|single) leg\b/.test(exerciseId(name)) ? ' Log each side separately.' : ' Enter the reps each side performed, even if both arms moved together.' : '';
    return `Enter the weight of one dumbbell. Two 12 kg dumbbells are logged as 12 kg.${timed ? ' Log seconds held.' : ''}${sides}${pairing}`;
  }
  if (!unilateral && usesKettlebellPair(name)) return 'Enter the weight of one kettlebell and the reps you completed.';
  if (timed) return `Log seconds. Enter resistance in kg if the exercise uses weights.${pairing}`;
  const equipment = entries.get(exerciseId(name))?.equipment;
  if (equipment === 'weight plate') return 'Enter the total plate weight and the reps you completed.';
  if (equipment === 'plate-loaded machine') return unilateral
    ? `Enter the added plates for the working side. Leave out the machine’s starting resistance.${pairing}`
    : 'Enter the total plates used on the working side or sides, excluding the machine’s starting resistance.';
  if (equipment === 'machine' || equipment === 'cable') return unilateral
    ? `Enter the displayed load and reps for the working side.${pairing}`
    : 'Enter the load shown on the stack or machine and the reps you completed.';
  if (unilateral) return `Enter the load and ${count} for each side.${pairing}`;
  if (equipment === 'barbell' || equipment === 'e-z curl bar') return 'Enter the combined weight of the bar and all plates, then your reps.';
  if (equipment === 'bands') return 'Log reps and put the band used in the set note.';
  return 'Enter the weight used and the reps you completed.';
}

// Historical load is kept separate from the entered weight. A saved weigh-in
// is a snapshot, so later weigh-ins never change previous workout totals.
export function effectiveLoadKg(exercise, enteredKg) {
  const mode = bodyLoadMode(exercise.name);
  const body = cleanBodyWeight(exercise.bodyWeightKg);
  if (mode === 'band') return 0;
  if (mode === 'assisted') return body == null || enteredKg == null || enteredKg === '' ? 0 : Math.max(0, body - Number(enteredKg));
  const weight = Number(enteredKg) || 0;
  if (mode === 'full' && body != null) return body + weight;
  const dumbbell = dumbbellLoad(exercise.name);
  const doubled = dumbbell === 'pair-per-side' || dumbbell === 'pair' ||
    (!exercise.unilateral && usesKettlebellPair(exercise.name)) ||
    (dumbbell === 'one-per-side' && !exercise.unilateral && !oneDumbbellPerSide.has(exerciseId(exercise.name)));
  return doubled ? weight * 2 : weight;
}

export function workingRowVolume(exercise, row) {
  const reps = Number(row?.r), weight = Number(row?.w);
  if (!row?.done || measurement(exercise, false) === 'seconds' || !Number.isSafeInteger(reps) || reps <= 0 ||
      !Number.isFinite(weight) || weight < 0) return 0;
  const unilateral = row.setup?.unilateral ?? exercise.unilateral;
  // Previously unclassified rows were entered as a total. A new dumbbell
  // equipment label must never double their historical volume.
  if (!unilateral && entries.get(exerciseId(exercise.name))?.legacyTotalLoad) return weight * reps;
  const load = effectiveLoadKg({ ...exercise, unilateral }, row.w);
  return load * reps;
}

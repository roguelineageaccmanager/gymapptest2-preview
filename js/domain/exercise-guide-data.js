import { ATTACHMENTS, attachmentOptions } from './attachments.js';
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

// These are the existing picker exclusions. Historical records still resolve.
export function isSelectableGuideExercise(entry) {
  return !!entry && exerciseName(entry.name) === entry.name && entry.name !== 'Dumbbell External Rotation'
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
    attachmentIds:freeze(attachmentOptions(entry.name).filter(key => key !== 'none' && Object.hasOwn(ATTACHMENTS,key))),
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

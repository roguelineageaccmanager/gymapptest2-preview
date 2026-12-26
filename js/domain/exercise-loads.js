// The catalogue identity sets the equipment. A cable EZ attachment, for
// example, never changes a stack into a free bar. Keep stored IDs unchanged.
import {CATALOG} from './catalog.js';
import {EXERCISE_LOAD_DATA} from './exercise-load-data.js';
import {exerciseId, exerciseName} from './exercises.js';
import {attachmentFor, gripFor, setupAttachments, loggingPositions, setupShortcut} from './attachments.js';
import {dumbbellLoad, needsLoggingSides, usesKettlebellPair} from './exercise-logging.js';
import {measurement, isTimedCardioExercise} from './measurement.js';

const entries = new Map(CATALOG.filter(e => exerciseName(e.name) === e.name).map(e => [exerciseId(e.name), e]));
const noWeight = new Set(['band','timed','distance','none']);
const bars = new Set(['barbell','ez-bar','smith']);
const externalLoads = new Set([...bars,'plates','plate-machine','stack','cable','dumbbell','kettlebell','manual']);

function loggingConvention(name, kind, unilateral, legacyTotalLoad) {
  if (legacyTotalLoad) return ['historical-total','kg total'];
  if (noWeight.has(kind)) return [kind,''];
  if (kind === 'assistance') return ['assistance','Assist kg'];
  if (kind === 'bodyweight' || kind === 'added') return ['added-only','Added kg'];
  if (bars.has(kind)) return ['bar-included','kg including bar'];
  if (kind === 'dumbbell') return dumbbellLoad(name) === 'shared'
    ? ['shared-dumbbell','kg for one shared dumbbell'] : ['per-dumbbell','kg / dumbbell'];
  if (kind === 'kettlebell') return usesKettlebellPair(name) && !unilateral
    ? ['per-kettlebell','kg / kettlebell'] : ['one-kettlebell','kg for one kettlebell'];
  if (kind === 'stack' || kind === 'cable') return unilateral
    ? ['stack-per-side','kg shown / side'] : ['stack-display','kg shown on stack'];
  if (kind === 'plate-machine') return unilateral
    ? ['plates-per-side','kg of plates / side'] : ['plates-total','kg of plates total'];
  if (kind === 'plates') return ['plates-total','kg of plates total'];
  if (kind === 'manual' && EXERCISE_LOAD_DATA.get(exerciseId(name))?.issue) return ['manual','kg'];
  return unilateral ? ['per-side','kg / side'] : ['total','kg total'];
}

export function exerciseLoad(exercise, {historical = false} = {}) {
  const name = exerciseName(exercise.name);
  const id = exerciseId(name), entry = entries.get(id), data = EXERCISE_LOAD_DATA.get(id);
  const savedSide = exercise.unilateral ?? (exercise.sides === 'both' ? true : undefined);
  const unilateral = savedSide ?? !!(historical ? entry?.unilateral && !entry.legacyUnpaired
    : entry?.unilateral || needsLoggingSides(name));
  const legacyTotalLoad = !!(historical && entry?.legacyTotalLoad && !unilateral);
  const preset = setupShortcut(name);
  const hardware = exercise.attachment && exercise.attachment !== 'none' ? exercise.attachment : preset?.attachment;
  const attachment = hardware ? attachmentFor(name, hardware) || '' : '';
  const position = exercise.grip && exercise.grip !== 'default' ? exercise.grip
    : !preset?.attachment || preset.attachment === attachment ? preset?.grip : undefined;
  const grip = gripFor(name, position) || (preset && position === preset.grip ? preset.grip : '') || '';
  const attachments = setupAttachments(name, unilateral).filter(a => a !== 'none');
  const positions = loggingPositions(name, attachment, unilateral);
  const validHardware = hardware ? (attachments.length ? attachments.includes(attachment) : !!attachment) : !attachments.length;
  const validPosition = positions.length ? positions.includes(grip)
    : !position || !!grip && (!attachments.length || grip === preset?.grip);
  const complete = !!(validHardware && validPosition);
  const unit = measurement(exercise, !historical);
  const kind = isTimedCardioExercise(name) && unit === 'seconds' ? 'timed' : data?.kind || 'manual';
  const [convention,label] = loggingConvention(name, kind, unilateral, legacyTotalLoad);
  const horns = kind === 'plate-machine' && unilateral ? 1 : data?.horns ?? (bars.has(kind) ? 2 : 0);
  const canEnterWeight = !noWeight.has(kind);
  const key = JSON.stringify([id,unilateral,attachment,grip]);
  return {
    id, key, name, equipment:entry?.equipment || 'other', kind, convention, label, unilateral,
    attachment, grip, complete, legacyTotalLoad, measurement:unit, horns,
    singlePlate:!!data?.singlePlate, specialBar:!!data?.specialBar, compound:!!data?.compound,
    issue:data ? data.issue || '' : 'Outside the catalogue. Use exact entry.',
    canEnterWeight, canWarmup:!!data && complete && !historical && unit === 'reps' && externalLoads.has(kind),
  };
}

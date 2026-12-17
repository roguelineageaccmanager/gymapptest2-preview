import { exerciseId } from './exercises.js';
import { ATTACHMENTS, GRIPS, attachmentFor, attachmentOptions, setupExerciseId, setupShortcut } from './attachments.js';
import { isSecondsTarget } from './measurement.js';
import { SIDE_VARIANTS } from './side-variants.js';
import { rankModelEntry } from './rank-models.js';

// Display grouping only. Original catalogue IDs and rows remain in the log.
const curlNames = ['cable curl', 'single arm cable curl'];
export const baseLift = name => curlNames.includes(exerciseId(name)) ? 'Cable Curl' : name;
export const sameLift = (a,b) => exerciseId(baseLift(a)) === exerciseId(baseLift(b));

const hasAttachments = name => attachmentOptions(name).some(value => !['none','liftingstraps'].includes(value));
const comparisonFamilies = new Map(SIDE_VARIANTS.filter(names => names.slice(0,2).some(hasAttachments))
  .flatMap(([base,side,,aliases=[]]) => [base,side,...aliases].map(name => [setupExerciseId(name),setupExerciseId(base)])));
function comparisonId(name) {
  const id = setupExerciseId(baseLift(name));
  return comparisonFamilies.get(id) || id;
}

export function recordedSetup(exercise, row = {}) {
  const shortcut = setupShortcut(exercise.name);
  const selected = row.setup?.attachment ?? exercise.attachment;
  const attachment = selected && selected !== 'none' ? selected : shortcut?.attachment ?? selected ?? attachmentFor(exercise.name) ?? '';
  const exerciseMode = exercise.unilateral ??
    (exercise.sides === 'both' || /^single.arm /i.test(exercise.name) ? true : undefined);
  const unilateral = row.setup?.unilateral ?? exerciseMode;
  // Older rows recorded the attachment and arm mode before grip was stored.
  // Do not copy the final setup onto a set done with different equipment.
  const exerciseAttachment = exercise.attachment ?? shortcut?.attachment ?? attachmentFor(exercise.name);
  const sameSetup = !row.setup || (!!unilateral === !!exerciseMode &&
    (attachment || 'none') === (exerciseAttachment || 'none'));
  const grip = row.setup?.grip ?? (sameSetup ? exercise.grip : undefined);
  const preset = sameSetup && (!shortcut?.attachment || shortcut.attachment === attachment) ? shortcut?.grip : undefined;
  const straps = row.setup?.straps ?? exercise.straps;
  return {attachment, unilateral, grip: grip && grip !== 'default' ? grip : preset ?? 'default',
    ...(typeof straps === 'boolean' ? {straps} : {})};
}
export function setupText(setup) {
  return [ATTACHMENTS[setup.attachment], setup.grip && setup.grip !== 'default' ? GRIPS[setup.grip] : '', setup.grip?.startsWith('feet') || setup.unilateral === undefined ? '' : setup.unilateral ? 'Single arm' : 'Both arms', setup.straps ? 'Lifting straps' : ''].filter(Boolean).join(' · ') || 'Setup unknown';
}
export const setupKey = setup => JSON.stringify([setup.attachment || '', setup.unilateral ?? null, setup.grip || '']);
function comparisonSetup(exercise) {
  const setup = recordedSetup(exercise);
  return {...setup,unilateral:setup.unilateral ?? !!rankModelEntry(exercise.name)?.unilateral};
}

export function comparableRows(logs, exercise) {
  const setup = comparisonSetup(exercise);
  const id = comparisonId(exercise.name);
  if (hasAttachments(exercise.name) && (!setup.attachment || setup.attachment === 'none')) return [];
  for (const date of Object.keys(logs).sort().reverse()) {
    // A later correction changes sync time, not the order of performances.
    const at = record => Date.parse(record.performedAt) || Date.parse(record.time) || 0;
    for (const session of [...logs[date]].reverse().sort((a,b) => at(b) - at(a) || String(b.id || '').localeCompare(a.id || ''))) {
      for (const lift of session.exercises || []) {
        if (comparisonId(lift.name) !== id || isSecondsTarget(lift.target) !== isSecondsTarget(exercise.target)) continue;
        const rows = setupRuns(lift).flatMap(run => {
          const prior = comparisonSetup(run);
          if ((prior.attachment || 'none') !== (setup.attachment || 'none') ||
              prior.grip !== setup.grip || prior.unilateral !== setup.unilateral) return [];
          const done = row => row?.done && +row.r > 0;
          if (!run.sets.some(done)) return [];
          if (!setup.unilateral) return run.sets.filter(done);
          if (exercise.side) return run.sets.filter((row,index) => done(row) && (index % 2 ? 'R' : 'L') === exercise.side);
          const length = Math.ceil((run.sets.findLastIndex(done) + 1) / 2) * 2;
          return Array.from({length}, (_,i) => done(run.sets[i]) ? run.sets[i] : {w:'',r:'',done:false});
        });
        if (rows.length) return rows;
      }
    }
  }
  return [];
}

export function timerElapsed(clock, now = Date.now()) {
  return Math.max(0,Number(clock?.elapsed) || 0) + (clock?.since ? Math.max(0,now-clock.since) : 0);
}

// Feed legacy consumers homogeneous runs. A right-only set has an empty left
// slot so it cannot be paired with the next round or a different attachment.
export function setupRuns(exercise) {
  if (!exercise.sets?.some(row => row?.setup)) return [exercise];
  const runs = [];
  let previous;
  for (const row of exercise.sets) {
    let run = runs.at(-1);
    // A blank legacy row can be the unperformed partner of the preceding side.
    if (!row?.setup && !row?.done && !row?.w && !row?.r && run?.unilateral && run.sets.length % 2) {
      run.sets.push(row);
      continue;
    }
    const setup = recordedSetup(exercise,row), key = setupKey(setup);
    if (!run || key !== previous) {
      run = {...exercise,...setup,sets:[]};
      runs.push(run);previous=key;
    }
    const side=row?.setup?.side;
    if (setup.unilateral && side && (run.sets.length%2 ? 'R':'L') !== side) run.sets.push({w:'',r:'',done:false});
    run.sets.push(row);
  }
  return runs;
}

export function liftTimeline(logs,name) {
  const entries = [];
  for (const date of Object.keys(logs).sort()) {
    for (const session of [...logs[date]].sort((a,b)=>String(a.performedAt || a.time).localeCompare(String(b.performedAt || b.time)))) {
      for (const exercise of session.exercises || []) {
        if (!sameLift(name,exercise.name)) continue;
        for (const row of exercise.sets || []) {
          if (!row?.done) continue;
          const setup=recordedSetup(exercise,row),timed=isSecondsTarget(exercise.target);
          entries.push({date,day:session.day,name:exercise.name,bodyWeightKg:exercise.bodyWeightKg,setup,key:JSON.stringify([setupKey(setup),timed]),timed,row});
        }
      }
    }
  }
  return entries;
}

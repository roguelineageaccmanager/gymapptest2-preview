import { exerciseId } from './exercises.js';
import { ATTACHMENTS, GRIPS, attachmentOptions } from './attachments.js';
import { isSecondsTarget } from './measurement.js';

// Display grouping only. Original catalogue IDs and rows remain in the log.
const curlNames = ['cable curl', 'single arm cable curl'];
export const baseLift = name => curlNames.includes(exerciseId(name)) ? 'Cable Curl' : name;
export const sameLift = (a,b) => exerciseId(baseLift(a)) === exerciseId(baseLift(b));

export function recordedSetup(exercise, row = {}) {
  const attachment = row.setup?.attachment ?? exercise.attachment ?? '';
  const unilateral = row.setup?.unilateral ?? exercise.unilateral ??
    (exercise.sides === 'both' || /^single.arm /i.test(exercise.name) ? true : undefined);
  return {attachment, unilateral, grip: (row.setup?.grip ?? exercise.grip) || 'default'};
}
export function setupText(setup) {
  return [ATTACHMENTS[setup.attachment], setup.grip && setup.grip !== 'default' ? GRIPS[setup.grip] : '', setup.unilateral === undefined ? '' : setup.unilateral ? 'Single arm' : 'Both arms'].filter(Boolean).join(' · ') || 'Setup unknown';
}
export const setupKey = setup => JSON.stringify([setup.attachment || '', setup.unilateral ?? null, setup.grip || '']);
export function comparableRows(logs, exercise) {
  const setup = recordedSetup(exercise);
  const configurable = attachmentOptions(exercise.name).some(a => !['none','liftingstraps'].includes(a));
  if (configurable && (!setup.attachment || setup.attachment === 'none' || setup.unilateral === undefined)) return [];
  for (const date of Object.keys(logs).sort().reverse()) {
    for (const session of [...logs[date]].reverse()) {
      for (const lift of session.exercises || []) {
        if (!sameLift(lift.name,exercise.name) || isSecondsTarget(lift.target) !== isSecondsTarget(exercise.target)) continue;
        const rows = setupRuns(lift).flatMap(run => {
          const prior = recordedSetup(run);
          if (prior.grip !== setup.grip ||
              (configurable ? setupKey(prior) !== setupKey(setup) :
                (prior.unilateral ?? false) !== (setup.unilateral ?? false) ||
                (prior.attachment || 'none') !== (setup.attachment || 'none'))) return [];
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
          entries.push({date,day:session.day,name:exercise.name,setup,key:JSON.stringify([setupKey(setup),timed]),timed,row});
        }
      }
    }
  }
  return entries;
}

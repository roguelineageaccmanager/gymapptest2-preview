import { parseYmd, ymd } from '../core/dates.js';
import { BODY_REGION_GROUPS, liftBodyRegion } from './body-regions.js';
import { exerciseId } from './exercises.js';
import { exerciseLoad } from './exercise-loads.js';
import { bodyLoadMode, hasComparableWeight } from './exercise-logging.js';
import { sessionKey, sessionLoad, usesSideRows, workingSetProgress } from './logs.js';
import { measurement } from './measurement.js';
import { movement, rankSetupKey, strengthStats } from './ranks.js';
import { setupRuns } from './set-setup.js';
import { rankSchedule } from './week-plan.js';

const regionNames = new Map(BODY_REGION_GROUPS);
const performed = session => Date.parse(session.performedAt ?? session.time) || 0;

/** Qualify a record's entered weight, which may be one side of the total load. */
export function recordLoadLabel({ convention }) {
  return ({
    'added-only':'added', 'per-dumbbell':'each', 'per-kettlebell':'each',
    'shared-dumbbell':'shared', 'historical-total':'total',
    'plates-per-side':'per side', 'stack-per-side':'per side', 'per-side':'per side',
  })[convention] || '';
}

// Use performance time, not the timestamp of a later correction. Equal times
// retain the logged order used by strengthStats. The save may already be in logs.
function earlierLogs(logs, date, session) {
  const before = {};
  const key = sessionKey(date, session);
  for (const [day, list] of Object.entries(logs)) {
    if (day > date || !Array.isArray(list)) continue;
    if (day < date) {
      before[day] = session.id ? list.filter(item => item.id !== session.id) : list;
      continue;
    }
    const index = list.findIndex(item => sessionKey(day, item) === key);
    const time = performed(session);
    before[date] = list.filter((item, i) => {
      if (sessionKey(day, item) === key) return false;
      const at = performed(item);
      return at === time ? i < index : at < time;
    });
  }
  return before;
}

// Resolve catalogue, muscle and hardware rules once per setup, including
// custom lifts that only have a muscle assignment in the saved plan.
function loadRules(workouts) {
  const cache = new Map();
  return lift => {
    const { name, unilateral, attachment, grip } = lift;
    const lookup = JSON.stringify([name, unilateral, attachment, grip, measurement(lift, false)]);
    if (!cache.has(lookup)) {
      const rule = exerciseLoad(lift, { historical: true });
      const { muscle, reason } = movement(name, workouts, unilateral, lift);
      const allowZero = rule.measurement === 'seconds' || rule.kind === 'bodyweight' || !!bodyLoadMode(name);
      // A real kg or time record does not require a strength benchmark.
      const comparable = !!muscle && rule.complete && hasComparableWeight(name) &&
        !['band', 'assistance', 'none', 'distance'].includes(rule.kind) &&
        reason !== 'band-resistance-not-kilograms';
      cache.set(lookup, { ...rule, muscle, comparable, allowZero });
    }
    return cache.get(lookup);
  };
}

// Work within a single saved setup at a time. Never compact a partial left
// or right round into the next one, even across a mid-session grip change.
function completedRuns(session, rules, ids) {
  const runs = [];
  for (const exercise of session.exercises || []) {
    if (!exercise?.name?.trim() || !Array.isArray(exercise.sets)) continue;
    if (ids && !ids.has(exerciseId(exercise.name))) continue;
    for (const run of setupRuns(exercise)) {
      const unilateral = usesSideRows(run), size = unilateral ? 2 : 1;
      const sets = [];
      for (let i = 0; i < run.sets.length; i += size) {
        const rows = run.sets.slice(i, i + size);
        if (workingSetProgress({ ...run, unilateral, sets: rows }).done) sets.push(...rows);
      }
      if (!sets.length) continue;
      const lift = { ...run, unilateral, sets };
      const rule = rules(lift);
      const key = JSON.stringify([rule.key, rule.measurement, rule.convention, !!run.straps]);
      runs.push({ exercise: lift, rule, key, size });
    }
  }
  return runs;
}

function summary(date, session, runs) {
  const { sets, volume } = sessionLoad({ exercises: runs.map(run => run.exercise) });
  let reps = 0, seconds = 0;
  for (const { exercise, rule } of runs) {
    const total = exercise.sets.reduce((sum, row) => sum + Number(row.r), 0);
    if (rule.measurement === 'seconds') seconds += total;
    else reps += total;
  }
  return { date, day: session.day, duration: Math.max(0, Number(session.duration) || 0),
    sets, volume, reps, seconds, exercises: new Set(runs.map(run => run.rule.id)).size };
}

function trainedMuscles(runs) {
  const counts = new Map();
  for (const { exercise, size, rule } of runs) {
    const id = liftBodyRegion(rule);
    if (regionNames.has(id)) counts.set(id, (counts.get(id) || 0) + exercise.sets.length / size);
  }
  return [...counts].map(([id, sets]) => ({ id, name: regionNames.get(id), sets }))
    .sort((a, b) => b.sets - a.sets);
}

// Compare the heaviest completed round and the most reps/seconds at a
// specific load. An unmatched load or a first visit is not a record.
function collectBest(best, runs, date, eligible) {
  for (const { exercise, key, rule, size } of runs) {
    if (!rule.comparable || !eligible.has(key)) continue;
    const timed = rule.measurement === 'seconds';
    const entry = best.get(key) || { exercise, timed, convention: rule.convention, loads: new Map() };
    for (let i = 0; i < exercise.sets.length; i += size) {
      const rows = exercise.sets.slice(i, i + size);
      const weights = rows.map(row => Number(row.w ?? 0));
      if (weights.some(w => !Number.isFinite(w) || w < 0 || (!rule.allowZero && !w))) continue;
      const weight = Math.min(...weights);
      // Both sides must have achieved the claimed weight. A reps record
      // additionally requires the same resistance on both sides.
      if (!timed && weight > (entry.heaviest?.value || 0)) entry.heaviest = { value: weight, date };
      if (weights.some(w => w !== weight)) continue;
      const value = Math.min(...rows.map(row => Number(row.r)));
      if (value > (entry.loads.get(weight)?.value || 0)) entry.loads.set(weight, { value, date });
    }
    best.set(key, entry);
  }
}

function comparisons(logs, date, session, runs, hidden, rules, compareWorkout = true) {
  const targets = runs.filter(({ rule }) => rule.comparable && !hidden.has(rule.id));
  const eligible = new Set(targets.map(run => run.key));
  const ids = new Set(targets.map(run => run.rule.id));
  const current = new Map(), earlier = new Map();
  collectBest(current, runs, date, eligible);
  const signature = list => JSON.stringify([...new Set(list.map(run => run.key))].sort());
  const layout = signature(runs);
  let previous = null;
  for (const day of Object.keys(logs).sort().reverse()) {
    for (const other of [...logs[day]].sort((a, b) => performed(a) - performed(b)).reverse()) {
      if (other.locationId != null && other.locationId !== (session.locationId || '')) continue;
      const match = compareWorkout && !previous && runs.length && session.day?.trim() && other.day === session.day;
      const prior = completedRuns(other, rules, match ? null : ids);
      if (match && signature(prior) === layout) {
        previous = summary(day, other, prior);
      }
      collectBest(earlier, prior, day, eligible);
    }
  }
  const records = [];
  for (const [key, { exercise, timed, convention, heaviest, loads }] of current) {
    const old = earlier.get(key);
    if (!old) continue;
    const record = (metric, value, weight, prior) => ({
      name: exercise.name, exercise, metric, value, weight, convention, previous: prior.value, date: prior.date,
    });
    if (old.heaviest && heaviest?.value > old.heaviest.value) {
      records.push(record('weight', heaviest.value, heaviest.value, old.heaviest));
      continue;
    }
    for (const [weight, { value }] of [...loads].sort(([a], [b]) => b - a)) {
      const prior = old.loads.get(weight);
      if (prior && value > prior.value) {
        records.push(record(timed ? 'seconds' : 'reps', value, weight, prior));
        break;
      }
    }
  }
  return { records, previous };
}

// Division LP resets on promotion. Above Diamond, one score point is one LP.
const totalLP = rank => Math.min(rank.score, 700) * 4 + Math.max(0, rank.score - 700);
export function rankDelta(before, after) {
  return before && after ? totalLP(after) - totalLP(before) : null;
}
const change = (before, after) => ({ before, after, delta: rankDelta(before, after) });

function rankChanges(state, date, session, runs, earlier, currentStrengthStats) {
  const { weekPlan, rotation, hiddenStatsExercises = [] } = state.settings || {};
  const split = rankSchedule(state.schedule, weekPlan, rotation, parseYmd(date));
  const stats = logs => strengthStats(logs, state.weights, state.workouts || {}, date, split, hiddenStatsExercises);
  const before = stats(earlier);
  // The app cache covers the whole of today. Reuse it only for the exact
  // saved object, with every other eligible session included in "before".
  const logs = state.logs || {};
  const latest = currentStrengthStats && date === ymd() && logs[date]?.includes(session) &&
    earlier[date].length === logs[date].length - 1 &&
    Object.keys(earlier).every(day => day === date || earlier[day].length === logs[day].length);
  const after = latest ? currentStrengthStats() : stats({ ...earlier, [date]: [...(earlier[date] || []), session] });
  const old = new Map(before.exercises.map(lift => [rankSetupKey(lift), lift.rank]));
  const logged = new Map(runs.map(({ exercise }) => [rankSetupKey(exercise), exercise]));
  const lifts = [];
  for (const lift of after.exercises) {
    // Only confirmed strength LP, never estimates or training-day points.
    if (!lift.active || !lift.rank || lift.bestSet?.date !== date) continue;
    const key = rankSetupKey(lift), prior = old.get(key) || null;
    if (prior?.score === lift.rank.score) continue;
    const { name, unilateral, attachment, grip } = lift;
    const exercise = logged.get(key) || { name, unilateral, attachment, grip };
    lifts.push({ name, exercise, ...change(prior, lift.rank) });
  }
  return { overall: change(before.overall, after.overall), lifts };
}

/** Reconstruct one saved workout, in kg and seconds, without changing history. */
export function workoutRecap(state, date, session, currentStrengthStats) {
  const earlier = earlierLogs(state.logs || {}, date, session);
  const rules = loadRules(state.workouts), runs = completedRuns(session, rules);
  const hidden = new Set((state.settings?.hiddenStatsExercises || []).map(exerciseId));
  const { records, previous } = comparisons(earlier, date, session, runs, hidden, rules);
  const { overall, lifts } = rankChanges(state, date, session, runs, earlier, currentStrengthStats);
  const highlights = new Map();
  for (const { exercise } of [...records, ...lifts, ...runs]) {
    highlights.set(rankSetupKey(exercise), exercise);
    if (highlights.size === 3) break;
  }
  return { ...summary(date, session, runs), muscles: trainedMuscles(runs),
    previous, records, overall, lifts, highlights: [...highlights.values()] };
}

/** Today's count includes each record-setting setup once, with no rank calculation. */
export function recordCount(state, date, sessions) {
  const hidden = new Set((state.settings?.hiddenStatsExercises || []).map(exerciseId));
  const rules = loadRules(state.workouts), found = new Set();
  const logs = { ...state.logs, [date]: sessions };
  for (const session of sessions) {
    const runs = completedRuns(session, rules);
    if (!runs.some(run => run.rule.comparable && !hidden.has(run.rule.id))) continue;
    const earlier = earlierLogs(logs, date, session);
    const { records } = comparisons(earlier, date, session, runs, hidden, rules, false);
    for (const { exercise } of records) found.add(rankSetupKey(exercise));
  }
  return found.size;
}

// A read-only view of the same normalized entries that loadState would use.
// Only the original, validated raw strings are passed on to the restore path.
import { readWorkoutBackup } from './backup.js';
import { sanitizeLogs, sessionKey } from './logs.js';
import { mergeScheduleHistory, sanitizeSchedule, sanitizeWorkouts, stableStringify, upgradeExercises } from './plan.js';
import { sanitizeWeights } from './weights.js';

function entries(data) {
  const read = (key, fallback = {}) => data[key] == null ? fallback : JSON.parse(data[key]);
  const routines = sanitizeWorkouts(read('gymCustomWorkouts'));
  upgradeExercises(routines);
  const logs = sanitizeLogs(read('gymLogs'));
  const sessions = new Map();
  for (const date of Object.keys(logs).sort().reverse()) {
    for (const session of logs[date]) {
      // Preserve multiple sessions on a day and repeated legacy identities.
      const id = sessionKey(date, session);
      const group = sessions.get(id) || [];
      group.push({date, session});
      sessions.set(id, group);
    }
  }
  const workouts = new Map();
  for (const [id, list] of sessions) {
    list.forEach((value, i) => workouts.set(JSON.stringify([id, i]), value));
  }
  const weights = sanitizeWeights(read('bodyWeightLogs', []));
  const {weekPlan, rotation, ...settings} = read('gymSettings');
  const schedule = sanitizeSchedule(read('gymPlanSchedule'), routines);
  const days = Object.entries(schedule).filter(([, name]) => !!name);
  if (weekPlan) days.push(['weekPlan', weekPlan]);
  if (rotation) days.push(['rotation', rotation]);
  const history = mergeScheduleHistory(read('gymPlanScheduleHistory'));
  if (Object.keys(history).length) days.push(['history', history]);
  if (data.gymRestImage) days.push(['restImage', data.gymRestImage]);
  if (data.gymFavoriteGyms) settings.gymFavoriteGyms = read('gymFavoriteGyms');
  return {
    routines: new Map(Object.entries(routines)), workouts,
    weights: new Map(weights.reverse().map(row => [row.date, row.weight])),
    schedule: new Map(days), settings: new Map(Object.entries(settings)),
    dates: Object.keys(logs).sort(), dayCount: Object.values(schedule).filter(Boolean).length,
    mode: weekPlan?.on ? (weekPlan.freestyle ? 'freestyle' : 'weekPlan') : rotation?.on ? 'rotation' : 'weekly',
  };
}

function differences(local, backup) {
  const changes = {added: [], missing: [], changed: [], same: []};
  for (const key of new Set([...backup.keys(), ...local.keys()])) {
    const before = local.get(key), after = backup.get(key);
    const kind = !local.has(key) ? 'added' : !backup.has(key) ? 'missing'
      : stableStringify(before) !== stableStringify(after) ? 'changed' : 'same';
    changes[kind].push({key, before, after});
  }
  return {local: local.size, backup: backup.size, ...changes};
}

export function inspectWorkoutBackup(text, localData) {
  const file = readWorkoutBackup(text);
  const local = entries(localData), backup = entries(file.data);
  const groups = {};
  for (const key of ['routines','workouts','weights','schedule','settings']) {
    groups[key] = differences(local[key], backup[key]);
  }
  const range = ({dates}) => dates.length ? [dates[0], dates.at(-1)] : [];
  groups.workouts.ranges = [range(local), range(backup)];
  groups.schedule.modes = [local.mode, backup.mode];
  groups.schedule.local = local.dayCount;
  groups.schedule.backup = backup.dayCount;
  return {...file, groups};
}

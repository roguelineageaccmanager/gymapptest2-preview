// Analytics summaries for the Stats tab: weekly volume, records, e1RM history,
// month comparison, body-weight trend and rank-ups. Pure functions, no DOM.
// Only completed working sets count (warm-ups live in exercise.warmups); timed sets are skipped.
import { addDays, parseYmd, startOfWeek, ymd } from '../core/dates.js';
import { isSecondsTarget } from './measurement.js';
import { exerciseId, exerciseName } from './exercises.js';
import { eachSession, usesSideRows, workingSetProgress, workoutVolume } from './logs.js';
import { rankFromScore } from './ranks.js';
import { hasComparableWeight } from './exercise-logging.js';
import { setupRuns } from './set-setup.js';

const num = value => parseFloat(value) || 0;
const loadExercises = session => (session.exercises || []).filter(exercise => exercise && !isSecondsTarget(exercise.target) && hasComparableWeight(exercise.name));
const doneSets = exercise => (exercise.sets || []).filter(set => set?.done && num(set.r) > 0);

/** Epley estimate; a single rep is the lift itself. */
export function epley(weight, reps) {
  const w = num(weight), r = Math.floor(num(reps));
  if (!(w > 0) || !(r >= 1)) return 0;
  return r === 1 ? w : w * (1 + r / 30);
}
const round1 = value => Math.round(value * 10) / 10;

/** Working sets and tonnage (kg × reps) of one session. */
function sessionLoad(session) {
  const sets = (session.exercises || []).reduce((total, exercise) => total + workingSetProgress(exercise).done, 0);
  return { sets, volume: workoutVolume(session) };
}

/** Last `weeks` Monday-based weeks, oldest first: [{ start, sets, volume, workouts }]. */
export function weeklyVolume(logs, today = ymd(), weeks = 12) {
  const first = addDays(startOfWeek(parseYmd(today)), -7 * (weeks - 1));
  const rows = Array.from({ length: weeks }, (_, i) => ({ start: ymd(addDays(first, 7 * i)), sets: 0, volume: 0, workouts: 0 }));
  const firstDay = rows[0].start;
  eachSession(logs, (session, date) => {
    if (date < firstDay || date > today) return;
    // Whole days first, so a daylight-saving hour can't move a session into the previous week.
    const index = Math.floor(Math.round((parseYmd(date) - first) / 864e5) / 7);
    const row = rows[Math.min(weeks - 1, Math.max(0, index))];
    const load = sessionLoad(session);
    row.sets += load.sets; row.volume += load.volume; row.workouts++;
  });
  rows.forEach(row => { row.volume = Math.round(row.volume); });
  return rows;
}

/** Workouts, working sets and tonnage for this calendar month (so far) and the previous one. */
export function monthComparison(logs, today = ymd()) {
  const now = parseYmd(today);
  const prefix = date => ymd(date).slice(0, 7);
  const months = [prefix(now), prefix(new Date(now.getFullYear(), now.getMonth() - 1, 1))];
  const sums = months.map(month => ({ month, workouts: 0, sets: 0, volume: 0 }));
  eachSession(logs, (session, date) => {
    const sum = sums.find(entry => date.startsWith(entry.month));
    if (!sum || date > today) return;
    const load = sessionLoad(session);
    sum.workouts++; sum.sets += load.sets; sum.volume += load.volume;
  });
  sums.forEach(sum => { sum.volume = Math.round(sum.volume); });
  return { current: sums[0], previous: sums[1] };
}

/** Best completed set per exercise by Epley estimate: [{ id, name, w, r, e1rm, date, perSide, sets }], strongest first. */
export function personalRecords(logs, hidden = []) {
  const skip = new Set(hidden.map(exerciseId)), best = new Map();
  eachSession(logs, (session, date) => {
    for (const exercise of loadExercises(session)) {
      const id = exerciseId(exercise.name);
      if (skip.has(id)) continue;
      for (const run of setupRuns(exercise)) {
        const entry = best.get(id) || { id, name: exerciseName(exercise.name), sets: 0, e1rm: 0 };
        entry.sets += workingSetProgress(run).done;
        for (const set of doneSets(run)) {
          const e1rm = epley(set.w, set.r);
          if (e1rm > entry.e1rm || (e1rm > 0 && e1rm === entry.e1rm && num(set.w) > entry.w)) {
            Object.assign(entry, { w: num(set.w), r: Math.floor(num(set.r)), e1rm, date, perSide: usesSideRows(run) });
          }
        }
        best.set(id, entry);
      }
    }
  });
  return [...best.values()].filter(entry => entry.e1rm > 0).map(entry => ({ ...entry, e1rm: round1(entry.e1rm) })).sort((a, b) => b.e1rm - a.e1rm || a.name.localeCompare(b.name));
}

/** Best Epley estimate per day for one exercise, oldest first: [{ date, w }]. */
export function e1rmHistory(logs, name) {
  const id = exerciseId(name), days = new Map();
  eachSession(logs, (session, date) => {
    for (const exercise of loadExercises(session)) {
      if (exerciseId(exercise.name) !== id) continue;
      for (const set of doneSets(exercise)) {
        const e1rm = epley(set.w, set.r);
        if (e1rm > (days.get(date) || 0)) days.set(date, e1rm);
      }
    }
  });
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, w]) => ({ date, w: round1(w) }));
}

/** Trailing 7-day average of body-weight entries, one point per entry: [{ date, w }]. */
export function weightAverage(entries, days = 7) {
  return entries.map(entry => {
    const from = ymd(addDays(parseYmd(entry.date), -(days - 1)));
    const window = entries.filter(other => other.date >= from && other.date <= entry.date);
    return { date: entry.date, w: round1(window.reduce((sum, other) => sum + other.weight, 0) / window.length) };
  });
}

// Tier and division as one ascending step: Iron 4 = 0 … Diamond 1 = 27, Master = 28, …
const rankStep = rank => rank.division ? rank.index * 4 + (4 - rank.division) : 28 + rank.index - 7;

/** Days the overall rank rose above the previous trained day's rank, newest first: [{ date, rank, first }]. */
export function rankUps(history) {
  const out = [];
  let previous = null;
  for (const point of history) {
    const rank = rankFromScore(point.w);
    if (!previous || rankStep(rank) > rankStep(previous)) out.push({ date: point.date, rank, first: !previous });
    previous = rank;
  }
  return out.reverse();
}

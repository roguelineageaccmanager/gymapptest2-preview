// Rotation plans: a repeating cycle (for example Push, Pull, Rest) instead of fixed weekdays.
// The cycle continues from the last workout of it that was logged, so training on a rest
// day or skipping a day shifts everything after it. The next 7 days are written into the
// normal weekly schedule, so Today, the calendar, streaks and ranks keep working unchanged.
import { addDays, mondayIndex, parseYmd, ymd, isYmd } from '../core/dates.js';

export const MAX_ROTATION = 14;

/** { on, cycle: [workout name | null (Rest)], start? } or null. */
export function cleanRotation(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const cycle = Array.isArray(input.cycle)
    ? input.cycle.slice(0, MAX_ROTATION).map(v => (typeof v === 'string' && v.trim() && v.length <= 60 ? v : null))
    : [];
  const out = { on: input.on === true, cycle };
  if (isYmd(input.start)) out.start = input.start;
  return out;
}

// The index in the cycle of the last logged workout: where a name appears more than once
// (Push, Pull, Rest, Push, Legs, Rest), the workout logged before it decides which one.
function anchorIndex(cycle, latest, previous) {
  const hits = cycle.flatMap((name, i) => (name === latest ? [i] : []));
  if (hits.length < 2 || !previous) return hits[0];
  const before = i => {
    for (let step = 1; step < cycle.length; step++) {
      const name = cycle[(i - step + cycle.length) % cycle.length];
      if (name) return name;
    }
    return null;
  };
  return hits.find(i => before(i) === previous) ?? hits[0];
}

/**
 * The weekly schedule ({0..6: name | null}, Monday = 0) for today and the next 6 days,
 * or null when the rotation has no steps.
 */
export function rotationSchedule(rotation, logs, workouts, now = new Date()) {
  const cycle = (rotation?.cycle || []).map(name => (name && workouts?.[name] ? name : null));
  const n = cycle.length;
  if (!n) return null;
  const today = ymd(now);
  const names = new Set(cycle.filter(Boolean));
  // The two most recent logged workouts that are part of the cycle, newest first.
  const done = [];
  for (const date of Object.keys(logs || {}).filter(d => isYmd(d) && d <= today).sort().reverse()) {
    const sessions = (logs[date] || []).filter(s => names.has(s?.day));
    for (const s of [...sessions].reverse()) done.push({ date, name: s.day });
    if (done.length >= 2) break;
  }
  let next, from;
  if (done[0]) {
    next = anchorIndex(cycle, done[0].name, done[1]?.name) + 1;
    from = done[0].date;
  } else {
    // Nothing logged yet: the cycle starts on the day it was turned on.
    next = 0;
    from = ymd(addDays(parseYmd(rotation.start && rotation.start <= today ? rotation.start : today), -1));
  }
  // Days between the last workout and today: a rest step passes with the day, a workout
  // that was not done waits for the next day.
  for (let d = addDays(parseYmd(from), 1); ymd(d) < today; d = addDays(d, 1)) {
    if (!cycle[next % n]) next++;
    if (next > 10000) break;
  }
  const out = { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null };
  const start = parseYmd(today);
  for (let i = 0; i < 7; i++) {
    const day = addDays(start, i);
    if (i === 0 && done[0]?.date === today) { out[mondayIndex(day.getDay())] = done[0].name; continue; }
    out[mondayIndex(day.getDay())] = cycle[next % n];
    next++;
  }
  return out;
}

/** The next steps of the cycle from today, for a short preview ("Today Push · Tomorrow Pull"). */
export function rotationPreview(schedule, now = new Date(), days = 3) {
  return Array.from({ length: days }, (_, i) => schedule?.[mondayIndex(addDays(now, i).getDay())] || null);
}

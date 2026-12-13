// "This week" plans: instead of the same workout on the same weekday every week, the
// person picks what to train on each day of the current week. Each new week starts
// empty (with a one-tap copy of last week). The current week is written into the normal
// weekly schedule, so Today, the calendar, streaks and ranks keep working unchanged;
// the schedule history keeps what past weeks looked like.
import { addDays, mondayIndex, parseYmd, ymd, isYmd } from '../core/dates.js';

export const KEEP_WEEKS = 16;
export const MAX_WEEKS_AHEAD = 11;
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const okName = v => typeof v === 'string' && v.trim() !== '' && v.length <= 60;

/** The Monday ("YYYY-MM-DD") of the week `now` is in. */
export function weekKey(now = new Date()) {
  const day = parseYmd(ymd(now));
  return ymd(addDays(day, -mondayIndex(day.getDay())));
}

// A week's picks: { [0..6]: workout name | null (Rest) }; a missing day is not planned yet.
function cleanDays(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const i of DAYS) {
    if (!Object.hasOwn(input, i)) continue;
    if (input[i] === null) out[i] = null;
    else if (okName(input[i])) out[i] = input[i];
  }
  return out;
}

/** { on, weeks: { monday: picks }, fixed? } or null. `fixed` is the weekday plan to go back to. */
export function cleanWeekPlan(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const cleanWeeks = source => Object.fromEntries(Object.keys(source || {}).filter(isYmd).sort().slice(-KEEP_WEEKS)
    .map(key => [key, cleanDays(source[key])]));
  const out = { on: input.on === true, weeks: cleanWeeks(input.weeks) };
  if (out.on && input.freestyle === true) out.freestyle = true;
  if (input.exceptions && typeof input.exceptions === 'object') out.exceptions = cleanWeeks(input.exceptions);
  if (input.fixed && typeof input.fixed === 'object' && !Array.isArray(input.fixed)) {
    const fixed = cleanDays(input.fixed);
    out.fixed = Object.fromEntries(DAYS.map(i => [i, fixed[i] ?? null]));
    if (input.repeats === true) out.repeats = true;
  }
  return out;
}

export const freestyleOn = plan => plan?.on === true && plan.freestyle === true;

const weekStorage = plan => plan?.repeats ? 'exceptions' : 'weeks';

/** This week's picks (a copy). */
export const weekPicks = (plan, now = new Date()) => ({ ...(plan?.[weekStorage(plan)]?.[weekKey(now)] || {}) });

/** Last week's picks (a copy). */
export const lastWeekPicks = (plan, now = new Date()) => ({ ...(plan?.[weekStorage(plan)]?.[weekKey(addDays(now, -7))] || {}) });

/** Rank routines across the full training split, independent of temporary calendar changes. */
export function rankSchedule(schedule, plan, rotation, now = new Date()) {
  if (freestyleOn(plan)) return [];
  if (!plan?.on) return (rotation?.on && rotation.cycle?.some(Boolean)) ? rotation.cycle : schedule;
  if (plan.repeats) return [...Object.values(plan.fixed || {}), ...Object.values(weekPicks(plan, now))];
  return [...Object.values(lastWeekPicks(plan, now)), ...Object.values(weekPicks(plan, now))];
}

/** The weekly schedule ({0..6: name | null}, Monday = 0) for the current week. */
export function weekSchedule(plan, workouts, now = new Date()) {
  if (freestyleOn(plan)) return Object.fromEntries(DAYS.map(i => [i, null]));
  const picks = weekPicks(plan, now);
  return Object.fromEntries(DAYS.map(i => {
    const name = Object.hasOwn(picks, i) ? picks[i] : plan?.repeats ? plan.fixed?.[i] : null;
    return [i, name && Object.hasOwn(workouts || {}, name) ? name : null];
  }));
}

/** True for a day from today on that has nothing (not even Rest) picked this week. */
export function weekDayUnset(plan, i, workouts, now = new Date()) {
  if (i < mondayIndex(now.getDay())) return false;
  const picks = weekPicks(plan, now);
  if (!Object.hasOwn(picks, i) && plan?.repeats && Object.hasOwn(plan.fixed || {}, i)) return plan.fixed[i] !== null && !Object.hasOwn(workouts || {}, plan.fixed[i]);
  return !Object.hasOwn(picks, i) || (picks[i] !== null && !Object.hasOwn(workouts || {}, picks[i]));
}

/** A new plan with day `i` of this week set to a workout name or null (Rest). */
export function pickWeekDay(plan, i, value, now = new Date()) {
  const key = weekKey(now);
  const storage = weekStorage(plan);
  const weeks = { ...(plan?.[storage] || {}), [key]: { ...weekPicks(plan, now), [i]: value ?? null } };
  return cleanWeekPlan({ ...plan, [storage]:weeks });
}

/** A new plan with last week's picks copied into this week (days already picked stay). */
export function copyLastWeek(plan, now = new Date()) {
  const key = weekKey(now);
  const storage = weekStorage(plan);
  const weeks = { ...(plan?.[storage] || {}), [key]: { ...lastWeekPicks(plan, now), ...weekPicks(plan, now) } };
  return cleanWeekPlan({ ...plan, [storage]:weeks });
}

/** Renames a workout everywhere in the plan. */
export function renameInWeekPlan(plan, from, to) {
  if (!plan) return plan;
  const swap = days => Object.fromEntries(Object.entries(days || {}).map(([i, n]) => [i, n === from ? to : n]));
  const weeks = Object.fromEntries(Object.entries(plan.weeks || {}).map(([k, days]) => [k, swap(days)]));
  const exceptions = plan.exceptions && Object.fromEntries(Object.entries(plan.exceptions).map(([k,days])=>[k,swap(days)]));
  return cleanWeekPlan({ ...plan, weeks, exceptions, ...(plan.fixed ? { fixed: swap(plan.fixed) } : {}) });
}

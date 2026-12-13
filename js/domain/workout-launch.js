import { addDays, isYmd, mondayIndex, parseYmd, ymd } from '../core/dates.js';
import { scheduleOn, sanitizeWorkout } from './plan.js';
import { freestyleOn, weekPicks, weekSchedule } from './week-plan.js';
import { sessionKey, usesSideRows } from './logs.js';
import { CATALOG } from './catalog.js';
import { defaultTarget } from './measurement.js';
import { needsAttachment } from './attachments.js';
import { recordedSetup, setupRuns } from './set-setup.js';

export function plannedOn(state, date, today = ymd()) {
  const d = parseYmd(date), i = mondayIndex(d.getDay());
  const { schedule, scheduleHistory, settings, workouts } = state;
  if (date < today) return scheduleOn(schedule, scheduleHistory, date)[i];
  if (freestyleOn(settings.weekPlan)) return null;
  if (settings.rotation?.on && settings.rotation.cycle?.length)
    return date < ymd(addDays(parseYmd(today), 7)) ? schedule[i] : undefined;
  return settings.weekPlan?.on ? weekSchedule(settings.weekPlan, workouts, d)[i] : schedule[i];
}

// weekSchedule deliberately omits deleted routines. Keep the saved assignment
// available for a repair link without presenting it as a valid projection.
export function missingPick(state, now = new Date()) {
  const plan = state.settings.weekPlan;
  if (!plan?.on || freestyleOn(plan) || state.settings.rotation?.on) return '';
  const picks = weekPicks(plan, now), index = mondayIndex(now.getDay());
  const name = Object.hasOwn(picks,index) ? picks[index] : plan.repeats && plan.fixed?.[index];
  return name && !Object.hasOwn(state.workouts,name) ? name : '';
}

export function yesterdayChoice(state, today = ymd()) {
  const date = ymd(addDays(parseYmd(today), -1));
  if (freestyleOn(state.settings.weekPlan) || state.settings.rotation?.on || state.logs[date]?.length || state.bypass[date] ||
      !Object.keys(state.scheduleHistory || {}).some(start => start !== '0000-00-00' && isYmd(start) && start <= date && state.scheduleHistory[start]?.schedule)) return null;
  const name = plannedOn(state, date, today);
  return name && name !== plannedOn(state, today, today) && state.workouts[name]?.length &&
    !state.workouts[name].some(needsAttachment) ? name : null;
}

// Keep the setup of each working row. Fill a missing partner with a blank
// slot, never a copy of the other side's performance.
function blankRows(exercise) {
  return setupRuns(exercise).flatMap(run => {
    const setup = recordedSetup(run);
    setup.unilateral ??= usesSideRows(run);
    const count = run.sets.length + (setup.unilateral ? run.sets.length % 2 : 0);
    return Array.from({length:count}, (_,i) => ({
      setup: { ...setup, ...(setup.unilateral ? {side:i % 2 ? 'R' : 'L'} : {}) },
    }));
  });
}

export function lastPerformance(state, today = ymd()) {
  const deleted = new Set(state.deletedSessions);
  const at = record => Date.parse(record.performedAt) || Date.parse(record.time) || 0;
  for (const date of Object.keys(state.logs).filter(d => isYmd(d) && d <= today).sort().reverse()) {
    const cleared = Number(state.deletedDates?.[date]) || Date.parse(state.deletedDates?.[date]) || 0;
    const records = [...(state.logs[date] || [])].sort((a,b) =>
      at(b) - at(a) || (sessionKey(date,b) > sessionKey(date,a) ? 1 : sessionKey(date,b) < sessionKey(date,a) ? -1 : 0));
    for (const record of records) {
      if (!record.day || Date.parse(record.performedAt) > Date.now() || deleted.has(sessionKey(date, record)) ||
          (cleared && (Date.parse(record.time) || 0) <= cleared)) continue;
      const lifts = record.exercises?.filter(e => e.sets?.some(row => row.done));
      if (!lifts?.length) continue;
      const rows = Object.fromEntries(lifts.map(e => [e.name, blankRows(e)]));
      const exercises = sanitizeWorkout(lifts.map(({name, target, attachment, grip, cat, straps}) => ({
        name, target:target || defaultTarget(name), cat:cat || CATALOG.find(item => item.name === name)?.cat,
        attachment:attachment ?? rows[name].at(-1).setup.attachment,
        grip:grip ?? rows[name].at(-1).setup.grip, straps:straps ?? rows[name].at(-1).setup.straps,
        unilateral: rows[name].at(-1).setup.unilateral,
        sets: rows[name].length,
      })));
      if (exercises.length !== lifts.length || exercises.some(needsAttachment)) continue;
      return { name: record.day, exercises, rows };
    }
  }
  return null;
}

// Keeps the weekly schedule in step with a "This week" plan (see domain/week-plan.js):
// on start, when the plan or settings change and when a new day (or week) begins.
import { state, savePlan, saveSettings } from '../state.js';
import { listen } from '../core/store.js';
import { ymd } from '../core/dates.js';
import { weekSchedule, cleanWeekPlan } from '../domain/week-plan.js';

export const weekPlanOn = () => state.settings.weekPlan?.on === true;

/** Writes this week's picks into the weekly schedule. True when something changed. */
export function applyWeekPlan({deliberateRemoval = false} = {}) {
  if (!weekPlanOn()) return false;
  const next = weekSchedule(state.settings.weekPlan, state.workouts);
  if (Object.keys(next).every(day => (state.schedule[day] || null) === next[day])) return false;
  state.schedule = next;
  savePlan({deliberateRemoval});
  return true;
}

/** Saves a new week plan and applies it right away. */
export function saveWeekPlan(plan, options) {
  state.settings.weekPlan = cleanWeekPlan(plan);
  if (state.settings.weekPlan?.on && state.settings.rotation?.on) state.settings.rotation = { ...state.settings.rotation, on: false };
  saveSettings();
  applyWeekPlan(options);
}

let day = ymd();
export function initWeekPlan() {
  applyWeekPlan();
  listen('gym:plan-updated', () => { if (weekPlanOn()) queueMicrotask(applyWeekPlan); });
  listen('gym:settings-changed', () => queueMicrotask(applyWeekPlan));
  listen('gym:preferences-updated', () => queueMicrotask(applyWeekPlan));
  const dayCheck = () => { if (ymd() !== day) { day = ymd(); applyWeekPlan(); } };
  setInterval(dayCheck, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dayCheck(); });
}

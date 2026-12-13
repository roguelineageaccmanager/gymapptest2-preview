// Keeps the weekly schedule in step with a rotation plan (see domain/rotation.js):
// on start, after a workout is logged or synced, when the day changes and when the
// rotation is edited. It only saves when the next 7 days actually change.
import { state, savePlan, saveSettings } from '../state.js';
import { listen } from '../core/store.js';
import { ymd } from '../core/dates.js';
import { rotationSchedule, cleanRotation } from '../domain/rotation.js';

export const rotationOn = () => !state.settings.weekPlan?.on && state.settings.rotation?.on === true && (state.settings.rotation.cycle || []).length > 0;

/** Writes the rotation's next 7 days into the weekly schedule. True when something changed. */
export function applyRotation() {
  if (!rotationOn()) return false;
  const next = rotationSchedule(state.settings.rotation, state.logs, state.workouts);
  if (!next) return false;
  if (Object.keys(next).every(day => (state.schedule[day] || null) === next[day])) return false;
  state.schedule = next;
  savePlan();
  return true;
}

/** Saves a new rotation ({ on, cycle }) and applies it right away. */
export function saveRotation(rotation) {
  const previous = state.settings.rotation;
  const clean = cleanRotation({ ...rotation, start: rotation.on && !previous?.on ? ymd() : rotation.start ?? previous?.start });
  state.settings.rotation = clean;
  if (clean?.on && state.settings.weekPlan?.on) state.settings.weekPlan = { ...state.settings.weekPlan, on: false, freestyle: false };
  saveSettings();
  applyRotation();
}

let day = ymd();
export function initRotation() {
  applyRotation();
  listen('gym:logs-updated', applyRotation);
  // A rename or delete in Plan, or a plan synced from another phone.
  listen('gym:plan-updated', () => { if (rotationOn()) queueMicrotask(applyRotation); });
  listen('gym:settings-changed', () => queueMicrotask(applyRotation));
  listen('gym:preferences-updated', () => queueMicrotask(applyRotation));
  const dayCheck = () => { if (ymd() !== day) { day = ymd(); applyRotation(); } };
  setInterval(dayCheck, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dayCheck(); });
}

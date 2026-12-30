import { plannedOn } from './workout-launch.js';
import { ymd, isYmd, parseYmd } from '../core/dates.js';

// Use the last completed local month, including December at the year boundary.
export function recapDue({logs,settings}, shown, now = new Date()) {
  const month = ymd(new Date(now.getFullYear(),now.getMonth(),0)).slice(0,7);
  if (shown >= month || isQuiet(settings,now)) return null;
  const yearEnd = month.endsWith('-12');
  return Object.keys(logs).some(date=> (yearEnd ? date <= month+'-31' : date.startsWith(month+'-'))
    && isYmd(date) && ymd(parseYmd(date)) === date && logs[date]?.length) ? month : null;
}

export const validTime = time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
export function isQuiet(settings, date = new Date()) {
  const {quietStart:start, quietEnd:end} = settings;
  if (!validTime(start) || !validTime(end) || start === end) return false;
  const time = String(date.getHours()).padStart(2,'0') + ':' + String(date.getMinutes()).padStart(2,'0');
  return start < end ? time >= start && time < end : time >= start || time < end;
}

export function trainingDue(state, now = new Date()) {
  const {trainingReminder:time} = state.settings;
  if (!validTime(time) || isQuiet(state.settings,now)) return false;
  const [hour,minute] = time.split(':').map(Number);
  const elapsed = (now.getHours()-hour)*60 + now.getMinutes()-minute;
  const date = ymd(now);
  if (elapsed < 0 || elapsed >= 60 || state.logs[date]?.length || state.bypass[date]) return false;
  const name = plannedOn(state,date,date);
  return !!name && !!state.workouts[name]?.length;
}

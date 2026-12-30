import { addDays, isYmd, parseYmd, startOfWeek, ymd } from '../core/dates.js';

export const validDay = date => isYmd(date) && ymd(parseYmd(date)) === date;
const checkedDays = item => Array.isArray(item?.days) ? item.days : [];

// Older checklist items have completion dates but no creation date. Backfilled
// checks can also predate the first time someone set up a goal.
export function goalStart(item, today = ymd()) {
  let first = validDay(item?.startedOn) ? item.startedOn : null;
  for (const day of checkedDays(item)) {
    if ((!first || day < first) && validDay(day)) first = day;
  }
  return first || today;
}

export function goalPeriod(date, period = 'week') {
  const day = parseYmd(date);
  const year = day.getFullYear(), month = day.getMonth();
  if (period === 'year') return { start: ymd(new Date(year, 0, 1)), end: ymd(new Date(year, 11, 31)) };
  if (period === 'month') return { start: ymd(new Date(year, month, 1)), end: ymd(new Date(year, month + 1, 0)) };
  const monday = startOfWeek(day);
  return { start: ymd(monday), end: ymd(addDays(monday, 6)) };
}

export function goalStats(item, range, today = ymd()) {
  const first = goalStart(item, today);
  const start = range.start > first ? range.start : first;
  const end = range.end < today ? range.end : today;
  const days = new Set(checkedDays(item).filter(day => day >= start && day <= end && validDay(day)));
  const pending = start <= today && today <= end && !days.has(today);
  // Parse the local date labels as UTC midnights so daylight saving changes
  // never turn a calendar day into a fraction of a day.
  const elapsed = Math.max(0, (Date.parse(end) - Date.parse(start)) / 86400000 + 1);
  const counted = pending ? elapsed - 1 : elapsed;
  const completed = days.size;
  return {
    completed, missed: counted - completed, pending,
    percent: counted ? Math.round(completed / counted * 100) : null,
  };
}

export const validWaterAmount = value => Number.isInteger(value) && value > 0 && value <= 10000;

/** Count through the selected day. Only today can still be in progress. */
export function goalStreak(item, date, today = ymd()) {
  if (!validDay(date) || date > today) return 0;
  const completed = new Set(checkedDays(item));
  let cursor = parseYmd(date), count = 0;
  if (date === today && !completed.has(date)) cursor = addDays(cursor, -1);
  while (completed.has(ymd(cursor))) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** Rebuild the water goal from the drink log, including corrections and undo. */
export function waterHabit(entries, currentTarget, today = ymd()) {
  const totals = new Map();
  for (const entry of entries) {
    if (!validDay(entry?.date) || !validWaterAmount(entry.ml)) continue;
    const day = totals.get(entry.date) || { ml: 0, target: currentTarget };
    day.ml += entry.ml;
    if (validWaterAmount(entry.target)) day.target = entry.target;
    totals.set(entry.date, day);
  }
  const dates = [...totals.keys()].sort();
  const days = dates.filter(date => {
    const { ml, target } = totals.get(date);
    return validWaterAmount(target) && ml >= target;
  });
  return { startedOn: dates[0] || today, days };
}

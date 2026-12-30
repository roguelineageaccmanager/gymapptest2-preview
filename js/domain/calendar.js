// Compact yearly activity uses real calendar dates, independent of DST.
import { mondayIndex, ymd, parseYmd } from '../core/dates.js';
import { workingSetProgress, workoutVolume, streakSummary } from './logs.js';

const validDay = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && ymd(parseYmd(date)) === date;

export function activityYears(logs, bypass, today = ymd()) {
  const dates = [...Object.keys(logs).filter(date => logs[date]?.length), ...Object.keys(bypass).filter(date => bypass[date])];
  const current = Number(today.slice(0, 4));
  const first = dates.filter(date => date <= today && validDay(date)).reduce((earliest, date) => Math.min(earliest, Number(date.slice(0, 4))), current);
  return Array.from({ length: current - first + 1 }, (_, i) => current - i);
}

export function yearActivity(year, logs, bypass, today = ymd()) {
  const first = mondayIndex(new Date(Date.UTC(year, 0, 1)).getUTCDay());
  const cells = Array(first).fill(null), months = [];
  let trainedDays = 0;
  for (let month = 0; month < 12; month++) {
    months.push({ month, column: Math.floor(cells.length / 7) + 1 });
    const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) {
      const date = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      const future = date > today, trained = !future && !!logs[date]?.length;
      if (trained) trainedDays++;
      cells.push({ date, trained, bypass: !future && !trained && !!bypass[date], future });
    }
  }
  const columns = Math.ceil(cells.length / 7);
  while (cells.length < columns * 7) cells.push(null);
  return { year, cells, months, columns, trainedDays };
}

// Use local dates throughout. A month/year in progress compares with the
// corresponding dates last period, clamping the 29th–31st to a real day.
export function calendarRecap({logs, bypass = {}, schedule = {}, scheduleHistory = {}}, period, today = ymd()) {
  const annual = period.length === 4;
  const start = period + (annual ? '-01-01' : '-01');
  if (!validDay(start) || start > today) return null;
  const first = parseYmd(start), y = first.getFullYear(), m = first.getMonth();
  const last = ymd(new Date(y, m + (annual ? 12 : 1), 0));
  const end = last < today ? last : today;
  const previous = new Date(y, m - (annual ? 12 : 1), 1);
  const previousStart = ymd(previous);
  const month = annual ? parseYmd(end).getMonth() : previous.getMonth();
  const limit = new Date(previous.getFullYear(), month + 1, 0).getDate();
  const previousEnd = ymd(new Date(previous.getFullYear(), month, end === last ? limit : Math.min(limit, parseYmd(end).getDate())));
  const weekdays = Array(7).fill(0);
  const days = [], lifts = new Map();
  const totals = () => ({workouts:0, sets:0, seconds:0, volume:0});
  const current = totals(), prior = totals();
  for (const date of Object.keys(logs).sort()) {
    if (date < previousStart || date > end || !logs[date]?.length || !validDay(date)) continue;
    const active = date >= start;
    if (!active && date > previousEnd) continue;
    const total = active ? current : prior;
    for (const session of logs[date]) {
      total.workouts++;
      for (const exercise of session.exercises || []) {
        const sets = workingSetProgress(exercise).done;
        total.sets += sets;
        if (!active || !sets || !exercise.name) continue;
        const {name,attachment,grip} = exercise;
        const key = JSON.stringify([name,attachment,grip]);
        if (!lifts.has(key)) lifts.set(key,{name,attachment,grip,sets:0});
        lifts.get(key).sets += sets;
      }
      total.volume += workoutVolume(session);
      total.seconds += Math.max(0,Number(session.duration) || 0);
    }
    if (active) {
      days.push({date, sets:current.sets});
      weekdays[mondayIndex(parseYmd(date).getDay())]++;
    }
  }
  if (!days.length) return null;
  const streak = streakSummary(logs,bypass,schedule,parseYmd(end),scheduleHistory);
  // Only today can still be completed. An unlogged scheduled day at the
  // end of a past period has already broken its streak.
  const closingStreak = end < today && streak.pendingToday ? 0 : streak.current;
  return {period, annual, start, end, last, previousStart, previousEnd, days, weekdays, current, prior,
    topLifts:[...lifts.values()].sort((a,b)=>b.sets-a.sets).slice(0,3),
    streak:closingStreak, ongoing:end === today};
}

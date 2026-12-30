// Compact yearly activity uses real calendar dates, independent of DST.
import { mondayIndex, ymd, parseYmd, isYmd } from '../core/dates.js';
import { workingSetProgress, workoutVolume, streakSummary } from './logs.js';
import { rankFromScore } from './ranks.js';
import { rankUps } from './stats-insights.js';

const validDay = date => isYmd(date) && ymd(parseYmd(date)) === date;

const shortRanks = { platinum: 'Plat', emerald: 'Emrld', diamond: 'Dia', grandmaster: 'GM', challenger: 'Chall' };
export function calendarRankLabel(rank) {
  return (shortRanks[rank.id] || rank.tierName) + (rank.division ? ' ' + rank.division : '');
}

// Include the last score before the month to count a promotion on day one.
// The first-ever rank is a placement, not a promotion.
export function periodRanks(history, {start,end,days}) {
  const prior = history.findLast(point => point.date < start);
  const trained = new Set(days.map(day => day.date));
  const points = history.filter(point => point.date >= start && point.date <= end && trained.has(point.date));
  const last = points.at(-1) || prior;
  return {
    ranks:new Map(points.map(point => [point.date,rankFromScore(point.w)])),
    promotions:rankUps(prior ? [prior,...points] : points).filter(up => !up.first),
    rank:last ? rankFromScore(last.w) : null,
  };
}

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
  const journey = /^\d{4}-journey$/.test(period);
  const annual = period.length === 4;
  const dates = Object.keys(logs).sort();
  const start = journey ? dates.find(date=>logs[date]?.length && validDay(date))
    : period + (annual ? '-01-01' : '-01');
  if (!validDay(start) || start > today) return null;
  const first = parseYmd(start), y = first.getFullYear(), m = first.getMonth();
  const last = journey ? period.slice(0,4)+'-12-31' : ymd(new Date(y, m + (annual ? 12 : 1), 0));
  if (journey && (last >= today || start > last)) return null;
  const end = last < today ? last : today;
  const yearReview = annual && last < today;
  const previous = new Date(y, m - (annual ? 12 : 1), 1);
  const previousStart = ymd(previous);
  const month = annual ? parseYmd(end).getMonth() : previous.getMonth();
  const limit = new Date(previous.getFullYear(), month + 1, 0).getDate();
  const previousEnd = ymd(new Date(previous.getFullYear(), month, end === last ? limit : Math.min(limit, parseYmd(end).getDate())));
  const weekdays = Array(7).fill(0);
  const days = [], lifts = new Map();
  const totals = () => ({workouts:0, sets:0, seconds:0, volume:0});
  const current = totals(), prior = totals();
  const timeline = new Map(), milestones = [];
  for (const date of dates) {
    if (date < previousStart || date > end || !logs[date]?.length || !validDay(date)) continue;
    const active = date >= start;
    if (!active && date > previousEnd) continue;
    const total = active ? current : prior;
    for (const session of logs[date]) {
      total.workouts++;
      if ((journey || yearReview) && active && ([1,10,25,50,100,250,500].includes(total.workouts) || total.workouts % 1000 === 0)) {
        milestones.push({date,workouts:total.workouts});
      }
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
      if (journey) {
        const key = date.slice(0,start.slice(0,4) === last.slice(0,4) ? 7 : 4);
        timeline.set(key,(timeline.get(key) || 0) + logs[date].length);
      }
    }
  }
  if (!days.length) return null;
  // The annual best begins in January. Keep schedule changes, rest days and
  // bypass credit, without importing days from a run that began last year.
  const inYear = values => Object.fromEntries(Object.entries(values).filter(([date])=>date >= start && date <= end));
  const streak = streakSummary(yearReview ? inYear(logs) : logs,yearReview ? inYear(bypass) : bypass,schedule,parseYmd(end),scheduleHistory);
  // Only today can still be completed. An unlogged scheduled day at the
  // end of a past period has already broken its streak.
  const closingStreak = end < today && streak.pendingToday ? 0 : streak.current;
  return {period, annual, start, end, last, previousStart, previousEnd, days, weekdays, current, prior,
    ...(journey ? {journey:true,milestones,timeline:[...timeline].map(([key,workouts])=>({key,workouts}))} : {}),
    ...(yearReview ? {yearReview:true,milestones} : {}),
    topLifts:[...lifts.values()].sort((a,b)=>b.sets-a.sets).slice(0,3),
    streak:journey || yearReview ? streak.best : closingStreak, ongoing:end === today};
}

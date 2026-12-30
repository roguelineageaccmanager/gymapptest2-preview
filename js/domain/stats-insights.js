// Analytics summaries for the Stats tab: weekly volume, records, e1RM history,
// month comparison, body-weight trend and rank-ups. Pure functions, no DOM.
// Only completed working sets count. Timed sets have separate duration series.
import { addDays, isYmd, parseYmd, startOfWeek, ymd } from '../core/dates.js';
import { isSecondsTarget } from './measurement.js';
import { exerciseId, exerciseName } from './exercises.js';
import { eachSession, sessionLoad, usesSideRows, workingSetProgress } from './logs.js';
import { rankAttachment, rankFromScore, rankSetupKey } from './ranks.js';
import { bodyLoadMode, cleanBodyWeight, effectiveLoadKg, hasComparableWeight, needsLoggingSides } from './exercise-logging.js';
import { exerciseLoad } from './exercise-loads.js';
import { baseLift, setupRuns } from './set-setup.js';
import { attachmentFor } from './attachments.js';
import { SIDE_VARIANTS } from './side-variants.js';
import { BODY_REGION_GROUPS } from './body-regions.js';
import { catalogueRegionLabels } from './catalog.js';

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

const regionIds = new Map(BODY_REGION_GROUPS.map(([id, label]) => [label, id]));
const mostSets = (a, b) => b.sets - a.sets || b.previous - a.previous || a.name.localeCompare(b.name);

// Stats can hide a one-arm variant even when an older log stored only the
// base name and a side flag. Filter whole runs, never individual side rows.
function visibleRounds(exercise, hidden, hiddenSides) {
  const sideName = hiddenSides.get(exerciseId(exercise.name));
  const hiddenCurl = hidden.has('cable curl') && baseLift(exercise.name) === 'Cable Curl';
  if (!sideName && !hiddenCurl) return workingSetProgress(exercise).done;
  let count = 0;
  for (const run of setupRuns(exercise)) {
    const side = run.unilateral ?? (run.sides === 'both' ? true : undefined);
    if (hiddenCurl && side === false) continue;
    if (side && sideName) {
      const attachment = rankAttachment(run);
      if (!attachment || attachmentFor(sideName,attachment) === attachment) continue;
    }
    count += workingSetProgress(run).done;
  }
  return count;
}

/** Monday buckets through today. Compare the same weekdays one window earlier.
 * The total counts rounds once even when Plan credits several regions. */
export function trainingInsights({ logs, workouts = {}, settings = {} }, weeks = 8, today = ymd()) {
  const end = parseYmd(today);
  const first = addDays(startOfWeek(end), -7 * (weeks - 1));
  const previous = date => ymd(addDays(date, -7 * weeks));
  const buckets = Array.from({length:weeks}, (_, i) => ({
    start:ymd(addDays(first, i * 7)), end:i === weeks - 1 ? today : ymd(addDays(first, i * 7 + 6)),
  }));
  const hidden = new Set((settings.hiddenStatsExercises || []).map(exerciseId));
  const hiddenSides = new Map();
  if (hidden.size) for (const [both,one] of SIDE_VARIANTS) {
    if (hidden.has(exerciseId(one)) && !needsLoggingSides(both)) hiddenSides.set(exerciseId(both),one);
  }
  const groups = new Map();
  const total = {sets:0, previous:0};
  function collect(day, index, field) {
    for (const log of logs[day] || []) {
      for (const exercise of log.exercises || []) {
        const id = exerciseId(exercise.name);
        if (!id || hidden.has(id)) continue;
        const done = visibleRounds(exercise,hidden,hiddenSides);
        if (!done) continue;
        total[field] += done;
        // As in Plan, only consult a matching routine for a missing category.
        // Never project today's schedule, targets or set counts onto history.
        const routine = workouts[log.day];
        const cat = exercise.cat || (Array.isArray(routine) && routine.find(e => exerciseId(e.name) === id)?.cat);
        const labels = new Set(catalogueRegionLabels({name:exercise.name, cat}).filter(label => regionIds.has(label)));
        if (!labels.size) labels.add('Other');
        for (const name of labels) {
          if (!groups.has(name)) groups.set(name, {
            id:regionIds.get(name) || 'other', name, sets:0, previous:0,
            weekly:Array(weeks).fill(0), exercises:new Map(),
          });
          const group = groups.get(name);
          group[field] += done;
          if (field === 'sets') group.weekly[index] += done;
          if (!group.exercises.has(id)) group.exercises.set(id, {name:exerciseName(exercise.name), sets:0, previous:0});
          group.exercises.get(id)[field] += done;
        }
      }
    }
  }
  // Bounded lookups skip future sessions and invalid dates, even in long histories.
  for (let day = first, i = 0; day <= end; day = addDays(day, 1), i++) {
    const index = Math.floor(i / 7);
    collect(ymd(day), index, 'sets');
    collect(previous(day), index, 'previous');
  }
  return {
    ...total, buckets, previousStart:previous(first), previousEnd:previous(end),
    muscles:[...groups.values()].sort(mostSets).map(group => ({
      ...group, exercises:[...group.exercises.values()].sort(mostSets),
    })),
  };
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

// Display-only series. Do not feed a chart sample or a unit conversion back into ranks.
export function inPeriod(points, days, end = ymd()) {
  const start = days ? ymd(addDays(parseYmd(end), 1 - days)) : '';
  return points.filter(point => point.date >= start && point.date <= end);
}

// Preserve peaks, troughs and actual observation dates on a phone-sized plot.
// The full list is retained for summaries, entries and exercise logs.
export function chartSample(points, buckets = 32) {
  if (points.length <= 2 * buckets + 2) return points;
  const sampled = [points[0]];
  const step = (points.length - 2) / buckets;
  for (let b = 0; b < buckets; b++) {
    const start = 1 + Math.floor(b * step), end = 1 + Math.floor((b + 1) * step);
    let low = start, high = start;
    for (let i = start + 1; i < end; i++) {
      if (points[i].w < points[low].w) low = i;
      if (points[i].w > points[high].w) high = i;
    }
    sampled.push(points[Math.min(low, high)]);
    if (low !== high) sampled.push(points[Math.max(low, high)]);
  }
  return [...sampled, points.at(-1)];
}

function roundValue(run, rule, rows) {
  if (!workingSetProgress({ ...run, sets:rows }).done) return null;
  const reps = Math.min(...rows.map(row => Number(row.r)));
  const weights = rows.map(row => Number(row.w || 0));
  if (weights.some(w => !Number.isFinite(w) || w < 0 || w !== weights[0])) return null;
  const kg = weights[0];
  const body = bodyLoadMode(run.name);
  if (body === 'band' || rule.kind === 'band' || rule.kind === 'distance') return null;
  if (rule.measurement === 'seconds') return { metric:'seconds', w:reps, atKg:kg };
  if (body === 'assisted' || rule.kind === 'assistance') {
    // Only the recorded body weight on that exercise can establish effective load.
    if (body !== 'assisted' || cleanBodyWeight(run.bodyWeightKg) == null ||
        rows.some(row => row.w === '' || row.w == null)) return null;
    return { metric:'effective', w:effectiveLoadKg(run, kg), reps };
  }
  if (!kg && (body || rule.kind === 'bodyweight' || rule.kind === 'none')) return { metric:'reps', w:reps };
  return kg && rule.canEnterWeight ? { metric:'weight', w:kg, reps } : null;
}

// Keep the Stats visibility filter. A personal trend can be narrower than a
// rank group, e.g. straps, duration at a fixed load or historical total loads.
export function exerciseSeries(logs, visibleLifts, today = ymd()) {
  const visible = new Set(visibleLifts.map(rankSetupKey));
  const groups = new Map(), rules = new Map();
  for (const date of Object.keys(logs).sort()) {
    if (date > today || !isYmd(date) || ymd(parseYmd(date)) !== date) continue;
    for (const log of logs[date]) for (const exercise of log.exercises || []) {
      for (const run of setupRuns(exercise)) {
        const size = usesSideRows(run) ? 2 : 1;
        const signature = JSON.stringify([run.name,run.attachment,run.grip,run.target,size]);
        if (!rules.has(signature)) {
          const rule = exerciseLoad({ ...run, unilateral:size === 2 }, { historical:true });
          const liftKey = rankSetupKey({ ...run, unilateral:size === 2 });
          rules.set(signature, rule.complete && visible.has(liftKey) ? {rule,liftKey} : null);
        }
        const match = rules.get(signature);
        if (!match) continue;
        const {rule,liftKey} = match;
        const sets = run.sets || [];
        for (let i = 0; i + size <= sets.length; i += size) {
          const rows = sets.slice(i, i + size);
          const straps = rows[0].setup?.straps ?? run.straps;
          if (rows.some(row => (row.setup?.straps ?? run.straps) !== straps)) continue;
          const point = roundValue(run,rule,rows);
          if (!point) continue;
          const {metric,atKg} = point;
          const key = JSON.stringify([rule.key,rule.convention,metric,atKg,!!straps]);
          if (!groups.has(key)) groups.set(key, {key,liftKey,rule,metric,atKg,straps,points:[]});
          const {points} = groups.get(key);
          const last = points.at(-1);
          if (last?.date !== date) points.push({date,...point});
          else if (point.w > last.w || (point.w === last.w && point.reps > last.reps)) {
            points[points.length - 1] = {date,...point};
          }
        }
      }
    }
  }
  return [...groups.values()].sort((a,b) => b.points.at(-1).date.localeCompare(a.points.at(-1).date)
    || b.points.length - a.points.length);
}

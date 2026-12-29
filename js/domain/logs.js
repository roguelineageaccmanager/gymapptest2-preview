import { cleanBodyWeight, hasComparableWeight, workingRowVolume } from './exercise-logging.js';
import { setupRuns } from './set-setup.js';
import { attachmentFor, gripFor } from './attachments.js';
import { looksUnilateral } from './catalog.js';
import { rankModelEntry } from './rank-models.js';
import { isSecondsTarget } from './measurement.js';
import { sameExercise, exerciseName, exerciseId, storedExerciseName } from './exercises.js';
// Workout history: { "YYYY-MM-DD": [ { day, exercises: [{ name, target, sets: [{ w, r, done }] }], time, duration } ] }
// Pure functions, no DOM or storage.
import { mondayIndex, addDays, ymd, parseYmd } from '../core/dates.js';
import { cut } from '../core/text.js';
import { sanitizeNutrition } from './nutrition.js';
import { scheduleOn } from './plan.js';

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Id for a session the original app keys by its full JSON (no id, no time).
 * A short hash of that key (which embeds the whole session as JSON). The
 * original app's tombstone for the session hashes to the same id (see mergeLogs).
 */
function legacyId(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'l' + (h >>> 0).toString(36) + key.length.toString(36);
}

/**
 * Identity of a logged session, shared with the original app so deletions
 * sync between both versions: the session id, or date|workout|time for
 * sessions saved before ids existed.
 */
export function sessionKey(date, s) {
  if (s.id) return s.id;
  return s.time ? date + '|' + s.day + '|' + s.time : date + '|' + s.day + '|' + JSON.stringify(s);
}

/** New session id. */
export function newSessionId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

const validDate = (y, m, d) => {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? ymd(dt) : null;
};

/**
 * Turns the date formats older versions and imports produced ("2026-10-23",
 * "23.10.2026", "10/23/2026", epoch timestamps, ISO times) into YYYY-MM-DD.
 * Falls back to the session's own date or time. Returns null if nothing fits.
 */
export function canonicalLogDate(raw, session) {
  const candidates = [raw, session && (session.date || session.dateStr || session.date_key), session && (session.time || session.timestamp || session.createdAt || session.created_at)];
  for (const value of candidates) {
    if (value == null || value === '') continue;
    const str = String(value).trim();
    let m = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) { const r = validDate(+m[1], +m[2], +m[3]); if (r) return r; }
    m = str.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
    if (m) {
      const a = +m[1], b = +m[2];
      // Day first unless that is impossible (matches the original app).
      const [d, mo] = b > 12 ? [b, a] : [a, b];
      const r = validDate(+m[3], mo, d);
      if (r) return r;
    }
    if (/^\d{10,13}$/.test(str)) {
      const dt = new Date(str.length === 10 ? +str * 1000 : +str);
      if (!Number.isNaN(dt.getTime())) return ymd(dt);
    }
  }
  return null;
}

function cleanSet(s, name) {
  if (!s || typeof s !== 'object') return null;
  const row = {w:cut(s.w,12), r:cut(s.r,12), done:!!s.done};
  if (typeof s.note === 'string') row.note = cut(s.note,240);
  if (s.setup && typeof s.setup.attachment === 'string' && typeof s.setup.unilateral === 'boolean') {
    row.setup = {attachment:cut(s.setup.attachment,32), unilateral:s.setup.unilateral};
    if (typeof s.setup.straps === 'boolean') row.setup.straps = s.setup.straps;
    if (['L','R'].includes(s.setup.side)) row.setup.side = s.setup.side;
    if (s.setup.grip === 'default' || gripFor(name, s.setup.grip)) row.setup.grip = s.setup.grip;
  }
  return row;
}

/** The stored execution takes precedence over the current catalogue default. */
export function usesSideRows(exercise) {
  if (typeof exercise.unilateral === 'boolean') return exercise.unilateral;
  if (exercise.sides === 'both') return true;
  return rankModelEntry(exercise.name)?.unilateral ?? looksUnilateral(exercise.name);
}

/** A completed left/right round counts once. Keep individual sides visible until their partner is logged. */
export function workingSetProgress(exercise) {
  if(exercise.sets?.some(row=>row?.setup)){
    const sum={done:0,total:0,partial:0};
    for(const run of setupRuns(exercise)){
      const part=countProgress(run);
      for(const field of Object.keys(sum))sum[field]+=part[field];
    }
    return sum;
  }
  return countProgress(exercise);
}
// A legacy or imported checkbox without positive reps/seconds is incomplete.
const completed = row => row?.done && Number.isSafeInteger(Number(row.r)) && Number(row.r) > 0;
function countProgress(exercise){
  const sets = exercise.sets || [];
  if (!usesSideRows(exercise)) return { done: sets.filter(completed).length, total: sets.length, partial: 0 };
  let done = 0, partial = 0;
  for (let i = 0; i < sets.length; i += 2) {
    const left = completed(sets[i]), right = completed(sets[i+1]);
    if (left && right) done++;
    else if (left || right) partial++;
  }
  return {done, total: Math.ceil(sets.length / 2), partial};
}

function cleanExercise(e) {
  e = { ...e, name: storedExerciseName(e.name) };
  const sideRows = usesSideRows(e);
  // Empty side slots have meaning. Compacting them pairs different rounds together.
  const cleanRows = rows => Array.from(rows, row => cleanSet(row, e.name) || (sideRows ? {w:'',r:'',done:false} : null)).filter(Boolean);
  const out = { name: cut(e.name, 80), target: cut(e.target, 20), sets: cleanRows(Array.isArray(e.sets) ? e.sets : []) };
  const bodyWeightKg = cleanBodyWeight(e.bodyWeightKg);
  if (bodyWeightKg != null) out.bodyWeightKg = bodyWeightKg;
  if (typeof e.note === 'string') out.note = cut(e.note,200);
  // Catalogue defaults suggest equipment for new lifts only. A missing
  // attachment in an old session must not become a specific saved handle.
  const attachment = attachmentFor(e.name, e.attachment ?? '');
  if (attachment !== undefined) out.attachment = attachment;
  const grip = gripFor(e.name, e.grip);
  if (grip !== undefined) out.grip = grip;
  if (typeof e.straps === 'boolean') out.straps = e.straps;
  if (typeof e.unilateral === 'boolean' || e.sides === 'both') out.unilateral = sideRows;
  if (Array.isArray(e.warmups)) out.warmups = cleanRows(e.warmups.slice(0,12));
  return out;
}

function cleanSession(s) {
  if (!s || typeof s !== 'object' || typeof s.day !== 'string' || !s.day) return null;
  const exercises = (Array.isArray(s.exercises) ? s.exercises : [])
    .filter((e) => e && typeof e.name === 'string')
    .map(cleanExercise);
  // The day (routine name) may be as long as routine names are (200).
  const out = { day: cut(s.day, 200), exercises, time: typeof s.time === 'string' && ISO_TIME.test(s.time) ? s.time : '' };
  if (s.performedAt === '' || (typeof s.performedAt === 'string' && ISO_TIME.test(s.performedAt))) out.performedAt = s.performedAt;
  // An id that is an original-app key (date|day|JSON, stored by an earlier version) becomes its hash.
  if (typeof s.id === 'string' && s.id) out.id = s.id.includes('|') ? legacyId(s.id) : s.id.slice(0, 64);
  if (Number.isFinite(+s.duration) && +s.duration >= 0) out.duration = Math.round(+s.duration);
  const nutrition = sanitizeNutrition(s.nutrition);
  if (nutrition) out.nutrition = nutrition;
  return out;
}

const byTime = (a, b) => (Date.parse(a.time) || 0) - (Date.parse(b.time) || 0);

/**
 * Validates and normalises history: well-formed sessions only, keyed by a real
 * calendar date, oldest first. Accepts the object form and the array form
 * some older backups used.
 */
export function sanitizeLogs(source) {
  const out = {};
  if (!source || typeof source !== 'object') return out;
  const entries = Array.isArray(source)
    ? source.map((s, i) => [s && (s.date || s.dateStr || s.time) || 'undated-' + i, [s]])
    : Object.keys(source).map((date) => [date, Array.isArray(source[date]) ? source[date] : []]);
  entries.forEach(([raw, sessions]) => sessions.forEach((s) => {
    const clean = cleanSession(s);
    const date = clean && canonicalLogDate(raw, s);
    if (!date) return;
    // Without id or time the original app keys a session by its full JSON; the
    // id is derived from that key, so deletions match between both versions.
    if (!clean.id && !clean.time) clean.id = legacyId(date + '|' + s.day + '|' + JSON.stringify(s));
    (out[date] || (out[date] = [])).push(clean);
  }));
  Object.values(out).forEach((list) => list.sort(byTime));
  return out;
}

// Older clients can send working sets and warm-ups without their setup or
// notes. Only inherit missing fields when the same set is still in place.
function mergeSetDetails(row, old) {
  if (row.w !== old.w || row.r !== old.r || row.done !== old.done) return row;
  const merged = {...row};
  if (row.note === undefined && old.note !== undefined) merged.note = old.note;
  if (!row.setup && old.setup) merged.setup = old.setup;
  if (row.setup && old.setup &&
      row.setup.attachment === old.setup.attachment && row.setup.unilateral === old.setup.unilateral &&
      row.setup.side === old.setup.side && (row.setup.grip === undefined || row.setup.grip === old.setup.grip))
    merged.setup = {...old.setup,...row.setup};
  return merged;
}

/**
 * Merges two histories. The same session (same key) keeps its most recently
 * saved copy. Sessions listed in `deleted`, or saved on a date before that date
 * was cleared (`deletedDates`, ms or ISO), are dropped. Tombstones come from
 * both this phone and the cloud, so a deletion on any device sticks.
 */
export function mergeLogs(remote, local, { deleted = [], deletedDates = {} } = {}) {
  // The original app's tombstones for JSON-keyed sessions match by their hash.
  const gone = new Set(deleted.flatMap((k) => (typeof k === 'string' && k.includes('|{') ? [k, legacyId(k)] : [k])));
  // A time in the future (a bad clock or a crafted file) counts as the oldest,
  // so it can neither win over real edits nor escape a cleared day.
  const latest = Date.now() + 24 * 3600 * 1000;
  const at = (s) => { const t = Date.parse(s.time) || 0; return t > latest ? 0 : t; };
  const merged = {};
  [sanitizeLogs(remote), sanitizeLogs(local)].forEach((logs) => Object.keys(logs).forEach((date) => logs[date].forEach((s) => {
    const key = sessionKey(date, s);
    if (gone.has(key)) return;
    const clearedAt = Number(deletedDates[date]) || Date.parse(deletedDates[date]) || 0;
    if (clearedAt && at(s) <= clearedAt) return;
    const list = merged[date] || (merged[date] = []);
    const i = list.findIndex((x) => sessionKey(date, x) === key);
    if (i < 0) list.push(s);
    else {
      // Older clients omit setup fields; preserve the last explicit values in either merge order.
      const [current,previous] = at(s) >= at(list[i]) ? [s,list[i]] : [list[i],s];
      list[i] = {
        ...current,
        ...(current.performedAt === undefined && previous.performedAt !== undefined ? {performedAt: previous.performedAt} : {}),
        exercises:current.exercises.map(e=>{
          const known=previous.exercises.find(x=>x.name===e.name);
          const out={...e};
          for(const field of ['warmups','attachment','unilateral','note','bodyWeightKg'])if(!Object.hasOwn(e,field)&&known&&Object.hasOwn(known,field))out[field]=known[field];
          // A client that changed the hardware or side mode may deliberately
          // omit the previous grip, e.g. a fixed handle replacing a bar.
          if (known && out.attachment === known.attachment && usesSideRows(out) === usesSideRows(known)) {
            if (out.grip === undefined && known.grip !== undefined) out.grip = known.grip;
            if (out.grip === known.grip && out.straps === undefined && known.straps !== undefined)
              out.straps = known.straps;
          }
          for (const field of ['sets','warmups']) {
            const rows = e[field], before = known?.[field];
            if (rows && before?.length === rows.length)
              out[field] = rows.map((row, i) => mergeSetDetails(row, before[i]));
          }
          return out;
        }),
      };
    }
  })));
  Object.values(merged).forEach((list) => list.sort(byTime));
  return merged;
}

export function workoutVolume(session) {
  return (session.exercises || []).reduce((total, exercise) => {
    const lift = { ...exercise, unilateral: usesSideRows(exercise) };
    return total + (exercise.sets || []).reduce((volume, row) => volume + workingRowVolume(lift, row), 0);
  }, 0);
}

/** Per-day totals, written to the cloud for the original app's calendar. */
export function dailySummaries(logs) {
  const days = {};
  Object.keys(logs).forEach((date) => {
    const sessions = logs[date] || [];
    if (!sessions.length) return;
    const d = days[date] = { workouts: sessions.length, total_seconds: 0, volume_kg_reps: 0 };
    sessions.forEach((s) => {
      d.total_seconds += Math.max(0, Number(s.duration) || 0);
      d.volume_kg_reps += workoutVolume(s);
    });
    d.volume_kg_reps = Math.round(d.volume_kg_reps);
  });
  return days;
}

export function eachSession(logs, fn) {
  Object.keys(logs).sort().forEach((date) => (logs[date] || []).forEach((s) => fn(s, date)));
}

export function totals(logs, monthPrefix) {
  let workouts = 0, month = 0, seconds = 0;
  eachSession(logs, (s, date) => {
    workouts++;
    if (date.startsWith(monthPrefix)) month++;
    seconds += s.duration || 0;
  });
  return { workouts, month, seconds };
}

const num = (v) => parseFloat(v) || 0;

/** Heaviest logged weight per session, oldest first. */
export function liftPoints(logs, name) {
  if (!hasComparableWeight(name)) return [];
  const out = [];
  eachSession(logs, (s, date) => (s.exercises || []).forEach((e) => {
    if (!sameExercise(e.name, name) || isSecondsTarget(e.target)) return;
    const completed = (e.sets || []).filter(x => x?.done && num(x.r) > 0);
    const best = completed.reduce((m, x) => Math.max(m, num(x.w)), 0);
    const reps = completed.filter((x) => num(x.w) === best).reduce((m, x) => Math.max(m, num(x.r)), 0);
    if (best > 0) out.push({ date, w: best, r: reps });
  }));
  return out;
}

export function bestWeight(logs, name) {
  return liftPoints(logs, name).reduce((m, p) => Math.max(m, p.w), 0);
}

/** Completed working weights for the same execution and attachment. */
export function bestCompletedWeight(logs, exercise) {
  if (!hasComparableWeight(exercise.name)) return 0;
  const attachment = attachmentFor(exercise.name, exercise.attachment ?? '') || 'none';
  const unilateral = usesSideRows(exercise);
  let best = 0;
  eachSession(logs, session => {
    for (const entry of (session.exercises || []).flatMap(setupRuns)) {
      if (!sameExercise(entry.name, exercise.name) || isSecondsTarget(entry.target)
          || (gripFor(entry.name, entry.grip) || 'default') !== (gripFor(exercise.name, exercise.grip) || 'default')
          || usesSideRows(entry) !== unilateral
          || (attachmentFor(entry.name, entry.attachment ?? '') || 'none') !== attachment) continue;
      for (const set of entry.sets || []) {
        if (set?.done && num(set.r) > 0) best = Math.max(best, num(set.w));
      }
    }
  });
  return best;
}

export function exerciseNames(logs) {
  const names = new Map();
  eachSession(logs, (s) => (s.exercises || []).forEach((e) => { if (hasComparableWeight(e.name) && !isSecondsTarget(e.target) && (e.sets || []).some((x) => x?.done && num(x.r) > 0 && num(x.w) > 0)) names.set(exerciseId(e.name), exerciseName(e.name)); }));
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** Completed working rounds, including holds, unranked movements and bodyweight. */
export function sessionLoad(session) {
  const sets = (session.exercises || []).reduce((total, exercise) => total + workingSetProgress(exercise).done, 0);
  return { sets, volume: workoutVolume(session) };
}

/** Rebuild from merged history so corrections and deletions can reduce the total. */
export function leaderboardStats(logs, today = ymd()) {
  let workouts = 0, volume = 0, seconds = 0, sets = 0;
  eachSession(logs, (s, date) => {
    if (date > today) return;
    workouts++;
    seconds += Math.max(0, Number(s.duration) || 0);
    const load = sessionLoad(s);
    sets += load.sets;
    volume += load.volume;
  });
  return { workouts_count: workouts, sets_count: sets, volume_kg_reps: Math.round(volume), total_seconds: seconds };
}

/** Calendar days, without DST changing the length of a day. */
const dateDistance = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);

/**
 * A logged/bypassed day starts a run; planned rest days extend it. A missed
 * scheduled day breaks it after midnight. Without a weekly plan, only actual
 * logged/bypassed days count, so an empty plan cannot generate free streaks.
 * Each day uses the schedule that was in effect on that date.
 */
export function streakSummary(logs, bypass, schedule, today = new Date(), history = {}) {
  const todayKey = ymd(today), todaySchedule = scheduleOn(schedule, history, todayKey);
  const hasPlan = Object.values(todaySchedule || {}).some(Boolean);
  const changes = Object.keys(history).filter(date => date <= todayKey).sort();
  const active = [...new Set([...Object.keys(logs).filter(d => logs[d]?.length), ...Object.keys(bypass).filter(d => bypass[d])])]
    .filter(d => d <= todayKey && /^\d{4}-\d{2}-\d{2}$/.test(d) && canonicalLogDate(d) === d).sort();
  const pendingToday = !active.includes(todayKey) && (!hasPlan || !!todaySchedule[mondayIndex(today.getDay())]);
  let current = 0, best = 0, start = null, trained = 0, rested = 0, bypassed = 0;
  const reset = () => { current = trained = rested = bypassed = 0; start = null; };
  const restSpan = (after, days, weekly) => {
    if (!current || days <= 0) return;
    const scheduled = Object.values(weekly || {}).some(Boolean);
    let credit = scheduled ? days : 0;
    // A weekly pattern repeats: finding the first missed training day never
    // needs a scan longer than seven days, even for a very old imported log.
    if (scheduled) for (let i = 1; i <= Math.min(days, 7); i++) {
      if (weekly[mondayIndex(addDays(after, i).getDay())]) { credit = i - 1; break; }
    }
    current += credit; rested += credit; best = Math.max(best, current);
    if (credit < days) reset();
  };
  const restGap = (after, days) => {
    if (!current || days <= 0) return;
    const end = ymd(addDays(after, days));
    let start = ymd(addDays(after, 1));
    for (const change of changes) {
      if (change <= start) continue;
      if (change > end) break;
      const boundary = parseYmd(change);
      restSpan(after, dateDistance(after, boundary) - 1, scheduleOn(schedule, history, start));
      if (!current) return;
      after = addDays(boundary, -1);
      start = change;
    }
    restSpan(after, dateDistance(after, parseYmd(end)), scheduleOn(schedule, history, start));
  };
  let previous = null;
  for (const date of active) {
    const day = parseYmd(date);
    if (previous) restGap(previous, dateDistance(previous, day) - 1);
    if (!current) start = date;
    current++;
    if (logs[date]?.length) trained++; else bypassed++;
    best = Math.max(best, current);
    previous = day;
  }
  if (previous) restGap(previous, dateDistance(previous, pendingToday ? addDays(today, -1) : today));
  return { current, best, start, trained, rested, bypassed, pendingToday, hasPlan };
}

export const streak = (logs, bypass, schedule, today = new Date()) => streakSummary(logs, bypass, schedule, today).current;
export const bestStreak = (logs, bypass, schedule, today = new Date()) => streakSummary(logs, bypass, schedule, today).best;

/** Keep empty unilateral positions so R1 can never be saved as L1 or L2. */
export function loggedWorkingSets(sets, unilateral = false) {
  const filled = set => set.w !== '' || set.r !== '' || set.done || !!set.note;
  if (!unilateral && !sets.some(set => set.setup?.unilateral)) return sets.filter(filled);
  let last = sets.length - 1;
  while (last >= 0 && !filled(sets[last])) last--;
  if (sets.some(set => set.setup)) return sets.slice(0, last + 1);
  return sets.slice(0, Math.ceil((last + 1) / 2) * 2);
}

/** Last-used kg/reps per exercise, without trailing empty rows. */
export function trimSets(sets) {
  const a = (sets || []).map((x) => ({ w: String(x.w ?? ''), r: String(x.r ?? '') }));
  while (a.length && a[a.length - 1].w === '' && a[a.length - 1].r === '') a.pop();
  return a;
}

/**
 * Older versions keyed last-used values as "Workout||Exercise". Values are now
 * shared by every workout, keyed by exercise name. The newest log wins.
 */
export function upgradeLastUsed(lastUsed, logs, draft) {
  const keys = Object.keys(lastUsed || {});
  const bare = (k) => { const i = k.indexOf('||'); return i >= 0 ? k.slice(i + 2) : k; };
  const out = {};
  keys.forEach((k) => { out[bare(k)] = lastUsed[k]; });
  if (!keys.some((k) => k.includes('||'))) return { lastUsed: out, changed: false };
  eachSession(logs, (s) => (s.exercises || []).forEach((e) => { const a = trimSets(e.sets); if (a.length) out[e.name] = { sets: a, ...(isSecondsTarget(e.target) ? {target:e.target} : {}) }; }));
  if (draft && draft.ex) Object.keys(draft.ex).forEach((n) => { const a = trimSets(draft.ex[n]); if (a.length) out[n] = { sets: a }; });
  return { lastUsed: out, changed: true };
}

/**
 * Last-used values from two devices: per exercise the most recently changed
 * entry wins (updatedAt, as the original app stores it); ties keep this phone's.
 */
export function mergeProgress(remote, local) {
  const out = {};
  const clean = (v) => (v && Array.isArray(v.sets) ? { sets: trimSets(v.sets), ...(isSecondsTarget(v.target) ? {target:cut(v.target,20)} : {}), updatedAt: Number(v.updatedAt) || 0 } : null);
  Object.keys(remote || {}).forEach((k) => { const v = clean(remote[k]); if (v && !k.includes('||')) out[k] = v; });
  Object.keys(local || {}).forEach((k) => {
    const v = clean(local[k]);
    if (!v || k.includes('||')) return;
    if (!out[k] || v.updatedAt >= out[k].updatedAt) out[k] = v;
  });
  return out;
}

/**
 * Bypass days as stored by the original app: { date: { value, updatedAt } }.
 * Older data is a plain { date: true } map. The newest change per day wins.
 */
export function normalizeBypass(state, legacy = {}) {
  const out = {};
  Object.keys(legacy || {}).forEach((d) => { if (legacy[d]) out[d] = { value: true, updatedAt: 0 }; });
  Object.keys(state || {}).forEach((d) => {
    const v = state[d];
    out[d] = v === true ? { value: true, updatedAt: 0 } : { value: !!(v && v.value), updatedAt: Number(v && v.updatedAt) || 0 };
  });
  return out;
}

export function mergeBypass(remote, local) {
  const out = normalizeBypass(remote);
  const here = normalizeBypass(local);
  Object.keys(here).forEach((d) => { if (!out[d] || here[d].updatedAt >= out[d].updatedAt) out[d] = here[d]; });
  return out;
}

export function activeBypass(state) {
  const out = {};
  Object.keys(state).forEach((d) => { if (state[d].value) out[d] = true; });
  return out;
}

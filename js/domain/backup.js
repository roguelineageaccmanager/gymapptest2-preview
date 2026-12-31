// Backup and restore of everything stored on this phone.
import { isSafeImage, sanitizeWorkouts, SCHEDULE_BASELINE } from './plan.js';
import { canonicalLogDate } from './logs.js';
import { isWeightDate, sanitizeWeights } from './weights.js';
import { cleanSettings, SETTING_KEYS } from './settings.js';

// Earlier backups only had the first four keys, so routines and the weekly plan
// were lost on restore. Restore still accepts that older format.
export const BACKUP_KEYS = [
  'gymLogs', 'gymLastUsed', 'bodyWeightLogs', 'gymBypass',
  'gymCustomWorkouts', 'gymPlanSchedule', 'gymPlanScheduleHistory', 'gymDeletedWorkouts', 'gymRestoredWorkouts',
  'gymPlanUpdatedAt', 'gymSettings', 'gymSidesFrom', 'gymFavoriteGyms',
  'gymDeletedSessions', 'gymDeletedLogDates', 'gymBypassState', 'gymLegacyStats', 'gymPlanItemTimes', 'gymRestImage',
];

export function makeBackup(getItem, version) {
  const data = {};
  BACKUP_KEYS.forEach((k) => { const v = getItem(k); if (v != null) data[k] = v; });
  // The keys are also written at the top level, the format the original app restores.
  return JSON.stringify({ ...data, gymLogs: data.gymLogs ?? '{}', app: 'tracker', version, createdAt: new Date().toISOString(), data });
}

/** Returns { key: rawString } to write back, or throws with a readable message. */
export function parseBackup(text) {
  return unpack(readDocument(text));
}

function readDocument(text) {
  try { return JSON.parse(text.trim()); } catch { throw new Error('That is not a valid backup.'); }
}

function unpack(obj) {
  const current = !!(obj && obj.app === 'tracker' && obj.data && typeof obj.data === 'object');
  const data = current ? obj.data : obj;
  // Old-format backups are recognised by their gymLogs key; new ones by the header,
  // so a backup made before the first logged workout still restores.
  if (!data || typeof data !== 'object' || (!current && !('gymLogs' in data))) throw new Error('That is not a valid backup.');
  const out = {};
  BACKUP_KEYS.forEach((k) => {
    if (data[k] == null) return;
    const value = typeof data[k] === 'string' ? data[k] : JSON.stringify(data[k]);
    if (k === 'gymRestImage') { if (isSafeImage(value)) out[k] = value; return; } // only a picture, never markup
    if (k === 'gymSidesFrom') { out[k] = value; return; }
    // Names are kept as they are (a user's own backup must not rename routines);
    // what is new to the account is defused when it syncs (state.sync.untrusted).
    try { JSON.parse(value); out[k] = value; } catch { throw new Error('The backup is damaged (' + k + ').'); }
  });
  return out;
}

// Restore replaces the local copy. Don't let a bad file become an empty
// history just because the tolerant startup readers normally skip bad rows.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const label = value => typeof value === 'string' && !!value.trim();
const number = value => Number.isFinite(value) || (label(value) && Number.isFinite(Number(value)));
const entries = (obj, check) => record(obj) && Object.entries(obj).every(([key, value]) => check(value, key));
const names = list => Array.isArray(list) && list.every(label);
// Schedule lookups use routine names as object keys. Inherited methods are never routines.
const validDay = value => value === null || (label(value) && !Object.hasOwn(Object.prototype,value));
const schedule = value => (record(value) || Array.isArray(value)) &&
  Object.entries(value).every(([day, name]) => /^[0-6]$/.test(day) && validDay(name));

function safeTree(value, depth = 0) {
  if (!value || typeof value !== 'object') return typeof value !== 'number' || Number.isFinite(value);
  // Bound recursion before the app clones, compares or serializes nested data.
  return depth < 32 && !Object.hasOwn(value, '__proto__') && !Object.hasOwn(value, 'toString') &&
    Object.values(value).every(child => safeTree(child, depth + 1));
}

function sets(rows) {
  return Array.isArray(rows) && rows.every(row => record(row) &&
    [row.w, row.r].every(v => v == null || typeof v === 'string' || Number.isFinite(v)) &&
    (row.done === undefined || typeof row.done === 'boolean' || row.done === 0 || row.done === 1) &&
    (row.setup === undefined || (record(row.setup) && typeof row.setup.attachment === 'string' &&
      typeof row.setup.unilateral === 'boolean')));
}

function session(row) {
  return record(row) && label(row.day) &&
    (row.id === undefined || typeof row.id === 'string') &&
    (row.duration === undefined || (number(row.duration) && row.duration >= 0)) &&
    (row.exercises === undefined || (Array.isArray(row.exercises) && row.exercises.every(ex =>
      record(ex) && label(ex.name) && (ex.sets === undefined || sets(ex.sets)) &&
      (ex.warmups === undefined || sets(ex.warmups)))));
}

function logDate(raw) {
  // canonicalLogDate also accepts arbitrary suffixes and falls back to the
  // edit time. Don't silently move a damaged date to the day of a later edit.
  if (!label(raw) && !Number.isFinite(raw)) return false;
  const date = String(raw).trim();
  const suffix = date.match(/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}([\s\S]*)$/)?.[1];
  if (suffix && (!/^[T ]/.test(suffix) || !Number.isFinite(Date.parse(date)))) return false;
  return !!canonicalLogDate(date);
}

function logs(value) {
  // Legacy files also used flat arrays, localized dates and Unix timestamps.
  if (Array.isArray(value)) return value.every(row => session(row) &&
    logDate(row.date || row.dateStr || row.date_key || row.time || row.timestamp || row.createdAt || row.created_at));
  return entries(value, (rows, day) => logDate(day) && Array.isArray(rows) && rows.every(session));
}

function routines(value) {
  if (!record(value)) return false;
  const normalized = sanitizeWorkouts(value);
  return entries(value, (rows, name) => Array.isArray(rows) && Object.hasOwn(normalized, name) &&
    normalized[name].length === rows.length && rows.every(row =>
      row.sets === undefined || (number(row.sets) && Number.isInteger(+row.sets) && +row.sets > 0)));
}

function settings(value) {
  if (!record(value)) return false;
  const known = cleanSettings(value);
  // Older releases may have additional preferences. Keep them intact, but
  // reject malformed known fields instead of feeding them to the live UI.
  if (SETTING_KEYS.some(k => Object.hasOwn(value, k) && !Object.hasOwn(known, k))) return false;
  for (const key of ['theme', 'plateInventories', 'loadEquipment', 'machineLoads']) {
    if (key in value && !record(value[key])) return false;
  }
  const {rotation, weekPlan} = value;
  if (rotation && (!Array.isArray(rotation.cycle) || !rotation.cycle.every(validDay) ||
      (rotation.on !== undefined && typeof rotation.on !== 'boolean') ||
      (rotation.start !== undefined && !isWeightDate(rotation.start)))) return false;
  const weeks = obj => entries(obj, (days, day) => isWeightDate(day) && schedule(days));
  // Enabling rotation can save just the fixed week without a weeks map.
  if (weekPlan && ((weekPlan.weeks !== undefined && !weeks(weekPlan.weeks)) ||
      (weekPlan.on !== undefined && typeof weekPlan.on !== 'boolean') ||
      (weekPlan.exceptions !== undefined && !weeks(weekPlan.exceptions)) ||
      (weekPlan.fixed !== undefined && !schedule(weekPlan.fixed)))) return false;
  return true;
}

const checks = {
  gymLogs: logs,
  gymLastUsed: value => entries(value, (row, key) => label(key) && record(row) && sets(row.sets) &&
    (row.updatedAt === undefined || number(row.updatedAt))),
  bodyWeightLogs: value => Array.isArray(value) && value.every(row => record(row) && number(row.weight)) &&
    sanitizeWeights(value).length === value.length,
  gymBypass: value => entries(value, (v, date) => logDate(date) && typeof v === 'boolean'),
  gymCustomWorkouts: routines,
  gymPlanSchedule: schedule,
  gymPlanScheduleHistory: value => entries(value, (row, date) =>
    (date === SCHEDULE_BASELINE || isWeightDate(date)) && Number.isFinite(row?.at) && schedule(row.schedule)),
  gymDeletedWorkouts: names,
  gymRestoredWorkouts: names,
  gymPlanUpdatedAt: value => number(value) || (label(value) && Number.isFinite(Date.parse(value))),
  gymSettings: settings,
  gymSidesFrom: isWeightDate,
  gymFavoriteGyms: Array.isArray,
  gymDeletedSessions: names,
  gymDeletedLogDates: record,
  gymBypassState: value => entries(value, (row, date) => isWeightDate(date) &&
    (typeof row === 'boolean' || (record(row) && typeof row.value === 'boolean'))),
  gymLegacyStats: record,
  gymPlanItemTimes: record,
  gymRestImage: isSafeImage,
};

/** Validate before review. Return the original stored strings, never normalized replacements. */
export function readWorkoutBackup(text) {
  const doc = readDocument(text);
  if (typeof doc?.owner === 'string' && doc.owner.startsWith('dietDiary:')) {
    throw new Error('This is a food backup. Use Food backup instead.');
  }
  const current = doc?.app === 'tracker';
  const data = current ? doc.data : doc;
  if (!record(doc) || !record(data) || !safeTree(doc) ||
      (!current && ('app' in doc || 'data' in doc || !('gymLogs' in doc))) ||
      ('version' in doc && !label(doc.version) && !Number.isFinite(doc.version)) ||
      ('createdAt' in doc && (!label(doc.createdAt) || !isWeightDate(doc.createdAt.slice(0, 10)) ||
        !Number.isFinite(Date.parse(doc.createdAt))))) throw new Error('That is not a valid workout backup.');

  const out = unpack(doc);
  // makeBackup includes an empty gymLogs mirror before the first workout.
  // An unrelated object wrapped in a tracker header isn't an empty backup.
  const content = Object.keys(out).filter(key => !['gymDeletedWorkouts','gymDeletedSessions','gymDeletedLogDates','gymPlanItemTimes','gymPlanUpdatedAt','gymRestoredWorkouts'].includes(key));
  if (!content.length && !(current && doc.gymLogs === '{}' && !Object.keys(data).length &&
      doc.createdAt && doc.version)) throw new Error('No workout backup data found.');
  for (const key of BACKUP_KEYS) {
    try {
      if (current && Object.hasOwn(doc, key) && doc[key] !== (out[key] ?? (key === 'gymLogs' ? '{}' : undefined))) {
        throw new Error();
      }
      if (!Object.hasOwn(data, key)) continue;
      const value = key === 'gymSidesFrom' || key === 'gymRestImage' ? out[key] : JSON.parse(out[key]);
      if (!safeTree(value) || !checks[key](value)) throw new Error();
    } catch { throw new Error('The backup is damaged (' + key + ').'); }
  }
  return {
    data: out,
    version: doc.version == null ? null : String(doc.version),
    createdAt: doc.createdAt ?? null,
    legacy: !current,
  };
}

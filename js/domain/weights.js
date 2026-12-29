// Body weight entries: [{ date: "YYYY-MM-DD", weight: number, updatedAt: ms }]. Pure functions.
import { isYmd, parseYmd, addDays, ymd } from '../core/dates.js';

const MIN_EDIT_TIME = Date.parse('0001-01-01');
const MAX_EDIT_TIME = Date.parse('9999-12-31T23:59:59.999Z');

export function isWeightDate(date) {
  if (!isYmd(date)) return false;
  const day = new Date(date);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === date;
}

export function sanitizeWeights(list) {
  const byDate = {};
  (Array.isArray(list) ? list : []).forEach((x) => {
    // A single impossible date or out-of-range value rejects the entire
    // database batch. Check imported days in UTC and kg at stored precision.
    const weight = Math.round(parseFloat(x && x.weight) * 100) / 100;
    if (!x || !isWeightDate(x.date) || !(weight > 0 && weight < 1000)) return;
    const entry = { date: x.date, weight };
    const stamp = Number(x.updatedAt) || Date.parse(x.updated_at || '') || 0;
    // Keep an otherwise valid legacy weigh-in if its edit time is corrupt.
    if (stamp && stamp >= MIN_EDIT_TIME && stamp <= MAX_EDIT_TIME) entry.updatedAt = stamp;
    byDate[x.date] = entry;
  });
  return Object.keys(byDate).sort().map((d) => byDate[d]);
}

export function upsertWeight(list, date, weight, now = Date.now()) {
  return sanitizeWeights([...list.filter((x) => x.date !== date), { date, weight, updatedAt: now }]);
}

/**
 * Merges cloud rows ({ log_date, weight_kg, updated_at }) with this phone's list.
 * The cloud owns a previously synced day unless this phone has an unsent
 * edit. A clean local copy can have a missing or inaccurate timestamp, so it
 * must never replace a correction or undo a deletion made on another device.
 * For unsynced imports keep the newer entry, including undated legacy edits.
 */
export function mergeWeights(remoteRows, local, syncedDates = [], dirtyDates = []) {
  const synced = new Set(syncedDates), dirty = new Set(dirtyDates);
  const remote = sanitizeWeights((remoteRows || []).map((x) => ({ date: x.log_date, weight: x.weight_kg, updated_at: x.updated_at })));
  const byDate = new Map(remote.map((x) => [x.date, x]));
  sanitizeWeights(local).forEach((x) => {
    if (synced.has(x.date) && !dirty.has(x.date)) return;
    const r = byDate.get(x.date);
    if (!r || dirty.has(x.date) || !x.updatedAt || x.updatedAt >= (r.updatedAt || 0)) byDate.set(x.date, x);
  });
  return sanitizeWeights([...byDate.values()]);
}

/** Latest entry and change versus roughly 30 days earlier. */
export function weightTrend(list) {
  if (!list.length) return null;
  const last = list[list.length - 1];
  // Local calendar dates, so a daylight-saving change can't shift the window.
  const cutoff = ymd(addDays(parseYmd(last.date), -30));
  const base = list.find((x) => x.date >= cutoff) || list[0];
  return { latest: last, change: Math.round((last.weight - base.weight) * 10) / 10, since: base.date };
}

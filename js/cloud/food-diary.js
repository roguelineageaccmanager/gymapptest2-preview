// The full food diary is an owner-only backup. The social feed has a separate,
// limited projection of recent meals and is not used to restore this data.
import { supabase, isMissingSchema } from './client.js';
import { read, readText, write, writeText, remove, emit } from '../core/store.js';
import { favoriteKey } from '../domain/food-diary.js';
import { goalStart, validDay } from '../domain/daily-goals.js';
import { stableStringify } from '../domain/plan.js';

const prefix = uid => 'dietDiary:' + uid;
const guestTargetKey = 'dietGuestMigrationOwner';
const guestDecisionKey = uid => 'dietGuestMigrationDeclined:' + uid;
const lists = new Map([
  ['', row => row.id],
  [':favorites', favoriteKey],
  [':recipes', row => row.id],
  [':water', row => row.id],
  [':checklist', row => row.id],
]);
const settings = [':goals', ':goals:history', ':water:goal'];
const buckets = [...lists.keys(), ...settings];
const statusByUser = new Map();

function snapshot(uid) {
  return Object.fromEntries(buckets.flatMap(bucket => {
    const value = read(prefix(uid) + bucket, null);
    return value === null ? [] : [[bucket, value]];
  }));
}

const hasData = data => Object.values(data).some(value => typeof value === 'object' ? Object.keys(value || {}).length > 0 : value != null);
const equal = (a, b) => stableStringify(a) === stableStringify(b);
const byId = (rows, key) => new Map((Array.isArray(rows) ? rows : [])
  .filter(row => row && typeof row === 'object' && key(row))
  .map(row => [key(row), row]));

const checklistDays = (row, fallback = []) => new Set(Array.isArray(row?.days)
  ? row.days.filter(day => typeof day === 'string') : fallback);

// Backdating may extend a goal's history. A later sync or an older client
// must never shorten it. Leave undated legacy rows for the local UI to date.
function checklistRow(row, days, ...starts) {
  const merged = { ...row, days: [...days] };
  const startedOn = [row.startedOn, ...starts].filter(validDay).sort()[0];
  if (startedOn) merged.startedOn = goalStart({ startedOn, days: merged.days });
  else delete merged.startedOn;
  return merged;
}

function mergeChecklist(before, current, result) {
  for (const [id, local] of current) {
    const base = before.get(id), remote = result.get(id);
    // Once a shared item is deleted, edits to its old ID cannot restore it.
    if (base && !remote) continue;

    const previousDays = checklistDays(base);
    const localDays = checklistDays(local, previousDays);
    const days = checklistDays(remote, previousDays);
    for (const day of previousDays) if (!localDays.has(day)) days.delete(day);
    for (const day of localDays) if (!previousDays.has(day)) days.add(day);

    // A rename and a completion change can arrive independently.
    const label = remote && local.label === base?.label ? remote.label : local.label;
    result.set(id, checklistRow({ ...local, ...remote, label }, days, local.startedOn, base?.startedOn));
  }
  for (const [id, row] of result) {
    if (!current.has(id)) result.set(id, checklistRow(row, checklistDays(row)));
  }
}

/** Apply this device's edits and deletions since its last sync to the remote copy. */
function merge(base, local, remote) {
  const out = { ...remote };
  for (const [bucket, identity] of lists) {
    const before = byId(base[bucket], identity);
    const current = byId(local[bucket], identity);
    const result = byId(remote[bucket], identity);
    if (bucket === ':checklist') mergeChecklist(before, current, result);
    else for (const [id, row] of current) if (!equal(before.get(id), row)) result.set(id, row);
    for (const id of before.keys()) if (!current.has(id)) result.delete(id);
    if (result.size) out[bucket] = [...result.values()];
    else delete out[bucket];
  }
  for (const bucket of settings) {
    if (equal(base[bucket], local[bucket])) continue;
    if (local[bucket] === undefined) delete out[bucket];
    else if (bucket === ':goals:history') out[bucket] = { ...remote[bucket], ...local[bucket] };
    else out[bucket] = local[bucket];
  }
  return out;
}

function applySnapshot(uid, data) {
  const local = snapshot(uid), key = prefix(uid);
  let changed = false;
  for (const bucket of buckets) {
    if (equal(local[bucket], data[bucket])) continue;
    changed = true;
    if (data[bucket] === undefined) remove(key + bucket);
    else if (!write(key + bucket, data[bucket], { silent: true })) return false;
  }
  if (changed) {
    emit('gym:food-restored', { uid });
    if (!equal(local[''], data[''])) emit('gym:diary-changed', { key });
  }
  return true;
}

export function wantsGuestFoodDecision(uid) {
  return !readText(guestTargetKey) && !readText(guestDecisionKey(uid)) && hasData(snapshot('guest'));
}

export function hasDeferredGuestFood(uid) {
  return !!uid && !!readText(guestDecisionKey(uid)) && !readText(guestTargetKey) && hasData(snapshot('guest'));
}

export function setGuestFoodDecision(uid, transfer) {
  return transfer ? writeText(guestTargetKey, uid) : writeText(guestDecisionKey(uid), '1');
}

export function migrateGuestFood(uid) {
  if (readText(guestTargetKey) !== uid) return true;
  const guest = snapshot('guest');
  if (!applySnapshot(uid, merge({}, snapshot(uid), guest))) return false;
  for (const bucket of buckets) remove(prefix('guest') + bucket);
  remove(guestTargetKey);
  return true;
}

export function removeFoodCopy(uid) {
  for (const bucket of [...buckets, ':cloud-base', ':schema']) remove(prefix(uid) + bucket);
  statusByUser.delete(uid);
}

export const foodBackupStatus = uid => statusByUser.get(uid) || 'checking';

function status(uid, value) {
  if (statusByUser.get(uid) === value) return;
  statusByUser.set(uid, value);
  emit('gym:food-backup-status', { uid });
}

export function markFoodBackupPending(uid) { status(uid, 'pending'); }

// PostgREST reports HTTP status alongside the error. Keep it for the
// scheduler without retaining the response or any diary contents.
function checkDiaryRequest({error, status}) {
  if (!error) return;
  const failure = new Error(error.message || 'Diary request failed');
  failure.status = status || error.status;
  failure.code = error.code;
  throw failure;
}

export async function syncFoodDiary(uid, stale) {
  const key = prefix(uid), baseKey = key + ':cloud-base';
  status(uid, 'pending');
  try {
    if (!migrateGuestFood(uid)) throw Error('Could not move the saved meals into this account.');
    for (let attempt = 0; attempt < 4; attempt++) {
      const loaded = await supabase.from('private_food_diaries').select('revision,diary').eq('user_id', uid).maybeSingle();
      if (stale()) return false;
      checkDiaryRequest(loaded);
      const base = read(baseKey, {}), local = snapshot(uid), remote = loaded.data?.diary || {};
      let revision = loaded.data?.revision ?? 0;
      if (base.revision > revision) continue; // An open tab already synced a newer read.
      const next = merge(base.diary || {}, local, remote);
      if (!equal(next, remote)) {
        const saved = await supabase.rpc('save_private_food_diary', {
          expected_user: uid, expected_revision: loaded.data?.revision ?? null, next_diary: next,
        });
        if (stale()) return false;
        checkDiaryRequest(saved);
        if (!saved.data) continue; // Another device saved first; read its changes before retrying.
        revision++;
      }
      if (read(baseKey, {}).revision > revision) continue;
      const latest = snapshot(uid);
      const reconciled = merge(local, latest, next);
      if (!applySnapshot(uid, reconciled) || !write(baseKey, { revision, diary: next })) {
        throw Error('Could not save the food backup on this device.');
      }
      const pending = !equal(next, reconciled);
      status(uid, pending ? 'pending' : 'synced');
      return !pending;
    }
  } catch (error) {
    if (stale()) return false;
    status(uid, isMissingSchema(error) ? 'unavailable' : 'error');
    // An empty diary has nothing to back up. Otherwise the scheduler needs
    // the transport error to distinguish a transient failure from a rejection.
    if (!hasData(snapshot(uid)) && !hasData(read(baseKey, {}).diary || {}) && readText(guestTargetKey) !== uid) return true;
    throw error;
  }
  if (!stale()) status(uid, 'error');
  return false;
}

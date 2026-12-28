import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { foodBackupStatus, syncFoodDiary } from '../../js/cloud/food-diary.js';
import { supabase } from '../../js/cloud/client.js';

vi.hoisted(() => vi.stubGlobal('location', { search: '' }));

vi.mock('../../js/cloud/client.js', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
  isMissingSchema: () => false,
}));

const owner = 'synthetic-owner';
const other = 'synthetic-other';
const mon = '2026-03-02', tue = '2026-03-03', wed = '2026-03-04', thu = '2026-03-05', fri = '2026-03-06';
const item = (days = [], label = 'Take creatine') => ({ id: 'check-1', label, days });
const checklist = ':checklist';
const neverStale = () => false;
const key = (uid, bucket) => 'gymTrackerPreview:dietDiary:' + uid + bucket;
let cloud;

function device() {
  const values = new Map();
  const storage = {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
    removeItem: name => values.delete(name),
  };
  return {
    sync(uid = owner, stale = neverStale) {
      vi.stubGlobal('localStorage', storage);
      return syncFoodDiary(uid, stale);
    },
    put(bucket, value, uid = owner) { storage.setItem(key(uid, bucket), JSON.stringify(value)); },
    get(bucket = checklist, uid = owner) { return JSON.parse(storage.getItem(key(uid, bucket))); },
  };
}

function publish(diary, uid = owner) {
  const revision = (cloud.get(uid)?.revision || 0) + 1;
  cloud.set(uid, { revision, diary: structuredClone(diary) });
}

async function pair(rows = [item()]) {
  publish({ [checklist]: rows });
  const a = device(), b = device();
  expect(await a.sync()).toBe(true);
  expect(await b.sync()).toBe(true);
  return [a, b];
}

beforeEach(() => {
  cloud = new Map();
  vi.stubGlobal('window', new EventTarget());
  supabase.from.mockReset().mockImplementation(table => {
    expect(table).toBe('private_food_diaries');
    return { select: () => ({ eq: (column, uid) => {
      expect(column).toBe('user_id');
      return { maybeSingle: async () => ({ data: structuredClone(cloud.get(uid) ?? null) }) };
    } }) };
  });
  supabase.rpc.mockReset().mockImplementation(async (name, params) => {
    expect(name).toBe('save_private_food_diary');
    const { expected_user: uid, expected_revision: revision, next_diary: diary } = params;
    if (revision !== (cloud.get(uid)?.revision ?? null)) return { data: false };
    publish(diary, uid);
    return { data: true };
  });
});
afterEach(() => vi.unstubAllGlobals());

test('two devices that complete different days keep both dates after syncing', async () => {
  const [a, b] = await pair();
  a.put(checklist, [item([mon])]);
  b.put(checklist, [item([tue])]);
  await a.sync();
  await b.sync();
  await a.sync();
  expect(a.get()).toEqual([item([mon, tue])]);
  expect(b.get()).toEqual([item([mon, tue])]);
  expect(cloud.get(owner).diary[checklist]).toEqual([item([mon, tue])]);
});

test('completing the same day on two devices produces one date and one write', async () => {
  const [a, b] = await pair();
  a.put(checklist, [item([mon])]);
  b.put(checklist, [item([mon])]);
  await a.sync();
  await b.sync();
  expect(b.get()).toEqual([item([mon])]);
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
});

test.each([true, false])('an uncheck survives a concurrent check regardless of upload order (%s)', async (uncheckFirst) => {
  const [a, b] = await pair([item([mon])]);
  a.put(checklist, [item()]);
  b.put(checklist, [item([mon, tue])]);
  for (const phone of uncheckFirst ? [a, b, a] : [b, a, b]) await phone.sync();
  expect(a.get()).toEqual([item([tue])]);
  expect(b.get()).toEqual([item([tue])]);
});

test.each([true, false])('a rename survives a completion regardless of upload order (%s)', async (renameFirst) => {
  const [a, b] = await pair();
  a.put(checklist, [item([], 'Creatine with lunch')]);
  b.put(checklist, [item([mon])]);
  for (const phone of renameFirst ? [a, b, a] : [b, a, b]) await phone.sync();
  expect(a.get()).toEqual([item([mon], 'Creatine with lunch')]);
  expect(b.get()).toEqual(a.get());
});

test.each([true, false])('two upgrades keep the earliest start, a rename and each completion (%s)', async (earliestFirst) => {
  const [a, b] = await pair();
  a.put(checklist, [{ ...item([mon]), startedOn: mon }]);
  b.put(checklist, [{ ...item([wed], 'Evening walk'), startedOn: wed }]);
  for (const phone of earliestFirst ? [a, b, a] : [b, a, b]) await phone.sync();
  const expected = { ...item(earliestFirst ? [mon, wed] : [wed, mon], 'Evening walk'), startedOn: mon };
  expect(a.get()).toEqual([expected]);
  expect(b.get()).toEqual([expected]);
  expect(cloud.get(owner).diary[checklist]).toEqual([expected]);
  const writes = supabase.rpc.mock.calls.length;
  expect(await b.sync()).toBe(true);
  expect(supabase.rpc).toHaveBeenCalledTimes(writes);
});

test('a saved start survives legacy edits and clearing all completion days', async () => {
  const [a] = await pair([{ ...item([tue]), startedOn: mon }]);
  publish({ [checklist]: [item([])] });
  a.put(checklist, [item([tue], 'Run')]);
  expect(await a.sync()).toBe(true);
  expect(a.get()).toEqual([{ ...item([], 'Run'), startedOn: mon }]);
});

test('a backdated check extends goal history and invalid start dates are ignored', async () => {
  const a = device();
  publish({ [checklist]: [
    { ...item([mon]), startedOn: wed },
    { ...item(), id: 'legacy', startedOn: '2026-02-31' },
  ] });
  expect(await a.sync()).toBe(true);
  expect(a.get()).toEqual([{ ...item([mon]), startedOn: mon }, { ...item(), id: 'legacy' }]);
});

test.each([true, false])('deleting an item wins against editing the same ID (%s)', async (deleteFirst) => {
  const [a, b] = await pair([item([mon])]);
  const replacement = { ...item([wed]), id: 'check-2' };
  a.put(checklist, [replacement]); // Same label, newly created ID.
  b.put(checklist, [item([mon, tue], 'Renamed before receiving the deletion')]);
  for (const phone of deleteFirst ? [a, b, a] : [b, a, b]) await phone.sync();
  expect(a.get()).toEqual([replacement]);
  expect(b.get()).toEqual([replacement]);
});

test('multiple offline additions and removals converge, then subsequent syncs write nothing', async () => {
  const [a, b] = await pair([item([mon, tue])]);
  a.put(checklist, [item([tue, wed, fri])]); // Removed Monday.
  b.put(checklist, [item([mon, thu, fri])]); // Removed Tuesday.
  await a.sync();
  await b.sync();
  await a.sync();
  const count = supabase.rpc.mock.calls.length, stored = structuredClone(cloud.get(owner));
  for (const phone of [a, b, b, a]) expect(await phone.sync()).toBe(true);
  expect(a.get()).toEqual([item([wed, fri, thu])]);
  expect(b.get()).toEqual(a.get());
  expect(cloud.get(owner)).toEqual(stored);
  expect(supabase.rpc).toHaveBeenCalledTimes(count);
});

test('legacy duplicates and missing day arrays normalize while keeping items and metadata', async () => {
  const a = device();
  const legacy = { id: 'legacy', label: 'Older item', custom: 'preserve' };
  publish({ [checklist]: [item([mon, mon, tue]), legacy] });
  expect(await a.sync()).toBe(true);
  expect(a.get()).toEqual([item([mon, tue]), { ...legacy, days: [] }]);
  expect(await a.sync()).toBe(true);
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
});

test('empty checklists settle without an upload and a second sync after deleting the last item is a no-op', async () => {
  const a = device();
  a.put(checklist, []);
  expect(await a.sync()).toBe(true);
  expect(supabase.rpc).not.toHaveBeenCalled();
  publish({ [checklist]: [item([mon])] });
  expect(await a.sync()).toBe(true);
  a.put(checklist, []);
  expect(await a.sync()).toBe(true);
  expect(await a.sync()).toBe(true);
  expect(a.get()).toBeNull();
  expect(cloud.get(owner).diary).toEqual({});
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
});

test('a stale response from the previous account cannot change the active account or its base', async () => {
  const a = device();
  publish({ [checklist]: [item([mon])] });
  publish({ [checklist]: [item([wed], 'Different account')] }, other);
  await a.sync();
  await a.sync(other);
  const oldBase = a.get(':cloud-base');
  let deliver;
  supabase.from.mockImplementationOnce(() => ({
    select: () => ({ eq: () => ({ maybeSingle: () => new Promise(resolve => { deliver = resolve; }) }) }),
  }));
  let active = owner;
  const previous = a.sync(owner, () => active !== owner);
  active = other;
  const otherRows = [item([wed, thu], 'Different account')];
  a.put(checklist, otherRows, other);
  expect(await a.sync(other)).toBe(true);
  deliver({ data: { revision: 99, diary: { [checklist]: [item([tue])] } } });
  expect(await previous).toBe(false);
  expect(a.get()).toEqual([item([mon])]);
  expect(a.get(':cloud-base')).toEqual(oldBase);
  expect(a.get(checklist, other)).toEqual(otherRows);
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
  expect(supabase.rpc.mock.calls[0][1].expected_user).toBe(other);
});

test('an optimistic conflict retries against the newer revision and keeps both dates', async () => {
  const [a] = await pair();
  a.put(checklist, [item([tue])]);
  supabase.rpc.mockImplementationOnce(async () => {
    publish({ [checklist]: [item([mon])] });
    return { data: false };
  });
  expect(await a.sync()).toBe(true);
  expect(supabase.rpc.mock.calls.map(([, p]) => p.expected_revision)).toEqual([1, 2]);
  expect(a.get()).toEqual([item([mon, tue])]);
  expect(foodBackupStatus(owner)).toBe('synced');
});

test('an edit during upload stays pending and preserves the fetched remote dates', async () => {
  const [a, b] = await pair();
  b.put(checklist, [item([mon])]);
  await b.sync();
  a.put(checklist, [item([tue])]);
  supabase.rpc.mockImplementationOnce(async (_, { next_diary }) => {
    a.put(checklist, [item([wed])]); // Unchecked Tuesday and checked Wednesday during the request.
    publish(next_diary);
    return { data: true };
  });
  expect(await a.sync()).toBe(false);
  expect(foodBackupStatus(owner)).toBe('pending');
  expect(a.get()).toEqual([item([mon, wed])]);
  expect(await a.sync()).toBe(true);
  expect(cloud.get(owner).diary[checklist]).toEqual([item([mon, wed])]);
});

test('checklist synchronization leaves existing meals, recipes, water and favorites intact', async () => {
  const diary = {
    '': [{ id: 'meal', name: 'Oats', date: mon }],
    ':recipes': [{ id: 'recipe', name: 'Soup' }],
    ':water': [{ id: 'water', date: mon, ml: 200 }],
    ':favorites': [{ id: 'food', name: 'Banana' }],
  };
  publish({ ...diary, [checklist]: [item()] });
  const a = device();
  await a.sync();
  a.put(checklist, [item([mon])]);
  expect(await a.sync()).toBe(true);
  expect(cloud.get(owner).diary).toEqual({ ...diary, [checklist]: [item([mon])] });
  for (const [bucket, value] of Object.entries(diary)) expect(a.get(bucket)).toEqual(value);
});

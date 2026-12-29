import {afterEach, beforeEach, expect, it, vi} from 'vitest';

const user = {id:'owner'};
const first = '2025-01-01', second = '2025-01-02', third = '2025-01-03';
const row = (date, weight = 70) => ({log_date:date, weight_kg:weight});
const missing = {error:{code:'PGRST202'}};
let state, setWeight, deleteWeight, account, stopSyncs, read, rpc, upsert, getSession;

// Drive just the weigh-in queue through the real local edit and sync events.
async function syncWeights() {
  window.dispatchEvent(new CustomEvent('gym:weight-changed'));
  await vi.advanceTimersByTimeAsync(800);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', {getItem:()=>null, setItem:vi.fn(), removeItem:vi.fn()});
  vi.stubGlobal('location', {search:''});
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
  read = vi.fn(async () => ({data:[]}));
  rpc = vi.fn();
  upsert = vi.fn(async () => ({}));
  getSession = vi.fn(async () => ({data:{session:{user}}}));
  const supabase = {
    auth:{onAuthStateChange:vi.fn(), getSession}, rpc,
    from(table) {
      const request = {table};
      return {
        select(columns) { request.columns = columns; return this; },
        eq(field, value) { request[field] = value; return this; },
        order(field) { request.order = field; return this; },
        gt(field, value) { request.after = {[field]:value}; return this; },
        limit(limit) { return read({...request, limit}); },
        upsert,
      };
    },
  };
  vi.doMock('../../js/cloud/client.js', () => ({
    supabase, isMissingSchema:error => ['PGRST202','42703'].includes(error?.code), errorText:error => error.message,
  }));
  vi.doMock('../../js/cloud/food-diary.js', () => ({}));
  const sync = await import('../../js/cloud/sync.js');
  ({state, setWeight, deleteWeight} = await import('../../js/state.js'));
  ({account, stopSyncs} = sync);
  sync.initAccount();
  Object.assign(account, {user, ready:true});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('../../js/cloud/client.js');
  vi.doUnmock('../../js/cloud/food-diary.js');
  vi.resetModules();
});

it('keeps the following date when another device deletes an earlier row between short pages', async () => {
  const cloud = [row(first), row(second), row(third, 71)];
  state.weights = [{date:third, weight:71}];
  state.sync.syncedWeightDates = [third];
  read.mockImplementation(async ({after}) => {
    if (after?.log_date === second) cloud.shift();
    return {data:cloud.filter(x => !after || x.log_date > after.log_date).slice(0, 2)};
  });
  await syncWeights();
  expect(read.mock.calls.map(([q]) => q.after)).toEqual([undefined, {log_date:second}, {log_date:third}]);
  for (const [page] of read.mock.calls) {
    expect(page).toMatchObject({table:'body_weight_logs', user_id:user.id, order:'log_date', limit:1000});
  }
  expect(state.sync.syncedWeightDates).toContain(third);
  expect(state.weights.at(-1)).toEqual({date:third, weight:71});
  expect(rpc).not.toHaveBeenCalled();
});

it.each([
  ['stalled', [row(second)]],
  ['out of order', [row(third), row(first)]],
  ['null', null],
  ['bad date', [row('2025-02-31')]],
  ['missing weight', [{log_date:third}]],
])('never merges a partial history after a %s page', async (_label, data) => {
  state.weights = [{date:third, weight:72}];
  state.sync.syncedWeightDates = [third];
  read.mockResolvedValueOnce({data:[row(second)]}).mockResolvedValueOnce({data});
  await syncWeights();
  expect(read).toHaveBeenCalledTimes(2);
  expect(account.statusArea).toBe('weights');
  expect(state.weights).toEqual([{date:third, weight:72}]);
  expect(state.sync.syncedWeightDates).toEqual([third]);
  expect(rpc).not.toHaveBeenCalled();
});

it('keeps a local deletion pending even if the fetched page contains that date', async () => {
  state.weights = [{date:first, weight:70}];
  state.sync.syncedWeightDates = [first];
  read.mockResolvedValueOnce({data:[row(first)]}).mockImplementationOnce(async () => {
    deleteWeight(first);
    return {data:[]};
  });
  await syncWeights();
  expect(state.weights).toEqual([]);
  expect(state.sync.pendingWeightDeletes).toEqual({[first]:true});
  expect(state.sync.syncedWeightDates).toEqual([]);
  expect(rpc).not.toHaveBeenCalled();
});

it('uploads an edit made during the read and preserves a newer edit and deletion during the write', async () => {
  setWeight(second, 75);
  read.mockImplementationOnce(async () => {
    setWeight(first, 77);
    return {data:[row(first)]};
  });
  rpc.mockImplementationOnce(async () => {
    setWeight(first, 78);
    deleteWeight(second);
    return {data:[first, second].map(log_date => ({log_date, outcome:'saved', updated_at:'2025-01-03T00:00:00Z'}))};
  });
  await syncWeights();
  expect(rpc).toHaveBeenCalledWith('save_my_weights', {
    expected_user:user.id, entries:[expect.objectContaining({...row(first, 77), fresh:true}), expect.objectContaining(row(second, 75))],
  });
  expect(state.weights).toMatchObject([{date:first, weight:78}]);
  expect(state.sync.dirtyWeightDates).toEqual([first]);
  expect(state.sync.pendingWeightDeletes).toEqual({[second]:true});
  expect(state.sync.syncedWeightDates).toEqual([]);
});

it('retains the cursor with a legacy column fallback and uploads without timestamps on older databases', async () => {
  setWeight(third, 75);
  read.mockResolvedValueOnce({data:[row(first)]}).mockResolvedValueOnce({error:{code:'42703'}})
    .mockResolvedValueOnce({data:[row(second)]});
  rpc.mockResolvedValue(missing);
  await syncWeights();
  expect(read.mock.calls[2][0]).toMatchObject({columns:'log_date,weight_kg', after:{log_date:first}});
  expect(read.mock.calls[3][0]).toMatchObject({columns:'log_date,weight_kg', after:{log_date:second}});
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(upsert).toHaveBeenCalledWith([{user_id:user.id, ...row(third, 75)}], {onConflict:'user_id,log_date'});
  expect(state.sync.dirtyWeightDates).toEqual([]);
  expect(state.sync.syncedWeightDates).toEqual([first, second, third]);
});

it('stops without a legacy retry or local updates after the account retires during a read', async () => {
  read.mockImplementationOnce(async () => { stopSyncs(); return {error:{code:'42703'}}; });
  setWeight(first, 75);
  await syncWeights();
  expect(read).toHaveBeenCalledTimes(1);
  expect(rpc).not.toHaveBeenCalled();
  expect(state.sync.dirtyWeightDates).toEqual([first]);
});

it('never sends a legacy RPC to a changed session', async () => {
  setWeight(first, 75);
  rpc.mockResolvedValue(missing);
  getSession.mockResolvedValue({data:{session:{user:{id:'another'}}}});
  await syncWeights();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(upsert).not.toHaveBeenCalled();
  expect(state.sync.dirtyWeightDates).toEqual([first]);
});

import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {sanitizeWeights} from '../../js/domain/weights.js';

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

it('accepts a correction and a deletion when an older synced phone has no timestamps or dirty list', async () => {
  const {loadState} = await import('../../js/state.js');
  const {KEYS, previewStorage} = await import('../../js/core/store.js');
  const stored = {
    [KEYS.weights]: [{date:first,weight:75},{date:second,weight:73}],
    [KEYS.sync]: {accountId:user.id, syncedWeightDates:[first,second]},
  };
  vi.spyOn(previewStorage,'getItem').mockImplementation(key => JSON.stringify(stored[key]) ?? null);
  loadState();
  const stamp = '2025-01-03T10:00:00Z';
  read.mockResolvedValueOnce({data:[{...row(first,76),updated_at:stamp}]});
  await syncWeights();
  expect(state.weights).toEqual([{date:first,weight:76,updatedAt:Date.parse(stamp)}]);
  expect(state.sync.syncedWeightDates).toEqual([first]);
  expect(rpc).not.toHaveBeenCalled();
});

it('keeps cloud corrections to clean dates even when the phone clock is ahead or timestamps tie', async () => {
  const stamp = '2025-01-03T10:00:00.123900Z';
  state.weights = [
    {date:first,weight:75,updatedAt:Date.parse(stamp) + 3600000},
    {date:second,weight:70,updatedAt:Date.parse('2025-01-03T10:00:00.123100Z')},
  ];
  state.sync.syncedWeightDates = [first,second];
  read.mockResolvedValueOnce({data:[row(first,76),row(second,71)].map(x => ({...x,updated_at:stamp}))});
  await syncWeights();
  expect(state.weights.map(x => x.weight)).toEqual([76,71]);
  expect(rpc).not.toHaveBeenCalled();
});

it('keeps a local correction, restored entry and never-synced legacy entry eligible for upload', async () => {
  const stamp = '2025-01-03T10:00:00Z';
  state.weights = [{date:first,weight:75},{date:second,weight:77},{date:third,weight:78}];
  state.sync.syncedWeightDates = [first];
  // Restore marks every entry in the backup dirty. A legacy import has no metadata.
  state.sync.dirtyWeightDates = [second];
  setWeight(first,76);
  expect(state.sync.syncedWeightDates).toEqual([]);
  expect(state.sync.dirtyWeightDates).toContain(first);
  read.mockResolvedValueOnce({data:[first,second,third].map(date => ({...row(date),updated_at:stamp}))});
  rpc.mockResolvedValueOnce({data:[first,second,third].map(log_date => ({log_date,outcome:'saved',updated_at:stamp}))});
  await syncWeights();
  expect(rpc).toHaveBeenCalledWith('save_my_weights', {expected_user:user.id, entries:[
    expect.objectContaining({...row(first,76),fresh:true}),
    {...row(second,77),fresh:true},
    {...row(third,78),fresh:false},
  ]});
  expect(state.sync.dirtyWeightDates).toEqual([]);
  expect(state.sync.syncedWeightDates).toEqual([first,second,third]);
});

it('keeps valid backup entries uploadable when an imported date or timestamp is impossible', async () => {
  state.weights = sanitizeWeights([
    {date:'2024-02-29',weight:77.55},
    {date:'2025-02-29',weight:72},
    {date:'2025-13-01',weight:76},
    {date:first,weight:75,updatedAt:1e28},
    {date:second,weight:0.001},
    {date:third,weight:999.999},
  ]);
  state.sync.dirtyWeightDates = state.weights.map(x=>x.date);
  rpc.mockImplementation(acknowledge);
  await syncWeights();
  expect(rpc).toHaveBeenCalledWith('save_my_weights', {expected_user:user.id, entries:[
    {...row('2024-02-29',77.55),fresh:true}, {...row(first,75),fresh:true},
  ]});
  expect(state.sync.dirtyWeightDates).toEqual([]);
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

// A backup restore can dirty the entire history in one step.
function restoreHistory(size=201) {
  const days = Array.from({length:size}, (_,i) => new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10));
  state.weights = days.map(date => ({date,weight:70}));
  state.sync.dirtyWeightDates = [...days];
  return days;
}

const ackStamp = '2025-08-01T10:00:00Z';
const acknowledge = async (_, {entries}) => ({
  data:entries.map(({log_date}) => ({log_date,outcome:'saved',updated_at:ackStamp})),
});

it('retains earlier acknowledgments on a later failure so retries respect cloud edits and deletions', async () => {
  const dates = restoreHistory(401);
  rpc.mockImplementationOnce(acknowledge).mockImplementationOnce(acknowledge)
    .mockResolvedValueOnce({error:{message:'Offline'}}).mockImplementation(acknowledge);
  await syncWeights();
  expect(account.statusArea).toBe('weights');
  expect(state.sync.dirtyWeightDates).toEqual(dates.slice(400));
  expect(state.sync.syncedWeightDates).toEqual(dates.slice(0,400));
  expect(state.weights[0].updatedAt).toBe(Date.parse(ackStamp));
  const savedStates = localStorage.setItem.mock.calls.filter(([key]) => key.endsWith('gymSyncState'));
  expect(savedStates).toHaveLength(1);
  expect(JSON.parse(savedStates[0][1]).dirtyWeightDates).toEqual(dates.slice(400));

  // Another device corrects day one and deletes day two before we reconnect.
  read.mockResolvedValueOnce({data:dates.slice(0,400).filter(d => d !== second).map(d => row(d,d === first ? 76 : 70))});
  await syncWeights();
  expect(rpc).toHaveBeenCalledTimes(4);
  expect(rpc.mock.lastCall[1].entries).toEqual([{...row(dates[400]),fresh:true}]);
  expect(state.weights[0]).toMatchObject({date:first,weight:76});
  expect(state.weights.some(x => x.date === second)).toBe(false);
  expect(state.sync.dirtyWeightDates).toEqual([]);
});

it('keeps edits, deletions and an undo during a later failed upload', async () => {
  const dates = restoreHistory();
  rpc.mockImplementationOnce(acknowledge).mockImplementationOnce(async () => {
    setWeight(first,79);
    deleteWeight(second);
    deleteWeight(third);
    setWeight(third,70);
    throw new Error('Offline');
  });
  await syncWeights();
  expect(account.statusArea).toBe('weights');
  expect(state.sync.syncedWeightDates).toEqual(dates.slice(3,200));
  expect([...state.sync.dirtyWeightDates].sort()).toEqual([first,third,dates[200]]);
  expect(state.sync.pendingWeightDeletes).toEqual({[second]:true});
  expect(state.weights.slice(0,2)).toMatchObject([{date:first,weight:79},{date:third,weight:70}]);
});

it('keeps an unacknowledged imported date eligible for a fresh retry', async () => {
  state.weights = [{date:first,weight:75},{date:second,weight:76}];
  state.sync.mergedWeightDates = [first,second];
  rpc.mockResolvedValueOnce({data:[{log_date:first,outcome:'saved',updated_at:ackStamp}]});
  await syncWeights();
  expect(account.statusArea).toBe('weights');
  expect(state.sync.syncedWeightDates).toEqual([first]);
  expect(state.sync.mergedWeightDates).toEqual([second]);
  read.mockResolvedValueOnce({data:[row(first,75)]});
  rpc.mockImplementation(acknowledge);
  await syncWeights();
  expect(rpc.mock.lastCall[1].entries).toEqual([{...row(second,76),fresh:true}]);
  expect(state.sync.mergedWeightDates).toEqual([]);
});

it('keeps acknowledged legacy upserts clean when a later batch fails', async () => {
  const dates = restoreHistory();
  rpc.mockResolvedValue(missing);
  upsert.mockResolvedValueOnce({}).mockResolvedValueOnce({error:{message:'Offline'}});
  await syncWeights();
  expect(account.statusArea).toBe('weights');
  expect(state.sync.syncedWeightDates).toEqual(dates.slice(0,200));
  expect(state.sync.dirtyWeightDates).toEqual([dates[200]]);
});

it('does not apply earlier batch results to a retired session', async () => {
  restoreHistory();
  rpc.mockImplementationOnce(acknowledge).mockImplementationOnce(async () => {
    stopSyncs();
    state.weights = [{date:first, weight:70}];
    state.sync.dirtyWeightDates = [first];
    throw new Error('Offline');
  });
  await syncWeights();
  expect(state.weights).toEqual([{date:first,weight:70}]);
  expect(state.sync.dirtyWeightDates).toEqual([first]);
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

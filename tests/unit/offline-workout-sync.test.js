import {afterEach, beforeEach, expect, it, vi} from 'vitest';

const user = {id:'workout-owner'};
const date = '2026-03-04';
const workout = {
  day:'Push',id:'completed',time:date+'T12:00:00Z',
  exercises:[{name:'Leg Press',sets:[{w:'160',r:'8',done:true}]}],
};
const offline = {error:{message:'TypeError: Failed to fetch (offline)',code:''}};
let sync, phone, remote, readData, saveData, readWeights, readPlan, savePlan;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,2,4,16));
  const storage=new Map();
  vi.stubGlobal('localStorage',{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)});
  vi.stubGlobal('location',{search:''});
  vi.stubGlobal('navigator',{onLine:true});
  vi.stubGlobal('window',new EventTarget());
  vi.stubGlobal('document',new EventTarget());
  remote = null;
  readData = vi.fn(async () => ({data:structuredClone(remote)}));
  readPlan = vi.fn(async () => ({data:null}));
  savePlan = vi.fn(async () => ({}));
  readWeights = vi.fn(async () => ({data:[]}));
  saveData = vi.fn(async row => { remote=structuredClone(row); return {}; });
  const supabase = {
    auth:{onAuthStateChange:vi.fn(), getSession:async()=>({data:{session:{user}}})},
    from(table) {
      return {
        select(){return this;}, eq(){return this;}, order(){return this;},
        single:async()=>({data:{share_scores:false}}),
        delete:()=>({eq:async()=>({})}),
        maybeSingle:table==='workout_data' ? readData : readPlan,
        limit:readWeights,
        insert:table==='workout_data' ? saveData : savePlan,
      };
    },
  };
  vi.doMock('../../js/cloud/client.js',()=>({
    supabase,isMissingSchema:()=>false,errorText:e=>e.message,requestAccountPreferences:async()=>({}),
  }));
  vi.doMock('../../js/cloud/food-diary.js',()=>({syncFoodDiary:async()=>true}));
  sync = await import('../../js/cloud/sync.js');
  phone = await import('../../js/state.js');
  sync.initAccount();
  Object.assign(sync.account,{user,ready:true});
  phone.state.sync.accountId=user.id;
  phone.state.logs={[date]:[structuredClone(workout)]};
});

afterEach(()=>{
  sync.stopSyncs();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('../../js/cloud/client.js');
  vi.doUnmock('../../js/cloud/food-diary.js');
  vi.resetModules();
});

const status = () => sync.todayWorkoutSaveStatus(date,workout);
const reconnect = () => {
  navigator.onLine=true;
  window.dispatchEvent(new Event('online'));
};

it('recovers when connectivity returns while the old offline request is still in flight',async()=>{
  const pending=Promise.withResolvers();
  readData.mockReturnValueOnce(pending.promise);
  const first=sync.syncAll();
  await vi.advanceTimersByTimeAsync(0);
  expect(readData).toHaveBeenCalledTimes(1);
  reconnect();
  pending.resolve(offline);
  await first;
  await vi.advanceTimersByTimeAsync(1000);
  expect(remote?.logs[date]).toMatchObject([workout]);
  expect(status()).toBe('Synced');
  expect(saveData).toHaveBeenCalledTimes(1);
});

it('does not lose reconnect after the history step failed while other work is pending',async()=>{
  const pending=Promise.withResolvers();
  readWeights.mockReturnValueOnce(pending.promise);
  navigator.onLine=false;
  readData.mockResolvedValueOnce(offline);
  const first=sync.syncAll();
  await vi.advanceTimersByTimeAsync(0);
  expect(status()).toBe('Waiting to sync');
  reconnect();
  reconnect();
  pending.resolve({data:[]});
  await first;
  await vi.advanceTimersByTimeAsync(1000);
  expect(status()).toBe('Synced');
  expect(saveData).toHaveBeenCalledTimes(1);
});

it('re-reads after a lost response and recognizes an already saved workout without inserting twice',async()=>{
  saveData.mockImplementationOnce(async row=>{ remote=structuredClone(row);return offline; });
  phone.saveLogs();
  await vi.advanceTimersByTimeAsync(1000);
  expect(status()).toBe('Waiting to sync');
  expect(sync.account.statusArea).toBe('data');
  // A phone can keep a Wi-Fi connection while its internet drops briefly.
  await vi.advanceTimersByTimeAsync(9000);
  expect(status()).toBe('Synced');
  expect(sync.account.statusTone).toBe('ok');
  expect(remote.logs[date]).toMatchObject([workout]);
  expect(saveData).toHaveBeenCalledTimes(1);
});

it('waits offline, then sends the latest local edit once on reconnect',async()=>{
  navigator.onLine=false;
  readData.mockResolvedValueOnce(offline);
  phone.saveLogs();
  await vi.advanceTimersByTimeAsync(60000);
  expect(readData).toHaveBeenCalledTimes(1);
  phone.state.logs[date][0].exercises[0].sets[0].w='180';
  phone.saveLogs();
  reconnect();
  await vi.advanceTimersByTimeAsync(9000);
  expect(remote.logs[date][0].exercises[0].sets[0].w).toBe('180');
  expect(saveData).toHaveBeenCalledTimes(1);
});

it('retries an interrupted plan edit on reconnect even while full sync is pending',async()=>{
  const pending=Promise.withResolvers();
  phone.state.workouts.Push=[{name:'Leg Press',sets:2,target:'8'}];
  phone.savePlan();
  readWeights.mockReturnValueOnce(pending.promise);
  readPlan.mockResolvedValueOnce(offline);
  const first=sync.syncAll();
  await vi.advanceTimersByTimeAsync(0);
  expect(savePlan).not.toHaveBeenCalled();
  reconnect();
  pending.resolve({data:[]});
  await first;
  await vi.advanceTimersByTimeAsync(1000);
  expect(savePlan).toHaveBeenCalledTimes(1);
  expect(savePlan.mock.calls[0][0].plan.workouts.Push[0].sets).toBe(2);
});

it('backs off after transient errors, stops after four retries and resumes when the phone wakes',async()=>{
  readData.mockResolvedValue(offline);
  await sync.syncAll();
  await vi.advanceTimersByTimeAsync(200000);
  expect(readData).toHaveBeenCalledTimes(5);
  readData.mockResolvedValue({data:null});
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(10);
  expect(status()).toBe('Synced');
  expect(saveData).toHaveBeenCalledTimes(1);
});

it('does not send a late retry after a different owner takes over',async()=>{
  readData.mockResolvedValueOnce(offline);
  phone.saveLogs();
  await vi.advanceTimersByTimeAsync(1000);
  sync.stopSyncs();
  sync.account.user={id:'someone-else'};
  await vi.advanceTimersByTimeAsync(60000);
  expect(readData).toHaveBeenCalledTimes(1);
  expect(saveData).not.toHaveBeenCalled();
});

it('does not retry a rejected payload automatically',async()=>{
  saveData.mockResolvedValue({error:{code:'23514',message:'Invalid warm-up set'}});
  phone.saveLogs();
  await vi.advanceTimersByTimeAsync(120000);
  expect(saveData).toHaveBeenCalledTimes(1);
  expect(status()).toBe('Waiting to sync');
  expect(sync.account.statusTone).toBe('error');
});

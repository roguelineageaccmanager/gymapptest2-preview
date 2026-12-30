import {afterEach, beforeEach, expect, it, vi} from 'vitest';

const user = {id:'workout-owner'};
const date = '2026-03-04';
const workout = {
  day:'Push',id:'completed',time:date+'T12:00:00Z',
  exercises:[{name:'Leg Press',sets:[{w:'160',r:'8',done:true}]}],
};
const offline = {error:{message:'TypeError: Failed to fetch (offline)',code:''}};
let sync, phone, remote, readData, saveData, readWeights, readPlan, savePlan;
let readDiary, saveDiary;
const diaryKey = 'gymTrackerPreview:dietDiary:' + user.id;
const meal = [{id:'test-meal', portions:1}];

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
  readDiary = vi.fn(async () => ({data:null}));
  saveDiary = vi.fn(async () => ({data:1}));
  saveData = vi.fn(async row => { remote=structuredClone(row); return {}; });
  const supabase = {
    rpc:saveDiary,
    auth:{onAuthStateChange:vi.fn(), getSession:async()=>({data:{session:{user}}})},
    from(table) {
      return {
        select(){return this;}, eq(){return this;}, order(){return this;},
        single:async()=>({data:{share_scores:false}}),
        delete:()=>({eq:async()=>({})}),
        maybeSingle:table==='private_food_diaries' ? readDiary : table==='workout_data' ? readData : readPlan,
        limit:readWeights,
        insert:table==='workout_data' ? saveData : savePlan,
      };
    },
  };
  vi.doMock('../../js/cloud/client.js',()=>({
    supabase,isMissingSchema:()=>false,errorText:e=>e.message,requestAccountPreferences:async()=>({}),
  }));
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

it('coalesces repeated reconnects after a failed diary read while weights are pending',async()=>{
  localStorage.setItem(diaryKey,JSON.stringify(meal));
  const weights=Promise.withResolvers();
  readWeights.mockReturnValueOnce(weights.promise);
  readDiary.mockResolvedValueOnce(offline);
  navigator.onLine=false;
  const first=sync.syncAll();
  await vi.advanceTimersByTimeAsync(1);
  expect(readDiary).toHaveBeenCalledOnce();
  expect(sync.account.statusArea).toBe('food');
  reconnect();
  reconnect();
  weights.resolve({data:[]});
  await first;
  await vi.advanceTimersByTimeAsync(10000);
  expect(sync.account.statusTone).toBe('ok');
  expect(sync.account.status).toBe('Diary synced.');
  expect(readDiary).toHaveBeenCalledTimes(2);
  expect(saveDiary).toHaveBeenCalledOnce();
  expect(saveDiary).toHaveBeenCalledWith('save_private_food_diary',expect.objectContaining({
    expected_user:user.id,next_diary:{'':meal},
  }));
  expect(JSON.parse(localStorage.getItem(diaryKey))).toEqual(meal);
});

it('settles a failed backup, keeps later edits and cancels the scheduled retry on manual success',async()=>{
  localStorage.setItem(diaryKey,JSON.stringify(meal));
  readDiary.mockResolvedValueOnce({status:503,error:{message:'Service unavailable'}});
  expect(await sync.syncAll()).toBe(false);
  expect(sync.account.statusTone).toBe('error');
  expect(sync.account.statusArea).toBe('food');
  const edited=[{...meal[0],portions:2}];
  localStorage.setItem(diaryKey,JSON.stringify(edited));
  expect(await sync.retryFoodBackup()).toBe(true);
  expect(sync.account.statusTone).toBe('ok');
  expect(sync.account.lastSync).toBe(0);
  await vi.advanceTimersByTimeAsync(6000);
  expect(readDiary).toHaveBeenCalledTimes(2);
  expect(saveDiary.mock.calls[0][1].next_diary['']).toEqual(edited);
});

it('does not let a successful meal retry hide another failure or retry a permission error',async()=>{
  localStorage.setItem(diaryKey,JSON.stringify(meal));
  readDiary.mockResolvedValueOnce({status:403,error:{message:'Permission denied'}});
  readData.mockResolvedValueOnce({error:{code:'23514',message:'Rejected workout'}});
  expect(await sync.syncAll()).toBe(false);
  await vi.advanceTimersByTimeAsync(60000);
  expect(readDiary).toHaveBeenCalledOnce();
  expect(await sync.retryFoodBackup()).toBe(true);
  expect(sync.account.statusArea).toBe('data');
  expect(sync.account.statusTone).toBe('error');
  expect(sync.account.status).toContain('Rejected workout');
});

it('never retries a previous owner’s diary or weigh-ins',async()=>{
  localStorage.setItem(diaryKey,JSON.stringify(meal));
  readDiary.mockResolvedValueOnce(offline);
  readWeights.mockResolvedValueOnce(offline);
  expect(await sync.syncAll()).toBe(false);
  sync.stopSyncs();
  sync.account.user={id:'someone-else'};
  await vi.advanceTimersByTimeAsync(60000);
  expect(readDiary).toHaveBeenCalledOnce();
  expect(readWeights).toHaveBeenCalledOnce();
  expect(saveDiary).not.toHaveBeenCalled();
});

it('does not block an empty diary and retries an interrupted weight read once',async()=>{
  readDiary.mockResolvedValueOnce(offline);
  readWeights.mockResolvedValueOnce(offline);
  expect(await sync.syncAll()).toBe(false);
  expect(sync.account.statusArea).toBe('weights');
  await vi.advanceTimersByTimeAsync(6000);
  expect(readDiary).toHaveBeenCalledOnce();
  expect(readWeights).toHaveBeenCalledTimes(2);
  expect(sync.account.statusTone).toBe('ok');
});

it('finishes an incomplete diary status after the next local edit syncs',async()=>{
  localStorage.setItem(diaryKey,JSON.stringify(meal));
  const pending=Promise.withResolvers();
  saveDiary.mockReturnValueOnce(pending.promise);
  const first=sync.syncAll();
  await vi.advanceTimersByTimeAsync(1);
  const edited=[{...meal[0],portions:3}];
  localStorage.setItem(diaryKey,JSON.stringify(edited));
  window.dispatchEvent(new CustomEvent('gym:food-local-change',{detail:{key:'dietDiary:'+user.id}}));
  pending.resolve({data:1});
  expect(await first).toBe(false);
  expect(sync.account.status).toBe('Diary changes waiting to sync.');
  readDiary.mockResolvedValue({data:{revision:1,diary:{'':meal}}});
  saveDiary.mockResolvedValue({data:2});
  await vi.advanceTimersByTimeAsync(1000);
  expect(sync.account.statusTone).toBe('ok');
  expect(saveDiary.mock.lastCall[1].next_diary['']).toEqual(edited);
});

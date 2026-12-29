import {afterEach, describe, expect, it, vi} from 'vitest';
import {leaderboardStats, mergeLogs, sanitizeLogs} from '../../js/domain/logs.js';
import {strengthStats} from '../../js/domain/ranks.js';
import {sharedRankSnapshot, sharedRankStats} from '../../js/domain/shared-ranks.js';
import {weeklyVolume} from '../../js/domain/stats-insights.js';

const day = '2026-03-04';
const set = (r = 8, done = true, w = 15) => ({r:String(r), w:String(w), done});
const exercise = (name, sets, extra) => ({name, sets, ...extra});
const session = (id, exercises, hour = 12) => ({day:'Workout', id, time:day+'T'+hour+':00:00Z', duration:600, exercises});
const plank = exercise('Plank',[set(30,true,'')],{target:'30 s'});

it('counts saved working rounds like Stats, including time and bodyweight but excluding warm-ups and incomplete pairs', () => {
  const side = (arm, attachment = 'handle') => ({...set(),setup:{attachment,unilateral:true,side:arm}});
  const logs = sanitizeLogs({[day]:[
    session('one',[
      exercise('Barbell Bench Press',[set(),set(9,false),set(0),set('')],{warmups:[set(),set()]}),
      exercise('Flat Dumbbell Bench Press',[set(),set(),set(),set(8,false),set(8,false),set()],{unilateral:true}),
      exercise('Cable Curl',[side('L'),side('R'),side('L'),side('R','cuff'),{...set(),setup:{attachment:'bar',unilateral:false}}]),
    ]),
    session('two',[plank,exercise('Pull-Up',[set(10,true,'')]),exercise('Resistance Band Curl',[set(12,true,'')])],14),
  ],'2026-03-05':[session('later',[plank])]});
  const totals = leaderboardStats(logs, day);
  expect(totals).toMatchObject({workouts_count:2,sets_count:7,total_seconds:1200});
  expect(weeklyVolume(logs,day).at(-1).sets).toBe(totals.sets_count);
  expect(leaderboardStats(logs,'2026-03-05').sets_count).toBe(8);
});

it('recounts corrected and deleted workouts across devices without incrementing on retries', () => {
  const remote = {[day]:[session('one',[plank]),session('two',[plank])]};
  const edits = {[day]:[session('one',[exercise('Barbell Bench Press',[set(),set(),set()])],14)]};
  const merged = mergeLogs(remote,edits);
  expect(leaderboardStats(merged,day).sets_count).toBe(4);
  expect(leaderboardStats(mergeLogs(merged,edits),day).sets_count).toBe(4);
  const removed = mergeLogs(merged,remote,{deleted:['one']});
  expect(leaderboardStats(removed,day).sets_count).toBe(1);
  expect(leaderboardStats(mergeLogs(removed,{}, {deleted:['two']}),day).sets_count).toBe(0);
});

it('shares only a total for unranked work, regardless of the visible strength filters', () => {
  const logs = {[day]:[session('one',[{...plank,note:'private note'}])]};
  const strength = strengthStats(logs,[],null,day,null,['Plank']);
  const snapshot = sharedRankSnapshot(strength,leaderboardStats(logs,day).sets_count);
  expect(snapshot).toMatchObject({version:1,sets_count:1,exercises:[]});
  expect(JSON.stringify(snapshot)).not.toContain('private note');
  expect(sharedRankStats(snapshot).ranked).toBe(0);
  expect(sharedRankSnapshot(strength,0).sets_count).toBe(0);
  expect(sharedRankSnapshot(strength,NaN)).not.toHaveProperty('sets_count');
});

// Drive real sync, history and storage events against local Supabase test doubles.
describe('score publishing', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('../../js/cloud/client.js');
    vi.doUnmock('../../js/cloud/food-diary.js');
    vi.resetModules();
  });

  async function phone({share = true} = {}) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026,2,4,16));
    const storage = new Map();
    vi.stubGlobal('localStorage',{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v),removeItem:key=>storage.delete(key)});
    vi.stubGlobal('location',{search:''});
    vi.stubGlobal('window',new EventTarget());
    vi.stubGlobal('document',new EventTarget());
    const user = {id:'test-id'};
    const reads = vi.fn();
    const profile = vi.fn(async () => ({data:{share_scores:share}}));
    const upload = vi.fn(async () => ({}));
    const save = vi.fn(async () => ({}));
    const remove = vi.fn(async () => ({}));
    const supabase = {
      auth:{onAuthStateChange:vi.fn(),getSession:async()=>({data:{session:{user}}})},
      from(table) {
        if (table === 'leaderboard_stats') return {upsert:upload,delete:()=>({eq:remove})};
        return {
          select(cols){reads(table,cols);return this;}, eq(){return this;}, order(){return this;},
          single:profile,
          maybeSingle:async()=>({data:null}), limit:async()=>({data:[]}),
          insert:table === 'workout_data' ? save : async()=>({}),
        };
      },
    };
    vi.doMock('../../js/cloud/client.js',()=>({
      supabase, isMissingSchema:()=>false, errorText:error=>error.message, requestAccountPreferences:async()=>({}),
    }));
    vi.doMock('../../js/cloud/food-diary.js',()=>({syncFoodDiary:async()=>true}));
    const {account,initAccount,syncAll,stopSyncs,refreshCalendarData} = await import('../../js/cloud/sync.js');
    const {state,saveLogs} = await import('../../js/state.js');
    initAccount({calendarVisible:()=>true});
    Object.assign(account,{user,ready:true});
    state.settings.shareScores = share;
    state.logs = {[day]:[session('initial',[plank])]};
    return {account,save,upload,remove,syncAll,stopSyncs,state,saveLogs,reads,profile,refreshCalendarData};
  }

  it('shares a full resume sync with Today and avoids redundant probes and pending saves', async () => {
    const {reads,syncAll,refreshCalendarData,upload} = await phone();
    vi.stubGlobal('navigator',{onLine:true});
    window.dispatchEvent(new CustomEvent('gym:plan-changed'));
    document.dispatchEvent(new Event('visibilitychange'));
    const full = syncAll();
    const calendar = refreshCalendarData();
    await Promise.all([full,calendar]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(reads.mock.calls.filter(([table])=>table==='workout_plans')).toHaveLength(1);
    expect(reads.mock.calls.filter(([table])=>table==='workout_data')).toHaveLength(1);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('resumes with a calendar read after a short absence, without syncing offline or re-reading recent results', async () => {
    const {reads,syncAll} = await phone();
    await syncAll();
    reads.mockClear();
    const resume = async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
    };
    vi.stubGlobal('navigator',{onLine:true});
    await resume();
    expect(reads).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(6000);
    vi.stubGlobal('navigator',{onLine:false});
    await resume();
    expect(reads).not.toHaveBeenCalled();
    vi.stubGlobal('navigator',{onLine:true});
    await resume();
    expect(reads.mock.calls.map(([table])=>table)).toEqual(['workout_plans','workout_data']);
  });

  it('never retries a persistently rejected sharing write on a timer', async () => {
    const {profile,upload,syncAll,account} = await phone();
    upload.mockResolvedValue({error:{code:'23514',message:'Score sharing is disabled in Settings.'}});
    const synced = await syncAll();
    await vi.advanceTimersByTimeAsync(5000);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(profile).toHaveBeenCalledTimes(2);
    expect(synced).toBe(false);
    expect(account.statusArea).toBe('scores');
  });

  it('checks a concurrent opt-out once and removes the old published score', async () => {
    const {profile,upload,syncAll,remove} = await phone();
    upload.mockImplementationOnce(async()=>{
      profile.mockResolvedValue({data:{share_scores:false}});
      return {error:{code:'23514',message:'Score sharing is disabled in Settings.'}};
    });
    expect(await syncAll()).toBe(true);
    expect(remove).toHaveBeenCalledWith('user_id','test-id');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('uploads the aggregate inside rank_details only, with one publication after a manual sync', async () => {
    const {syncAll,account,upload} = await phone();
    const result = await syncAll();
    expect(result,account.status).toBe(true);
    await vi.advanceTimersByTimeAsync(1500);
    expect(upload).toHaveBeenCalledTimes(1);
    const [row] = upload.mock.calls[0];
    expect(row).toMatchObject({workouts_count:1,rank_details:{sets_count:1}});
    expect(row).not.toHaveProperty('sets_count');
  });

  it('waits for edits made during an upload to reach history before advertising their total', async () => {
    const {save,state,saveLogs,upload,syncAll,account} = await phone();
    save.mockImplementationOnce(async()=>{
      state.logs[day].push(session('second',[plank],15));
      saveLogs();
      return {};
    });
    const result = await syncAll();
    expect(result,account.status).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0][0].rank_details.sets_count).toBe(2);
    expect(upload.mock.invocationCallOrder[0]).toBeGreaterThan(save.mock.invocationCallOrder[1]);
  });

  it.each([true,false])('keeps a queued workout after a slow failed save, second save succeeds=%s', async succeeds => {
    const {save,state,saveLogs,upload,syncAll,account} = await phone();
    const first = Promise.withResolvers();
    save.mockReturnValueOnce(first.promise);
    const syncing = syncAll();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    state.logs[day].push(session('second',[plank],15));
    saveLogs();
    // The edit's debounce expires while the first upload is still pending.
    await vi.advanceTimersByTimeAsync(1200);
    expect(save).toHaveBeenCalledTimes(1);
    const offline = {error:{message:'Offline'}};
    if (!succeeds) save.mockResolvedValue(offline);
    first.resolve(offline);
    expect(await syncing).toBe(succeeds);
    await vi.advanceTimersByTimeAsync(4000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls.map(([row])=>row.rank_details.sets_count)).toEqual(succeeds ? [2] : []);
    if (!succeeds) expect(account.statusArea).toBe('data');
  });

  it('honors disabled sharing and never sends scores', async () => {
    const {remove,upload,syncAll} = await phone({share:false});
    expect(await syncAll()).toBe(true);
    expect(remove).toHaveBeenCalledWith('user_id','test-id');
    expect(upload).not.toHaveBeenCalled();
  });

  it('only publishes a changed count once the failed save is retried successfully', async () => {
    const {save,state,saveLogs,upload,syncAll,account} = await phone();
    expect(await syncAll()).toBe(true);
    state.logs[day].push(session('second',[plank],15));
    save.mockResolvedValueOnce({error:{message:'Offline'}});
    saveLogs();
    window.dispatchEvent(new CustomEvent('gym:day-changed'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(account.statusArea).toBe('data');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(await syncAll()).toBe(true);
    expect(upload.mock.calls.map(([row])=>row.rank_details.sets_count)).toEqual([1,2]);
    state.logs[day].pop();
    saveLogs();
    await vi.advanceTimersByTimeAsync(2000);
    expect(upload.mock.calls.map(([row])=>row.rank_details.sets_count)).toEqual([1,2,1]);
  });

  it('reports a rejected score once instead of scheduling an endless retry', async () => {
    const {upload,syncAll,account} = await phone();
    upload.mockResolvedValue({error:{code:'23514',message:'Leaderboard constraint failed'}});
    expect(await syncAll()).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(account.statusArea).toBe('scores');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('keeps older schemas usable, but never retries a retired account', async () => {
    const {upload,syncAll,stopSyncs} = await phone();
    const missing = {error:{code:'PGRST204'}};
    upload.mockResolvedValueOnce(missing);
    expect(await syncAll()).toBe(true);
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1][0]).not.toHaveProperty('rank_details');
    upload.mockImplementationOnce(async()=>{stopSyncs();return missing;});
    expect(await syncAll()).toBe(false);
    expect(upload).toHaveBeenCalledTimes(3);
  });
});

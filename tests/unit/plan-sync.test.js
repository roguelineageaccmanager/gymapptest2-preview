import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {mergePlans, planHashes, sanitizeWorkouts} from '../../js/domain/plan.js';
import {combinePlanLoss, prunePlanLoss} from '../../js/domain/plan-safety.js';

const user = {id:'owner'};
let phone, sync, remote, writes, firstWrite;

// Hold the first plan update open so a real save can arrive before acknowledgement.
async function updatePlan(row, revision) {
  if (remote.updated_at !== revision) return {data:[]};
  writes.push(row.plan);
  if (writes.length === 1) await firstWrite.promise;
  const {_lossApproval, ...plan} = row.plan;
  const approvals = combinePlanLoss(remote.approved_removals, _lossApproval?.losses);
  remote = {plan, approved_removals:prunePlanLoss(approvals, plan), updated_at:new Date(Date.now() + writes.length).toISOString()};
  return {data:[{user_id:user.id}]};
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 4, 16));
  const storage = new Map();
  vi.stubGlobal('localStorage', {getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)});
  vi.stubGlobal('location', {search:''});
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
  writes = [];
  firstWrite = Promise.withResolvers();
  const supabase = {
    auth:{onAuthStateChange:vi.fn()},
    from(table) {
      if (table !== 'workout_plans') throw new Error('Unexpected table: ' + table);
      let row, revision;
      return {
        select() { return row ? updatePlan(row, revision) : this; },
        eq(field, value) { if (field === 'updated_at') revision = value; return this; },
        maybeSingle:async () => ({data:structuredClone(remote)}),
        update(value) { row = structuredClone(value); return this; },
      };
    },
  };
  vi.doMock('../../js/cloud/client.js', () => ({supabase, errorText:error=>error.message}));
  vi.doMock('../../js/cloud/food-diary.js', () => ({}));
  sync = await import('../../js/cloud/sync.js');
  phone = await import('../../js/state.js');
  sync.initAccount();
  Object.assign(sync.account, {user, ready:true});
  phone.state.sync.accountId = user.id;
  phone.state.workouts = sanitizeWorkouts({
    Pull:[{name:'Barbell Row', sets:3}], Push:[{name:'Bench Press', sets:3}],
    Legs:[{name:'Leg Press'}], Arms:[{name:'EZ-Bar Curl'}],
  });
  phone.savePlan();
  phone.setPlanBase(planHashes(phone.localPlan()));
  const plan = mergePlans(null, phone.localPlan());
  // Only the other phone changed Pull. It wins even if its clock is slow.
  plan.workouts.Pull[0].sets = 5;
  plan.itemUpdatedAt.workouts.Pull = Date.now() - 60000;
  remote = {plan, updated_at:new Date().toISOString()};
});

afterEach(() => {
  firstWrite.resolve();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('../../js/cloud/client.js');
  vi.doUnmock('../../js/cloud/food-diary.js');
  vi.resetModules();
});

it.each([[6, 800], [3, 0]])('keeps remote edits when Push changes from 3 to 4, then to %i with %i ms left on upload', async (sets, remaining) => {
  phone.state.workouts.Push[0].sets = 4;
  phone.savePlan();
  await vi.advanceTimersByTimeAsync(800);
  expect(writes[0].workouts).toMatchObject({Pull:[{sets:5}], Push:[{sets:4}]});
  phone.state.workouts.Push[0].sets = sets;
  phone.savePlan();
  await vi.advanceTimersByTimeAsync(remaining);
  firstWrite.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(writes).toHaveLength(2);
  expect(remote.plan.workouts).toMatchObject({Pull:[{sets:5}], Push:[{sets}]});
  expect(phone.state.workouts).toEqual(remote.plan.workouts);
  expect(phone.planBase()).toEqual(planHashes(remote.plan));
});

it('preserves both removal approvals when a second routine is deleted during upload', async () => {
  phone.deleteWorkout('Legs');
  await vi.advanceTimersByTimeAsync(800);
  expect(writes[0]._lossApproval.losses.routines).toEqual(['Legs']);
  phone.deleteWorkout('Arms');
  firstWrite.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(writes[1]._lossApproval.losses.routines).toEqual(['Arms']);
  expect(remote.approved_removals.routines).toEqual(['Legs', 'Arms']);
  expect(Object.keys(remote.plan.workouts)).toEqual(['Pull', 'Push']);
  expect(phone.state.workouts).toEqual(remote.plan.workouts);
  expect(phone.planRemovalIntent()).toBeNull();
});

it('applies an approved deletion from the other phone without uploading the stale routine again', async () => {
  delete remote.plan.workouts.Legs;
  remote.plan.workoutOrder = Object.keys(remote.plan.workouts);
  remote.plan.deletedWorkouts = ['Legs'];
  remote.approved_removals = {routines:['Legs']};
  phone.state.workouts.Push[0].sets = 4;
  phone.savePlan();
  await vi.advanceTimersByTimeAsync(800);
  expect(writes[0].workouts.Legs).toBeUndefined();
  // A second save of the same values still invalidates the first response.
  phone.savePlan();
  firstWrite.resolve();
  await vi.advanceTimersByTimeAsync(800);
  expect(writes).toHaveLength(1);
  expect(phone.state.workouts).toEqual(remote.plan.workouts);
  expect(phone.localPlan().deletedWorkouts).toEqual(['Legs']);
  expect(phone.planBase()).toEqual(planHashes(remote.plan));
});

it('does not acknowledge an old upload or clear a pending removal after sync is stopped', async () => {
  const base = phone.planBase();
  phone.deleteWorkout('Legs');
  await vi.advanceTimersByTimeAsync(800);
  const pending = phone.planRemovalIntent();
  sync.stopSyncs();
  firstWrite.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(writes).toHaveLength(1);
  expect(phone.planBase()).toEqual(base);
  expect(phone.planRemovalIntent()).toEqual(pending);
  expect(phone.state.workouts.Pull[0].sets).toBe(3);
});

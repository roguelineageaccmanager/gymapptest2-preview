import { expect, test } from 'vitest';
import { addDays, ymd } from '../../js/core/dates.js';
import { weeklyMuscleSets } from '../../js/domain/plan.js';
import { trainingInsights } from '../../js/domain/stats-insights.js';

const row = {done:true, r:8};
const lift = (name, count = 1) => ({name, sets:Array(count).fill(row)});
const session = (...exercises) => ({day:'Workout', exercises});
const bench = count => session(lift('Barbell Bench Press',count));
const end = '2027-01-06'; // Wednesday

test.each([4,8,12])('%i Monday weeks cross the year and match the earlier window through Wednesday', weeks => {
  const first = addDays(new Date(2027,0,4),-7*(weeks-1));
  const logs = {
    [ymd(addDays(first,-7*weeks-1))]:[bench(99)],
    [ymd(addDays(first,-7*weeks))]:[bench(3)],
    [ymd(addDays(first,-5))]:[bench(2)],
    [ymd(addDays(first,-4))]:[bench(99)], // later weekday than the current cutoff
    [ymd(first)]:[bench(1),bench(2)],
    '2026-12-31':[bench(4)], '2027-01-03':[bench(1)], [end]:[bench(3)], '2027-01-07':[bench(99)],
  };
  const report = trainingInsights({logs},weeks,end);
  expect(report).toMatchObject({sets:11,previous:5,previousStart:ymd(addDays(first,-7*weeks)),previousEnd:ymd(addDays(first,-5))});
  expect(report.buckets).toHaveLength(weeks);
  expect(report.buckets.at(-1)).toEqual({start:'2027-01-04',end});
  expect(report.muscles[0].weekly).toEqual([3,...Array(weeks-3).fill(0),5,3]);
});

test('Sunday includes full weeks, leap day and the preceding Sunday', () => {
  const report = trainingInsights({logs:{
    '2024-02-25':[bench(1)],'2024-02-29':[bench(2)],'2024-03-24':[bench(4)],
  }},4,'2024-03-24');
  expect(report).toMatchObject({sets:6,previous:1,previousEnd:'2024-02-25'});
  expect(report.muscles[0].weekly).toEqual([2,0,0,4]);
});

test('mixed setups keep pairs together and exclude warmups, single sides and invalid reps', () => {
  const side = (attachment, side) => ({...row,setup:{unilateral:true,attachment,side}});
  const exercise = {name:'Cable Curl',warmups:[row,row],sets:[
    side('handle','L'),side('handle','R'), side('handle','L'),side('rope','R'),
    {...row,setup:{unilateral:false,attachment:'rope'}}, {...row,r:0}, {...row,done:false},
  ]};
  const report = trainingInsights({logs:{[end]:[session(exercise,{...lift('Plank'),target:'30 s'})]}},4,end);
  expect(report.sets).toBe(3);
  expect(report.muscles).toMatchObject([{name:'Biceps',sets:2,exercises:[{sets:2}]},{name:'Abs',sets:1}]);
});

test('hiding a legacy single-arm variant removes only its runs from a mixed entry', () => {
  const exercise = {name:'Cable Curl',sets:[
    {...row,setup:{unilateral:true,side:'L'}},{...row,setup:{unilateral:true,side:'R'}},
    {...row,setup:{unilateral:false}},
  ]};
  const logs = {[end]:[session(exercise)]};
  expect(trainingInsights({logs},4,end).sets).toBe(2);
  const settings = {hiddenStatsExercises:['Single-Arm Cable Curl']};
  expect(trainingInsights({logs,settings},4,end).sets).toBe(1);
});

test('a multi-region lift credits the same muscles as Plan without inflating the total', () => {
  const report = trainingInsights({logs:{[end]:[session(lift('Barbell Row',3))]}},4,end);
  const planned = weeklyMuscleSets({Pull:[{name:'Barbell Row',sets:3}]},['Pull']).filter(m => m.sets);
  expect(planned).toHaveLength(2);
  expect(report.sets).toBe(3);
  for (const {muscle,sets} of planned) expect(report.muscles.find(g=>g.name===muscle)?.sets).toBe(sets);
});

test('uses saved categories and canonical aliases, preserves unknown history and respects hidden exercises', () => {
  const logs = {[end]:[session(lift('Recline Curls'),lift('Incline Dumbbell Curl',2),lift('Old movement'),
    {...lift('Custom exercise'),cat:'abs'},lift('Custom squat',2),lift('Standing Calf Raises',4))]};
  const workouts = {Workout:[{name:'Custom exercise',cat:'back',sets:99},{name:'Custom squat',cat:'quads',sets:99}]};
  const report = trainingInsights({logs,workouts,settings:{hiddenStatsExercises:['Standing Calf Raise']}},4,end);
  expect(report.sets).toBe(7);
  expect(report.muscles).toMatchObject([
    {name:'Biceps',sets:3,exercises:[{name:'Incline Dumbbell Curl',sets:3}]},
    {name:'Quads',sets:2},{name:'Abs',sets:1},{name:'Other',exercises:[{name:'Old movement'}]},
  ]);
  expect(report.muscles[0].exercises).toHaveLength(1);
});

test('edits, deletions and prior-only muscle groups recompute without mutating logs', () => {
  const logs = {'2026-12-01':[bench(2)],[end]:[bench(4)]};
  const report = () => trainingInsights({logs},4,end);
  expect(report().muscles[0]).toMatchObject({sets:4,previous:2});
  logs[end][0].exercises[0].sets[0] = {...row,done:false};
  expect(report().sets).toBe(3);
  delete logs[end];
  expect(report().muscles[0]).toMatchObject({sets:0,previous:2,weekly:[0,0,0,0]});
  delete logs['2026-12-01'];
  expect(report()).toMatchObject({sets:0,previous:0,muscles:[]});
});

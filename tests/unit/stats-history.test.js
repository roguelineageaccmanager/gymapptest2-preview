import { expect, test } from 'vitest';
import { addDays, ymd } from '../../js/core/dates.js';
import { chartSample, inPeriod, exerciseSeries } from '../../js/domain/stats-insights.js';

const row = (w,r = 8,done = true) => ({ w,r,done });
const bench = {name:'Barbell Bench Press',target:'8',unilateral:false};
const session = (...exercises) => ({day:'Workout', exercises});
const end = '2026-03-30';
const latestSeries = (exercises, visible = exercises) =>
  exerciseSeries({[end]:[session(...exercises)]},visible,end);

test('working sets retain the reps achieved at the daily top load, including same-day sessions', () => {
  const logs = {
    '2026-03-29':[session({...bench,sets:[row(50,9)]})],
    [end]:[session({...bench,warmups:[row(90)],sets:[row(60,4),row(100,9,false),row(50,12)]}),
      session({...bench,sets:[row(60,7),row(85,0)]})],
    '2026-03-31':[session({...bench,sets:[row(100)]})],
  };
  expect(exerciseSeries(logs,[bench],end)[0].points).toMatchObject([
    {date:'2026-03-29',w:50,reps:9},{date:end,w:60,reps:7},
  ]);
  expect(exerciseSeries(logs,[],end)).toEqual([]);
});

test('rejects unknown setups and separates grips and straps even within one session', () => {
  const name = 'Assisted Pull-Up';
  const base = {name,unilateral:false,bodyWeightKg:80,sets:[row(20)]};
  const lifts = [{...base,grip:'overhand'},{...base,grip:'underhand'}];
  const runs = [{...base,sets:[{...row(20),setup:{grip:'overhand'}},{...row(15),setup:{grip:'underhand'}}]},
    {...bench,sets:[{...row(50),setup:{straps:true}},{...row(65),setup:{straps:false}}]}];
  const series = latestSeries([...runs,{...base,sets:[row(10)]}],[...lifts,bench,base]);
  expect(series.map(group => group.points[0].w).sort()).toEqual([50,60,65,65,70]);
  expect(series.filter(group=>group.metric==='effective').map(group=>[group.rule.grip,group.points[0].w]))
    .toEqual([['overhand',60],['underhand',65],['',70]]);
  expect(latestSeries([{...lifts[0],bodyWeightKg:undefined}])).toEqual([]);
  expect(latestSeries([{...base,grip:'invalid'}])).toEqual([]);
  expect(latestSeries([base],lifts)).toEqual([]);
});

test('timed, loaded, and bodyweight series do not share measurements', () => {
  const base = {name:'Plank',unilateral:false};
  const series = latestSeries([
    {...base,target:'30 s',sets:[row(0,30),row(5,22),row(0,35)]},
    {...base,target:'8 reps',sets:[row(0,10),row(8,6)]},
  ]);
  expect(series.map(s=>[s.metric,s.atKg,s.points[0].w])).toEqual([
    ['seconds',0,35],['seconds',5,22],['reps',undefined,10],['weight',undefined,8],
  ]);
});

test('only comparable finished pairs are included, using reps completed on both sides', () => {
  const lift = {name:'Incline Dumbbell Press',unilateral:true,sets:[
    row(40),row(45),row(25,11),row(25,8),row(50),row(50,7,false),row(60),
  ]};
  const [paired] = latestSeries([lift]);
  expect(paired.points).toMatchObject([{w:25,reps:8}]);
  expect(latestSeries([{...lift,sets:[row(20)]}])).toEqual([]);
});

test('local-day ranges include exactly the requested days and exclude future logs', () => {
  const dates = ['2026-02-28','2026-03-01',end,'2026-03-31'].map(date=>({date}));
  expect(inPeriod(dates,30,end)).toEqual(dates.slice(1,3));
  expect(inPeriod(dates,0,end)).toEqual(dates.slice(0,3));
  expect(chartSample([])).toEqual([]);
  expect(chartSample(dates.slice(0,1))).toEqual(dates.slice(0,1));
});

test('long charts bound the number of marks without fabricating or averaging dates', () => {
  const points = Array.from({length:4000},(_,i)=>({date:ymd(addDays(new Date(2014,0,1),i)),w:i%17}));
  points[1400].w = 300;
  points[1401].w = -10;
  const sampled = chartSample(points);
  expect(sampled.length).toBeLessThanOrEqual(66);
  expect(sampled[0]).toBe(points[0]);
  expect(sampled.at(-1)).toBe(points.at(-1));
  expect(sampled).toContain(points[1400]);
  expect(sampled).toContain(points[1401]);
  expect(sampled.every((p,i)=>points.includes(p)&&(!i||p.date>sampled[i-1].date))).toBe(true);
});

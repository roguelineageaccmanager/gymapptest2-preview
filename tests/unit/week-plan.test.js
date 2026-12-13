import { expect, it } from 'vitest';
import { cleanSettings } from '../../js/domain/settings.js';
import { plannedOn, yesterdayChoice } from '../../js/domain/workout-launch.js';
import { cleanWeekPlan, pickWeekDay, renameInWeekPlan, weekPicks, weekSchedule } from '../../js/domain/week-plan.js';

it('keeps a one-week swap separate from the repeating and dated schedules', () => {
  const monday = new Date(2026, 11, 7);
  const next = new Date(2026, 11, 14);
  const workouts = { Legs: [], Lower: [], Push: [] };
  const existing = { on:true, repeats:true, fixed:{3:'Legs',5:'Lower'}, weeks:{'2026-12-07':{3:'Push'}} };
  const swapped = pickWeekDay(pickWeekDay(existing,3,'Lower',monday),5,'Legs',monday);
  expect(weekSchedule(swapped,workouts,monday)).toMatchObject({3:'Lower',5:'Legs'});
  expect(weekSchedule(swapped,workouts,next)).toMatchObject({3:'Legs',5:'Lower'});
  expect(weekPicks({...swapped,repeats:false},monday)).toEqual({3:'Push'});
  expect(weekSchedule(pickWeekDay(swapped,3,null,monday),workouts,monday)[3]).toBeNull();
  const renamed = cleanWeekPlan(renameInWeekPlan(swapped,'Legs','Upper'));
  expect(weekPicks(renamed,monday)[5]).toBe('Upper');
  expect(renamed.fixed[3]).toBe('Upper');
});

it('Freestyle survives preference cleaning and keeps the previous schedule in history', () => {
  const workouts = { Upper:[{name:'Barbell Bench Press'}], Lower:[{name:'Leg Press'}] };
  const weekPlan = {on:true, freestyle:true, repeats:true, fixed:{0:'Upper',1:'Lower'},
    exceptions:{'2026-12-07':{1:'Upper'}}};
  const settings = cleanSettings({weekPlan});
  const now = new Date(2026, 11, 8);
  const schedule = weekSchedule(settings.weekPlan, workouts, now);
  const state = {workouts, schedule, settings, logs:{}, bypass:{},
    scheduleHistory:{'2026-12-07':{schedule:{0:'Upper',1:'Lower'}}, '2026-12-08':{schedule}}};
  expect(Object.values(schedule)).toEqual(Array(7).fill(null));
  expect(plannedOn(state, '2026-12-07', '2026-12-08')).toBe('Upper');
  expect(plannedOn(state, '2026-12-08', '2026-12-08')).toBeNull();
  expect(yesterdayChoice(state, '2026-12-08')).toBeNull();
  expect(weekSchedule({...settings.weekPlan, freestyle:false}, workouts, now))
    .toMatchObject({0:'Upper',1:'Upper'});
});

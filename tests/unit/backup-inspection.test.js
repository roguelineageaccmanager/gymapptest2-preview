import {describe, expect, it} from 'vitest';
import {makeBackup} from '../../js/domain/backup.js';
import {inspectWorkoutBackup} from '../../js/domain/backup-inspection.js';

const raw = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, JSON.stringify(v)]));
const backup = obj => makeBackup(k => raw(obj)[k], '5.5.2');
const day = '2026-03-19';
const routine = sets => [{name: 'Bench Press', sets}];
const session = (id, duration = 45) => ({day:'Upper', id, duration, exercises:[]});

describe('Workout backup comparison', () => {
  it('distinguishes different entries at equal counts and keeps the original payload', () => {
    const local = Object.freeze(raw({
      gymLogs:{[day]:[session('edited'), session('removed')]},
      gymCustomWorkouts:{Upper:routine(2), Lower:[]},
      gymPlanSchedule:{0:'Upper',1:'Lower'},
      gymSettings:{restTimers:true,language:'en'},
      bodyWeightLogs:[{date:day,weight:75}],
    }));
    const next = {
      gymLogs:{'2026-02-10':[session('new')], [day]:[session('edited', 90)]},
      gymCustomWorkouts:{Upper:routine(3), Push:[]},
      gymPlanSchedule:{0:'Push',4:'Upper'},
      gymSettings:{language:'en',starBackground:true},
      bodyWeightLogs:[{date:day,weight:74}],
    };
    const result = inspectWorkoutBackup(backup(next), local);
    expect(result).toMatchObject({legacy:false, version:'5.5.2', data:raw(next)});
    expect(result.createdAt).toBeTruthy();
    const {workouts,routines,schedule,weights,settings} = result.groups;
    expect(workouts.ranges).toEqual([[day,day], ['2026-02-10',day]]);
    for (const group of [workouts, routines, schedule]) {
      expect(group).toMatchObject({local:2,backup:2});
      for (const key of ['added','missing','changed']) expect(group[key]).toHaveLength(1);
    }
    expect(routines.missing[0].key).toBe('Lower');
    expect(workouts.changed[0].after.session.duration).toBe(90);
    expect(weights.changed).toEqual([{key:day,before:75,after:74}]);
    expect(settings.same[0].key).toBe('language');
    expect(settings.missing[0].key).toBe('restTimers');
  });

  it('reports absent sections in older backups without inventing timestamps or dropping duplicate sessions', () => {
    const report = inspectWorkoutBackup(JSON.stringify({gymLogs:[{day:'A',date:day},{day:'A',date:day}]}),
      raw({gymCustomWorkouts:{Old:[]},gymPlanSchedule:{0:'Old'},gymSettings:{restTimers:true}}));
    expect(report).toMatchObject({legacy:true,createdAt:null,version:null});
    expect(report.groups.workouts.added).toHaveLength(2);
    for(const key of ['schedule','routines','settings']) expect(report.groups[key].missing).toHaveLength(1);
  });

  it('compares dated and rotating plans, ignoring field order and weigh-in edit stamps', () => {
    const settings = {rotation:{on:true,cycle:['Pull',null]}};
    const local = raw({gymSettings:settings,bodyWeightLogs:[{weight:70,date:day,updatedAt:10}]});
    const same = inspectWorkoutBackup(backup({gymSettings:{rotation:{cycle:['Pull',null],on:true}},
      bodyWeightLogs:[{date:day,weight:70,updatedAt:99}]}),local);
    expect(same.groups.weights.same).toHaveLength(1);
    expect(same.groups.schedule.same).toHaveLength(1);
    const changed = inspectWorkoutBackup(backup({gymSettings:{weekPlan:{on:true,weeks:{'2026-03-16':{1:'Push'}}}}}),local);
    expect(changed.groups.schedule.modes).toEqual(['rotation','weekPlan']);
    expect(changed.groups.schedule.missing[0].key).toBe('rotation');
    expect(changed.groups.schedule.added[0].key).toBe('weekPlan');
  });
});

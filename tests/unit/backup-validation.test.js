import {describe, expect, it} from 'vitest';
import {BACKUP_KEYS, makeBackup, parseBackup, readWorkoutBackup} from '../../js/domain/backup.js';
import {sanitizeLogs, upgradeLastUsed} from '../../js/domain/logs.js';

const session = {day:'Push', exercises:[{name:'Press', sets:[{w:'25',r:8,done:true}]}]};
const legacy = values => JSON.stringify({gymLogs:{}, ...values});
const current = data => JSON.stringify({app:'tracker', data});
const day = '2024-02-29';

describe('workout backup validation before replacement', () => {
  it('reads every stored key verbatim, including an account-switch safety file and untrusted text', () => {
    const plan = {'Push':[{name:'Press',sets:2,note:'<img src=bad>'}]};
    const values = {
      gymLogs:{[day]:[session]}, gymLastUsed:{'Push||Press':{sets:[{w:'15',r:'10'}]}},
      bodyWeightLogs:[{date:day,weight:'72.5'}], gymBypass:{[day]:true},
      gymCustomWorkouts:plan, gymPlanSchedule:{0:'Push',1:null},
      gymPlanScheduleHistory:{'0000-00-00':{at:0,schedule:{0:'Old routine'}}},
      gymDeletedWorkouts:['Old routine'], gymRestoredWorkouts:['Push'], gymPlanUpdatedAt:123,
      gymSettings:{weightStep:0,weekPlan:{on:true,weeks:{[day]:{0:'Push'}}},legacyOption:'unchanged'},
      gymFavoriteGyms:[], gymDeletedSessions:['old'], gymDeletedLogDates:{[day]:123},
      gymBypassState:{[day]:{value:true,updatedAt:2}}, gymLegacyStats:{best_streak:1}, gymPlanItemTimes:{},
    };
    const raw = Object.fromEntries(Object.entries(values).map(([k,v])=>[k,JSON.stringify(v)]));
    raw.gymSidesFrom = day;
    raw.gymRestImage = 'data:image/jpeg;base64,AAAA';
    expect(Object.keys(raw).sort()).toEqual([...BACKUP_KEYS].sort());
    const text = makeBackup(k=>raw[k], 'switch');
    const info = readWorkoutBackup('\uFEFF'+text);
    expect(info).toEqual({data:raw, version:'switch', createdAt:JSON.parse(text).createdAt, legacy:false});
    expect(info.data).toEqual(parseBackup(text));
  });

  it('accepts old flat arrays, localized date keys and missing metadata without inventing fields', () => {
    const rows = [{...session, dateStr:'29.02.2024'}, {...session, time:'2025-03-03T11:00:00Z'}];
    expect(readWorkoutBackup(legacy({gymLogs:rows}))).toEqual({
      data:{gymLogs:JSON.stringify(rows)},version:null,createdAt:null,legacy:true,
    });
    const text = legacy({gymLogs:{'02/29/2024':[session]},gymBypass:'{}',unrelated:'ignored'});
    expect(readWorkoutBackup(text).data).toEqual(parseBackup(text));
    expect(readWorkoutBackup(current({gymSettings:{weightStep:0}})).data).toEqual({gymSettings:'{"weightStep":0}'});
    expect(readWorkoutBackup(makeBackup(()=>null,'5.5.2')).data).toEqual({});
  });

  it('keeps the original workout day after a later edit and supports old last-used keys', () => {
    const text = legacy({
      gymLogs:{'29.02.2024':[{...session,time:'2025-03-03T11:00:00Z'}]},
      gymLastUsed:{'Push||Press':{sets:[{w:'20',r:'10'}]},'Push||Curl':{sets:[{w:'15',r:'8'}]}},
      gymBypass:{'28.02.2024':true},
    });
    const {data} = readWorkoutBackup(text);
    const logs = sanitizeLogs(JSON.parse(data.gymLogs));
    expect(Object.keys(logs)).toEqual([day]);
    expect(upgradeLastUsed(JSON.parse(data.gymLastUsed), logs).lastUsed).toEqual({
      Press:{sets:[{w:'25',r:'8'}]}, Curl:{sets:[{w:'15',r:'8'}]},
    });
    expect(data).not.toHaveProperty('gymSettings');
  });

  it('preserves minimal preferences and the fixed week saved when enabling rotation', () => {
    for (const settings of [{}, {weekPlan:{on:false,fixed:{1:'Push'}},rotation:{on:true,cycle:['Push',null]}}]) {
      expect(readWorkoutBackup(current({gymSettings:settings})).data.gymSettings).toBe(JSON.stringify(settings));
    }
  });

  it('rejects food, malformed headers, broken mirrors and empty lookalikes', () => {
    expect(()=>readWorkoutBackup(JSON.stringify({version:2,owner:'dietDiary:guest',entries:[]}))).toThrow(/food backup/i);
    for (const text of ['oops', 'null', '[]', '{}', current({}), current([]), current({other:1}), current({gymDeletedSessions:['anything']}),
      legacy({app:'tracker',data:null}), legacy({app:'other'}), legacy({version:{}}),
      legacy({createdAt:'2026-02-30T10:00:00Z'}), legacy({app:'tracker',data:{gymLogs:'[]'}})]) {
      expect(()=>readWorkoutBackup(text)).toThrow();
    }
  });

  it('rejects unsafe images, malformed maps and lossy nested records before any replacement', () => {
    for (const bad of [
      {gymLogs:null}, {gymLogs:'null'}, {gymLogs:'{'}, {gymLogs:{[day]:{}}},
      {gymLogs:{'2023-02-29':[session]}}, {gymLogs:[session]}, {gymLogs:{[day]:[null]}},
      {gymLogs:{'2024-02-29oops':[session]}}, {gymLogs:[{...session,date:'broken',time:'2024-02-29T11:00:00Z'}]},
      {gymLogs:{[day]:[{day:'Legs',exercises:[{name:'Squat',sets:[null]}]}]}},
      {gymLastUsed:{Row:{sets:[null]}}}, {gymCustomWorkouts:{Push:[{}, {name:'Press'}]}},
      {gymCustomWorkouts:{Push:[{name:'Press',sets:-3}]}}, {gymPlanSchedule:{7:'Pull'}},
      {gymPlanScheduleHistory:{[day]:{schedule:{0:'Push'}}}}, {gymSidesFrom:'later'},
      {bodyWeightLogs:[{date:day,weight:'30oops'}]}, {bodyWeightLogs:[{date:'2023-02-29',weight:72}]},
      {bodyWeightLogs:[{date:day,weight:55},{date:day,weight:60}]},
      {gymPlanSchedule:{0:'constructor'}}, {gymSettings:{rotation:{cycle:['toString']}}},
      {gymSettings:{weekPlan:{on:true,weeks:{[day]:{0:'__proto__'}}}}},
      {gymSettings:[]}, {gymSettings:{language:{}}}, {gymSettings:{rotation:{cycle:[{}]}}},
      {gymSettings:'{"__proto__":{"bad":true}}'}, {gymSettings:{weekPlan:{weeks:[]}}},
      {gymRestImage:'https://example.invalid/track'}, {gymBypassState:{[day]:{value:'yes'}}},
    ]) expect(()=>readWorkoutBackup(legacy(bad)), JSON.stringify(bad)).toThrow();
  });
});

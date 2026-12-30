import {describe,expect,it} from 'vitest';
import {calendarRecap} from '../../js/domain/calendar.js';

const row = {done:true, w:'20', r:'8'};
const session = {duration:60,day:'Private name',exercises:[
  {name:'Barbell Bench Press', note:'Private note',warmups:[row],sets:[row,{...row,done:false}]},
  {name:'Dumbbell Row',unilateral:true,sets:[row,row,row]},
]};

describe('calendar training recap',()=>{
  it('counts all sessions, distinct days and paired working sets, excluding warm-ups and future logs',()=>{
    const logs = {'2026-03-01':[session,session],'2026-03-02':[session],'2026-03-03':[session],'2026-02-01':[session],'2026-02-03':[session]};
    const before = JSON.stringify(logs);
    const report = calendarRecap({logs},'2026-03','2026-03-02');
    expect(report.current).toMatchObject({workouts:3,sets:6,seconds:180});
    expect(report.days).toEqual([{date:'2026-03-01',sets:4},{date:'2026-03-02',sets:6}]);
    expect(report.weekdays).toEqual([1,0,0,0,0,0,1]);
    expect(report.prior.workouts).toBe(1);
    expect(report.previousEnd).toBe('2026-02-02');
    expect(report.topLifts.map(e=>e.sets)).toEqual([3,3]);
    expect(JSON.stringify(report)).not.toContain('Private');
    expect(JSON.stringify(logs)).toBe(before);
  });

  it('supports past years, leap dates and completed months of different lengths',()=>{
    const logs = {'2023-02-28':[session],'2023-03-01':[session],'2024-01-31':[session],'2024-02-29':[session]};
    const year = calendarRecap({logs},'2024','2024-02-29');
    expect(year.current.workouts).toBe(2);
    expect(year.previousEnd).toBe('2023-02-28');
    expect(year.prior.workouts).toBe(1);
    const feb = calendarRecap({logs},'2024-02','2024-03-03');
    expect(feb.previousEnd).toBe('2024-01-31');
    expect(feb.prior.workouts).toBe(1);
    expect(calendarRecap({logs},'2023','2026-01-01').end).toBe('2023-12-31');
  });

  it('keeps ongoing streak credit from before the month and closes past missed days',()=>{
    const data = {logs:{'2025-12-31':[session],'2026-01-02':[session]},bypass:{'2026-01-01':true}};
    const ongoing = calendarRecap(data,'2026-01','2026-01-03');
    expect(ongoing.streak).toBe(3);
    expect(ongoing.days).toHaveLength(1);
    expect(ongoing.previousStart).toBe('2025-12-01');
    expect(calendarRecap(data,'2026-01','2026-02-01').streak).toBe(0);
    expect(calendarRecap(data,'2026-02','2026-02-01')).toBeNull();
    expect(calendarRecap(data,'2027','2026-02-01')).toBeNull();
  });
});

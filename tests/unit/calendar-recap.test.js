import {describe,expect,it} from 'vitest';
import {calendarRecap,periodRanks} from '../../js/domain/calendar.js';
import {recapDue} from '../../js/domain/reminders.js';
import {notificationTarget} from '../../js/notification-target.js';

const row = {done:true, w:'20', r:'8'};
const session = {duration:60,day:'Private name',exercises:[
  {name:'Barbell Bench Press', note:'Private note',warmups:[row],sets:[row,{...row,done:false}]},
  {name:'Dumbbell Row',unilateral:true,sets:[row,row,row]},
]};

describe('calendar training recap',()=>{
  it('only counts upward steps from an established rank, including day one across gaps',()=>{
    const history=['2024-01-02','2026-02-01','2026-02-02','2026-02-04','2026-02-09','2026-02-10','2026-03-01']
      .map((date,i)=>({date,w:[699,700,780,780,650,675,900][i]}));
    const report={start:'2026-02-01',end:'2026-02-28',days:history};
    const {rank,ranks,promotions}=periodRanks(history,report);
    expect(ranks.size).toBe(5);
    expect(rank.name).toBe('Diamond 1');
    expect(promotions.map(up=>up.rank.name)).toEqual(['Diamond 1','Master']);
    expect(periodRanks(history.slice(1),report).promotions).toHaveLength(1);
    expect(periodRanks([],report).rank).toBeNull();
  });

  it('wraps all logged years through December 31 and keeps the best streak',()=>{
    const logs={'2024-02-29':[session],'2024-03-01':[session],'2026-12-29':Array(9).fill(session),'2027-01-01':[session]};
    expect(calendarRecap({logs},'2026-journey','2026-12-31')).toBeNull();
    const report=calendarRecap({logs},'2026-journey','2027-01-01');
    expect(report).toMatchObject({start:'2024-02-29',end:'2026-12-31',streak:2,current:{workouts:11,sets:22},
      timeline:[{key:'2024',workouts:2},{key:'2026',workouts:9}],
      milestones:[{date:'2024-02-29',workouts:1},{date:'2026-12-29',workouts:10}]});
    expect(calendarRecap({logs:{}},'2026-journey','2027-01-01')).toBeNull();
    expect(calendarRecap({logs},'2024-journey','2027-01-01').timeline.map(row=>row.key)).toEqual(['2024-02','2024-03']);
  });

  it('keeps the annual best streak and milestones within the calendar year',()=>{
    const logs={'2023-12-30':[session],'2023-12-31':[session],'2024-01-01':[session],
      '2024-02-29':[session,session],'2024-12-30':[session],'2024-12-31':[session],'2025-01-01':[session]};
    const annual=calendarRecap({logs},'2024','2025-01-01');
    expect(annual).toMatchObject({yearReview:true,start:'2024-01-01',end:'2024-12-31',
      current:{workouts:5,seconds:300,sets:10},streak:2,milestones:[{date:'2024-01-01',workouts:1}]});
    expect(annual.days).toHaveLength(4);
    expect(calendarRecap({logs},'2024','2024-12-31').yearReview).toBeUndefined();
  });
  it('alerts only for a completed local month with activity, respecting quiet hours and prior delivery',()=>{
    const state={logs:{'2026-02-28':[session],'2026-02-30':[session]},settings:{quietStart:'22:00',quietEnd:'07:00'}};
    expect(recapDue(state,'',new Date(2026,1,28,12))).toBeNull();
    expect(recapDue(state,'',new Date(2026,2,1,0))).toBeNull();
    expect(recapDue(state,'',new Date(2026,2,1,7))).toBe('2026-02');
    expect(recapDue(state,'2026-02',new Date(2026,2,1,8))).toBeNull();
    expect(recapDue(state,'',new Date(2026,3,1,9))).toBeNull();
    expect(recapDue(state,'2026-02',new Date(2027,0,1,9))).toBe('2026-12');
    expect(recapDue(state,'2026-12',new Date(2028,0,1,9))).toBeNull();
    expect(recapDue({...state,logs:{}},'',new Date(2027,0,1,9))).toBeNull();
  });

  it('limits recap notification routes to a month and an account',()=>{
    const recipientId='ae61c1ce-33aa-4ca7-adab-fefa85c0f66c';
    const route={type:'gym:open-recap',recipientId,period:'2026-12'};
    expect(notificationTarget(route)).toEqual({open:'recap',recipientId,period:route.period});
    expect(notificationTarget({...route,recipientId:null})).toBeNull();
    expect(notificationTarget({...route,period:'2026-13'})).toBeNull();
    expect(notificationTarget({...route,period:'2026-12?open=dates'})).toBeNull();
  });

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

import {test,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {cleanSettings,editPreferences,mergePreferences} from '../../js/domain/settings.js';
import {locations,switchLocation} from '../../js/domain/locations.js';
import {isQuiet,trainingDue} from '../../js/domain/reminders.js';

test('offline locations match the reviewed directory and preserve pass boundaries',()=>{
  const draft = JSON.parse(readFileSync('docs/equipment-review/graz-gyms.json','utf8'));
  expect(locations).toHaveLength(draft.length);
  for(const g of draft) expect(locations).toContainEqual(expect.objectContaining({
    id:g.id,brand:g.chain,district:g.district,branch:g.branch,address:g.address.street+' '+g.address.houseNumber
  }));
  expect(cleanSettings({passLocations:['injoy-nord','other','injoy-nord','fitinn-liebenau'],language:'fr',
    setupStep:42,locationId:'missing',quietStart:'25:00'})).toEqual({passLocations:['injoy-nord','fitinn-liebenau']});
});

test('legacy plates survive switching, including an explicit empty inventory',()=>{
  const s = {gymPlates:[1.25,10]};
  switchLocation(s,'injoy-nord',[]);
  switchLocation(s,'fitinn-liebenau',[3.75]);
  switchLocation(s,'injoy-nord');
  expect(s.gymPlates).toEqual([]);
  switchLocation(s,'');
  expect(s.gymPlates).toEqual([1.25,10]);
});

test('an offline edit to the previous gym cannot change plates at the new location',()=>{
  const first = editPreferences(null,{locationId:'injoy-nord',gymPlates:[5]},10);
  const a = editPreferences(first,{locationId:'fitinn-liebenau',gymPlates:[10]},20);
  const b = editPreferences(first,{locationId:'injoy-nord',gymPlates:[20],language:'de'},30);
  expect(mergePreferences(a,b)).toEqual(mergePreferences(b,a));
  expect(mergePreferences(a,b).values).toMatchObject({language:'de',locationId:'fitinn-liebenau',gymPlates:[10]});
});

test('quiet hours span midnight and exclude the end minute',()=>{
  const s = {quietStart:'22:30',quietEnd:'06:00'};
  expect(isQuiet(s,new Date(2026,1,1,22,30))).toBe(true);
  expect(isQuiet(s,new Date(2026,1,2,5,59))).toBe(true);
  expect(isQuiet(s,new Date(2026,1,2,6))).toBe(false);
  expect(isQuiet({quietStart:'08:00',quietEnd:'12:00'},new Date(2026,1,2,10))).toBe(true);
});

test('scheduled reminders respect time, skipped days, freestyle and completion',()=>{
  const now = new Date(2026,11,18,18,15);
  const s={settings:{trainingReminder:'18:00'},workouts:{A:[{}]},logs:{},bypass:{},schedule:{4:'A'}};
  expect(trainingDue(s,now)).toBe(true);
  expect(trainingDue(s,new Date(2026,11,18,19))).toBe(false);
  expect(trainingDue(s,new Date(2026,11,18,17,59))).toBe(false);
  expect(trainingDue({...s,logs:{'2026-12-18':[{}]}},now)).toBe(false);
  expect(trainingDue({...s,bypass:{'2026-12-18':true}},now)).toBe(false);
  s.settings.weekPlan={on:true,freestyle:true};
  expect(trainingDue(s,now)).toBe(false);
});

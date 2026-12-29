import {expect, test} from 'vitest';
import {attachmentFor} from '../../js/domain/attachments.js';
import {CATALOG} from '../../js/domain/catalog.js';
import {bestCompletedWeight, mergeLogs, sanitizeLogs} from '../../js/domain/logs.js';
import {rankSetupKey, strengthStats} from '../../js/domain/ranks.js';
import {comparableRows, recordedSetup} from '../../js/domain/set-setup.js';

const date = '2026-03-01';
const row = {w:'12', r:'10', done:true};
const history = exercise => sanitizeLogs({[date]:[{day:'Pull', exercises:[{sets:[row], ...exercise}]}]});
const first = logs => logs[date][0].exercises[0];

test('a new equipment default cannot claim an old unlabelled set for LP, PRs or prefills', () => {
  const defaults = CATALOG.filter(e => attachmentFor(e.name));
  expect(defaults.length).toBeGreaterThan(0);
  for (const {name,unilateral} of defaults) {
    const old = {name,unilateral};
    const current = {...old,attachment:attachmentFor(name)};
    const logs = history(old), saved = first(logs);
    expect(saved,name).not.toHaveProperty('attachment');
    expect(recordedSetup(saved).attachment,name).toBe('');
    expect(rankSetupKey(saved),name).toBe(rankSetupKey(old));
    expect(comparableRows(logs,current),name).toEqual([]);
    expect(bestCompletedWeight(logs,current),name).toBe(0);
    const stats = strengthStats(logs,{}, {Pull:[current]},date,{mon:'Pull'});
    expect(stats.exercises.some(e=>e.active && e.sets),name).toBe(false);
    expect(first(history(current)).attachment,name).toBe(current.attachment);
  }
});

test('explicit hardware, none and per-set overrides survive repeated reads', () => {
  const name = 'Meow Curls';
  const none = history({name,attachment:'none'});
  expect(first(none).attachment).toBe('none');
  expect(recordedSetup(first(none)).attachment).toBe('none');
  expect(bestCompletedWeight(none,{name,attachment:'bar'})).toBe(0);
  const logs = sanitizeLogs(history({name,attachment:'bar',sets:[
    {...row,setup:{attachment:'ezbar',unilateral:false}},
    {...row,w:'16',setup:{attachment:'bar',unilateral:false}},
  ]}));
  expect(comparableRows(logs,{name,attachment:'ezbar'}).map(r=>r.w)).toEqual(['12']);
  expect(bestCompletedWeight(logs,{name,attachment:'ezbar'})).toBe(12);
  expect(bestCompletedWeight(logs,{name,attachment:'bar'})).toBe(16);
});

test('named presets and exercise aliases carry their actual recorded setup', () => {
  const named = history({name:'Wide-Grip Lat Pulldown'});
  const wide = {name:'Lat Pulldown',attachment:'latbar',grip:'wide'};
  expect(recordedSetup(first(named))).toMatchObject({attachment:'latbar',grip:'wide'});
  expect(comparableRows(named,wide)).toEqual([row]);
  expect(comparableRows(named,{...wide,grip:'overhand'})).toEqual([]);
  const alias = history({name:'Shoulder Press Machine',grip:'neutral'});
  expect(comparableRows(alias,{name:'Machine Shoulder Press',grip:'neutral'})).toEqual([row]);
  expect(comparableRows(alias,{name:'Machine Shoulder Press',grip:'overhand'})).toEqual([]);
});

test('sync restores an omitted grip only for unchanged hardware and side mode', () => {
  const name = 'Seated Cable Row';
  const session = (time, setup) => ({[date]:[{
    id:'saved', day:'Pull', time:date+'T'+time+'Z', exercises:[{name,sets:[row],...setup}],
  }]});
  const earlier = session('12:00:00',{attachment:'bar',grip:'underhand',straps:true});
  const fixed = {name,attachment:'neutralhandle'};
  const changed = session('12:01:00',fixed);
  for (const merged of [mergeLogs(earlier,changed),mergeLogs(changed,earlier)]) {
    expect(first(merged)).not.toHaveProperty('grip');
    expect(first(merged)).not.toHaveProperty('straps');
    expect(comparableRows(merged,fixed)).toEqual([row]);
  }
  const otherMode = session('12:01:00',{unilateral:true});
  expect(first(mergeLogs(earlier,otherMode))).not.toHaveProperty('grip');
  const olderClient = session('12:01:00',{});
  expect(first(mergeLogs(earlier,olderClient))).toMatchObject({attachment:'bar',grip:'underhand',straps:true});
  expect(first(mergeLogs(earlier,session('12:01:00',{straps:false})))).toHaveProperty('straps',false);
});

test('older clients keep setup and notes only for matching warm-up rows', () => {
  const session = (time, warmups) => ({[date]:[{
    id:'saved', day:'Pull', time:date+'T'+time+'Z',
    exercises:[{name:'Seated Cable Row',attachment:'neutralhandle',sets:[row],warmups}],
  }]});
  const captured = {...row,setup:{attachment:'bar',unilateral:false,grip:'underhand',straps:true},note:'First handle'};
  const saved = session('12:00:00',[captured]);
  const legacy = session('12:01:00',[row]);
  for (const merged of [mergeLogs(saved,legacy),mergeLogs(legacy,saved)]) {
    expect(first(merged).warmups).toEqual([captured]);
  }
  const partial = {...row,setup:{attachment:'bar',unilateral:false}};
  expect(first(mergeLogs(saved,session('12:01:00',[partial]))).warmups).toEqual([captured]);
  const withoutStraps = {...captured,setup:{...captured.setup,straps:false}};
  expect(first(mergeLogs(saved,session('12:01:00',[withoutStraps]))).warmups).toEqual([withoutStraps]);
  const replacement = {...row,setup:{attachment:'neutralhandle',unilateral:false},note:''};
  for (const rows of [[replacement],[],[{...row,w:'16'}],[{...row,r:'5'}],[{...row,done:false}],[row,row]]) {
    expect(first(mergeLogs(saved,session('12:01:00',rows))).warmups).toEqual(rows);
  }
});

import {expect, test} from 'vitest';
import {needsSetup, loggingPositions, setupAttachments, setupShortcut} from '../../js/domain/attachments.js';
import {defaultTarget} from '../../js/domain/measurement.js';
import {CATALOG} from '../../js/domain/catalog.js';
import {exerciseName} from '../../js/domain/exercises.js';
import {rankSetup} from '../../js/domain/rank-setups.js';
import {calculatorSet, movement, rankSet, rankSetupKey, strengthStats} from '../../js/domain/ranks.js';
import {sharedRankSnapshot, sharedRankStats} from '../../js/domain/shared-ranks.js';
import {sanitizeExercise, mergePlans} from '../../js/domain/plan.js';
import {sanitizeLogs} from '../../js/domain/logs.js';

const row = 'Plate-Loaded Row';
const sideRow = 'Single-Arm Plate-Loaded Row';
const cable = 'Seated Cable Row';
const close = 'closeNeutral', wide = 'wideNeutral';
const lift = (name, setup) => movement(name, {}, undefined, setup);
const set = (grip, w=160, setup={}) => ({w,r:8,done:true,setup:{grip,attachment:'',unilateral:false,...setup}});
const session = (sets, data={}) => [{day:'Pull',exercises:[{name:row, sets, ...data}]}];
const logs = sets => ({'2026-03-01':session(sets)});

test('new calculator attempts require setup even when an older log can still be scored', () => {
  for (const [name,setup] of [[row,{}],[sideRow,{unilateral:true}],[cable,{}],[cable,{attachment:'bar'}],
    ['Leg Press',{}],['Linear Leg Press',{}],['Plate-Loaded Leg Press',{}]]) {
    expect(calculatorSet(name,50,8,setup),name).toBeNull();
  }
  expect(calculatorSet('Leg Press',60,8,{grip:'feetStandard'})).not.toBeNull();
  expect(calculatorSet(cable,60,8,{attachment:'neutralhandle'})).not.toBeNull();
});

test('both plates counted once, grip affects the benchmark and never the actual performance', () => {
  const closeSet = calculatorSet(row,160,8,{grip:close});
  const wideSet = calculatorSet(row,160,8,{grip:wide});
  for (const result of [closeSet,wideSet]) {
    expect(result).toMatchObject({weight:160,load:160,volume:1280,perSide:false,
      rank:{max:202.7,calibration:'estimated',setupAdjustment:{proxy:true}}});
  }
  expect(closeSet.rank).toMatchObject({name:'Diamond 1',score:693,lp:72});
  expect(wideSet.rank).toMatchObject({name:'Grandmaster',score:840,lp:140});
  expect(wideSet.rank.fixedReferenceKg / closeSet.rank.fixedReferenceKg).toBeCloseTo(41.4/50.2,5);
  expect(rankSet(row,160,8,90,{},false,{grip:wide})).toEqual(wideSet.rank);
  expect(rankSet(row,160,8).score).toBe(760);
  expect(calculatorSet(row,160,13,{grip:wide}).rank).toBeNull();
});

test('independent levers use per-side kg, require both sides on the same handle and count the weaker side', () => {
  const one = calculatorSet(sideRow,80,8,{unilateral:true,grip:wide});
  expect(one).toMatchObject({load:80,volume:640,rank:{max:101.3,score:840,unit:'kg per side'}});
  expect(loggingPositions(sideRow, '', true)).toEqual(loggingPositions(row,'',false));
  expect(sanitizeExercise({name:sideRow,cat:'back',grip:wide,sets:2,unilateral:true})).toMatchObject({grip:wide});
  const left = set(wide,85,{unilateral:true,side:'L'});
  const right = set(wide,80,{unilateral:true,side:'R'});
  const paired = strengthStats(logs([left,right]),{});
  expect(paired.exercises[0]).toMatchObject({name:sideRow,grip:wide,rank:{score:840},bestSet:{paired:true,w:80}});
  const split = strengthStats(logs([left,set(close,80,{unilateral:true,side:'R'})]),{});
  expect(split.exercises.map(x=>x.estimatedRank?.score)).toHaveLength(2);
  expect(split.exercises.every(x=>x.estimatedRank && !x.rank)).toBe(true);
  expect(split.overall).toBeNull();
  expect(sharedRankSnapshot(split).exercises).toHaveLength(0);
});

test('plan sync restores omitted grips only when hardware and arm mode still match',()=>{
  const older = {name:'Seated Cable Row',attachment:'bar',grip:'underhand',sets:2};
  const merged = edits => mergePlans({workouts:{Pull:[older]}},
    {workouts:{Pull:[{name:older.name,sets:3,...edits}]}}).workouts.Pull[0];
  expect(merged({})).toMatchObject({attachment:'bar',grip:'underhand',sets:3});
  expect(merged({attachment:'neutralhandle'}).grip).toBeUndefined();
  expect(merged({unilateral:true}).attachment).toBeUndefined();
  expect(merged({unilateral:true,attachment:'handle'}).grip).toBeUndefined();
});

test('active LP follows the visible foot placement on new sessions from an older plan', () => {
  for (const name of ['Leg Press','Linear Leg Press','Plate-Loaded Leg Press']) {
    const plan = sanitizeExercise({name,sets:2,target:'8'});
    const history = sanitizeLogs({'2026-03-01':session([{w:100,r:8,done:true}],{name}),
      '2026-03-02':session([set('feetStandard',40)],{name,grip:'feetStandard'})});
    const past = strengthStats(history,{}, {Pull:[plan]},'2026-03-01',{mon:'Pull'});
    expect(past.overall?.score).toBeGreaterThan(0);
    const result = strengthStats(history,{}, {Pull:[plan]},'2026-03-02',{mon:'Pull'});
    const fresh = result.exercises.find(item=>item.grip==='feetStandard');
    expect(fresh?.active,name).toBe(true);
    expect(result.overall.score).toBe(fresh.rank.score);
    expect(result.exercises.filter(x=>x.active)).toHaveLength(1);
    expect(history['2026-03-01'][0].exercises[0].grip).toBeUndefined();
    expect(plan.grip).toBeUndefined();
  }
});

test('changing handle mid-workout and returning to it keeps sessions and the active split separate', () => {
  const history = {
    ...logs([set(close,150),set(wide),set(close,160),{...set(wide,220),done:false}]),
    '2026-03-02':session([set(close,125)], {grip:close, warmups:[set(close,300)]}),
  };
  const raw = JSON.stringify(history);
  const stats = strengthStats(history,{});
  const byGrip = Object.fromEntries(stats.exercises.map(x=>[x.grip,x]));
  expect(stats.overall.score).toBe(840);
  expect(stats.sets).toBe(4);
  expect(byGrip[close]).toMatchObject({best:160,bestSet:{date:'2026-03-02',w:125},trainingDays:2});
  expect(byGrip[wide]).toMatchObject({best:160,rank:{score:840},bestSet:{date:'2026-03-01'},trainingDays:1});
  const planned = strengthStats(history,{}, {Pull:[{name:row,grip:close}]},'2026-03-02',{mon:'Pull'});
  expect(planned.overall.score).toBe(byGrip[close].rank.score);
  expect(planned.exercises.find(x=>x.grip===wide)).toMatchObject({active:false,rank:null});
  expect(JSON.stringify(history)).toBe(raw);
});

test('shared profiles keep each handle, reject duplicate keys and use trusted sources only', () => {
  const history = sanitizeLogs(logs([set(close),set(wide),set('wideOverhand',150)]));
  const stats = strengthStats(history,{});
  const snapshot = sharedRankSnapshot(stats);
  expect(snapshot.exercises).toHaveLength(3);
  snapshot.exercises.push({...snapshot.exercises[0],score:999});
  for (const e of snapshot.exercises) e.setupAdjustment = {source:'https://example.invalid'};
  const remote = sharedRankStats(snapshot);
  expect(remote.overall.score).toBe(840);
  expect(remote.exercises.map(x=>[x.grip,x.rank.score,x.bestSet.w])).toEqual(
    stats.exercises.map(x=>[x.grip,x.rank.score,x.bestSet.w]));
  expect(remote.exercises.every(e=>e.rank.setupAdjustment.source.startsWith('https://jhk.termedia.pl/'))).toBe(true);
  const legacy = {...snapshot.exercises[0],fixedReferenceKg:80,score:760};
  delete legacy.grip;
  const old = sharedRankStats({version:1,exercises:[legacy]}).exercises[0];
  expect(old.grip).toBe('');
  expect(old.rank.score).toBe(760);
  expect(old.rank.setupAdjustment).toBeUndefined();
});

test('unknowns stay neutral, named presets and fixed hardware cannot double-count or borrow stale positions', () => {
  const variants = ['', 'close','wide',close,wide,'closeOverhand','wideOverhand','neutral','overhand'];
  expect(new Set(variants.map(grip=>rankSetupKey({name:row,grip}))).size).toBe(variants.length);
  for (const grip of ['default','neutral','overhand','bad','feetWide',undefined]) {
    expect(lift(row,{grip}).fixedReferenceKg).toBe(80);
  }
  expect(lift(row,{grip:'closeOverhand'}).fixedReferenceKg).toBe(lift(row,{grip:close}).fixedReferenceKg);
  expect(lift('Plate-Loaded Wide Row',{grip:close}).fixedReferenceKg).toBe(lift(row,{grip:wide}).fixedReferenceKg);
  expect(rankSetup({name:'Lat Pulldown',attachment:'neutralhandle',grip:'wide'}).grip).toBe('');
  expect(lift('Lat Pulldown',{attachment:'neutralhandle',grip:'wide'}).fixedReferenceKg).toBe(72.27);
  expect(lift('Wide-Grip Lat Pulldown').fixedReferenceKg).toBe(69.57);
  expect(lift('Lat Pulldown',{attachment:'latbar',grip:'wide'}).fixedReferenceKg).toBe(69.57);
  expect(lift('Lat Pulldown',{attachment:'latbar',grip:'underhand'}).fixedReferenceKg).toBe(82.4);
  expect(lift('Underhand Lat Pulldown').fixedReferenceKg).toBe(82.4);
  expect(lift('Lat Pulldown',{attachment:'latbar',grip:'overhand'}).fixedReferenceKg).toBe(72);
  expect(lift('Lat Pulldown',{attachment:'liftingstraps',grip:'wide'}).fixedReferenceKg).toBe(69.57);
  expect(lift('Wide-Grip Lat Pulldown',{attachment:'liftingstraps'}).fixedReferenceKg).toBe(69.57);
  expect(lift('Close-Grip Lat Pulldown',{attachment:'liftingstraps'}).fixedReferenceKg).toBe(72.27);
  expect(lift(cable,{attachment:'widehandle'}).fixedReferenceKg).toBeCloseTo(65.08,2);
  expect(lift(cable,{attachment:'neutralhandle'}).fixedReferenceKg).toBeCloseTo(78.92,2);
  expect(lift(cable,{attachment:'bar',grip:'underhand'}).fixedReferenceKg).toBe(72);
  expect(lift('Machine High Row',{grip:'wide'}).setupAdjustment).toBeUndefined();
  expect(lift('Plate-Loaded Leg Press',{grip:'feetHigh'}).setupAdjustment).toBeUndefined();
});

test('different movement families use different ratios, including the opposite effect on bench', () => {
  expect(lift('Triceps Pushdown',{attachment:'rope'}).fixedReferenceKg).toBe(40.8);
  expect(lift('Rope Triceps Pushdown').fixedReferenceKg).toBe(40.8);
  expect(lift('Triceps Pushdown',{attachment:'bar'}).fixedReferenceKg).toBe(46.4);
  expect(lift('Single-Arm Tricep Pushdowns',{attachment:'singlerope'}).fixedReferenceKg).toBe(20.4);
  expect(lift('Face Pull',{attachment:'rope'}).setupAdjustment).toBeUndefined();
  expect(lift('Close-Grip Bench Press').fixedReferenceKg).toBeLessThan(80);
  expect(lift('Wide-Grip Barbell Bench Press').fixedReferenceKg).toBeGreaterThan(80);
  expect(lift('Seated Leg Curl').fixedReferenceKg).toBeGreaterThan(lift('Lying Leg Curl').fixedReferenceKg);
  expect(lift('Unrecognized Wide Row',{grip:wide}).reference).toBeNull();
  expect(calculatorSet('L-Sit',50,8)).toBeNull();
});

test('catalogue setup menus preserve every valid choice and rank only movements with a benchmark', () => {
  const keys = new Set();
  for (const {name,unilateral} of CATALOG) {
    if (exerciseName(name) !== name) continue;
    const choices = setupAttachments(name,unilateral).filter(key=>key!=='none' && key!=='liftingstraps');
    if (!choices.includes(setupShortcut(name)?.attachment)) choices.unshift('');
    for (const attachment of choices) {
      const positions = loggingPositions(name,attachment,unilateral);
      for (const grip of ['',...positions]) {
        const input = {name,unilateral:!!unilateral,attachment,grip};
        const key = rankSetupKey(input), setup = rankSetup(input);
        expect(keys.has(key),key).toBe(false);
        keys.add(key);
        if (attachment) expect(setup.attachment,key).toBe(attachment);
        if (grip) expect(setup.grip,key).toBe(grip);
        const model = movement(name,{},!!unilateral,input);
        const result = calculatorSet(name,50,5,input);
        if (!model.reference || needsSetup({...input,...setup})) expect(result,key).toBeNull();
        else {
          expect(result.rank.fixedReferenceKg,key).toBeGreaterThan(0);
          expect(result.rank.score,key).toBe(rankSet(name,50,5,null,{},!!unilateral,input).score);
          if (model.setupAdjustment) expect(model.setupAdjustment.source,key).toMatch(/^https:\/\//);
          const target = defaultTarget(name);
          const sets = (unilateral ? ['L','R'] : ['']).map(side => ({
            done:true, w:50, r:5, setup:{attachment,grip,unilateral:!!unilateral,side}
          }));
          const plan = sanitizeExercise({...input,target,sets:sets.length});
          const history = sanitizeLogs({'2026-03-01':session(sets,{...input,target})});
          const stats = strengthStats(history,{}, {Pull:[plan]}, '2026-03-01', {mon:'Pull'});
          expect(stats.overall?.score,key).toBe(result.rank.score);
          expect(sharedRankStats(sharedRankSnapshot(stats)).overall?.score,key).toBe(result.rank.score);
        }
      }
    }
  }
  expect(keys.size).toBeGreaterThan(1400);
}, 20000);

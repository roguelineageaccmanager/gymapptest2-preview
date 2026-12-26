import { describe, expect, it, test } from 'vitest';
import { CATALOG, EQUIPMENT_FILTERS, GROUP_FILTERS, catalogueRegionLabels, searchCatalog } from '../../js/domain/catalog.js';
import { bodyLoadMode, bodyWeightOn, effectiveLoadKg, loggingHint, loggingWeightLabel,
  withLoggingSides, workingRowVolume } from '../../js/domain/exercise-logging.js';
import { dailySummaries, leaderboardStats, loggedWorkingSets, mergeLogs, sanitizeLogs,
  workingSetProgress } from '../../js/domain/logs.js';
import { comparableRows } from '../../js/domain/set-setup.js';
import { calculatorSet, movement, rankSet, strengthStats } from '../../js/domain/ranks.js';
import { attachmentFor, gripFor, needsAttachment, setupShortcut } from '../../js/domain/attachments.js';
import { movementFor, movementVersions, pickerMovement, searchMovements } from '../../js/domain/movement-groups.js';
import { variantAlreadyIn } from '../../js/domain/exercise-families.js';
import { preferredWarmup, warmupPlan, warmupProfile } from '../../js/domain/auto-warmup.js';
import { monthComparison, personalRecords, weeklyVolume } from '../../js/domain/stats-insights.js';
import { defaultTarget, measurement } from '../../js/domain/measurement.js';
import { EXERCISE_SEARCH_ALIASES } from '../../js/domain/exercise-aliases.js';
import { exerciseDisplayName, exerciseId } from '../../js/domain/exercises.js';
import { rankSchedule } from '../../js/domain/week-plan.js';
import { sharedRankSnapshot, sharedRankStats } from '../../js/domain/shared-ranks.js';
import { progressionHint } from '../../js/domain/plan.js';
import { editPreferences, mergePreferences, trainingIncrease } from '../../js/domain/settings.js';
import { isBundledVersion } from '../../js/version.js';

const row = (w, r, done = true) => ({w:String(w), r:String(r), done});
const date = '2026-12-09';
const lift = (name, sets, opts) => ({name, target:'8–12 reps', sets, ...opts});
const logs = (...exercises) => ({[date]: [{day:'Test', id:'workout', time:date + 'T12:00:00Z', exercises}]});

it('applies account training defaults without suggesting an increase for missing sets', () => {
  const prefs = editPreferences({}, {autoWarmup:true,warmupEveryLift:true,progressIncreaseKg:1.25,deloadWeek:true,weightPicker:true}, 10);
  expect(mergePreferences({}, prefs).values).toMatchObject({warmupEveryLift:true,progressIncreaseKg:1.25,deloadWeek:true,weightPicker:true});
  const exercise = {name:'Incline Dumbbell Curl',unilateral:true,sets:4,target:'8–12 reps',progressKg:2.5};
  const pair = [row(12,12),row(12,12)];
  expect(progressionHint(exercise,pair,1.25)).toMatchObject({ready:false,next:12});
  expect(progressionHint(exercise,[...pair,...pair],1.25)).toMatchObject({ready:true,next:13.25});
  expect(progressionHint(exercise,[...pair,...pair],0)).toBeNull();
  const disabled = editPreferences(prefs, {...prefs.values,progressSuggestions:false}, 11);
  expect(mergePreferences(prefs, disabled).values).toMatchObject({progressSuggestions:false,progressIncreaseKg:1.25});
  expect(trainingIncrease(disabled.values,exercise)).toBe(0);
  expect(trainingIncrease({...disabled.values,progressSuggestions:true},exercise)).toBe(1.25);
  expect(trainingIncrease({},exercise)).toBe(2.5);
  expect(isBundledVersion('5.5.2')).toBe(false);
  expect(isBundledVersion('5.6.0')).toBe(true);
});

describe('warm-up suggestions', () => {
  it('uses working load and rejects a remembered weight that is no longer lighter', () => {
    const profile = warmupProfile({name:'Seated Cable Row',attachment:'neutralhandle',target:'10 reps'});
    const stack = {start:2.5,increment:2.5,max:50};
    expect(preferredWarmup(50,profile,2.5,{w:20},stack).w).toBe(20);
    expect(preferredWarmup(20,profile,2.5,{w:20},stack).w).toBe(12.5);
    expect(preferredWarmup(0,profile,2.5,{w:20}).w).toBe('');
    expect(warmupPlan(2.5,profile,2.5).w).toBe('');
    expect(warmupPlan(1e20,profile,2.5,stack).w).toBe(50);
  });

  it('avoids guessed Smith bar loads and honors known starting loads and stack pins', () => {
    const smith = warmupProfile({name:'Smith Machine Squat',target:'10 reps'});
    expect(warmupPlan(35,smith,2.5)).toEqual({w:'',detail:''});
    expect(warmupPlan(35,smith,2.5,{bar:15,plates:[5]})).toEqual({w:25,detail:'5/side + bar'});
    const machine = warmupProfile({name:'Leg Extension',target:'10 reps'});
    expect(warmupPlan(40,machine,2.5,{stack:[8,16,24,32,40]}).w).toBe(24);
    expect(warmupProfile({name:'Assisted Pull-Up',target:'10 reps'})).toBeNull();
    expect(warmupProfile({name:'Weighted Plank',target:'30 s'})).toBeNull();
  });
});

describe('exercise setup shortcuts', () => {
  it('finds previous working sets for the exact attachment across legacy names', () => {
    const rope = lift('Rope Triceps Pushdown',[row(25,11)]);
    const straight = lift('Triceps Pushdown',[row(42,8)],{attachment:'bar'});
    const oneArm = lift('Single-Arm Lat Pulldown',[row(18,9),row(16,8)],{attachment:'handle',unilateral:true});
    const history = sanitizeLogs(logs(rope,straight,oneArm));
    expect(comparableRows(history,lift('Triceps Pushdown',[],{attachment:'rope'}))).toEqual([row(25,11)]);
    expect(comparableRows(history,lift('Triceps Pushdown',[],{attachment:'bar'}))).toEqual([row(42,8)]);
    expect(comparableRows(history,lift('Triceps Pushdown',[],{attachment:'vbar'}))).toEqual([]);
    expect(comparableRows(history,lift('Lat Pulldown',[],{attachment:'handle',unilateral:true}))).toEqual(oneArm.sets);
    expect(comparableRows(history,lift('Lat Pulldown',[],{attachment:'handle',unilateral:false}))).toEqual([]);
  });

  it('collapses grip-only row variants and keeps different machine paths selectable', () => {
    const versions = movementVersions(movementFor('Plate-Loaded Row'), 'plate-loaded machine').map(entry => entry.name);
    expect(versions).toContain('Plate-Loaded Row');
    expect(versions).toContain('Plate-Loaded Low Row');
    expect(versions).toContain('Machine High Row');
    expect(versions).not.toContain('Plate-Loaded Wide Row');
    const exact = movementVersions(pickerMovement('Plate-Loaded Wide Row', 'wide row machine'), 'plate-loaded machine')[0];
    const shortcut = setupShortcut(exact.name);
    expect(shortcut).toEqual({name:'Plate-Loaded Row',grip:'wide'});
    expect(gripFor(shortcut.name, shortcut.grip)).toBe('wide');
    expect(variantAlreadyIn([{name:exact.name}], shortcut)).toBe(true);
  });

  it('offers compatible attachments and keeps saved grips distinct', () => {
    expect(attachmentFor('Single-Leg Cable RDL','bar')).toBe('bar');
    expect(attachmentFor('Single-Arm Lat Pulldown','latbar')).toBeUndefined();
    for (const name of ['Rope Triceps Pushdown','Straight-Bar Triceps Pushdown','V-Bar Pulldown','Wide-Grip Lat Pulldown']) {
      const shortcut = setupShortcut(name);
      expect(attachmentFor(shortcut.name,shortcut.attachment)).toBe(shortcut.attachment);
    }
    const wide = {...row(40,8),setup:{attachment:'',unilateral:false,grip:'wide'}};
    const neutral = {...row(50,8),setup:{attachment:'',unilateral:false,grip:'neutral'}};
    const exercise = lift('Plate-Loaded Row',[wide,neutral],{grip:'neutral'});
    const saved = sanitizeLogs(logs(exercise));
    expect(comparableRows(saved,{...exercise,grip:'wide'})).toEqual([wide]);
    expect(comparableRows(saved,exercise)).toEqual([neutral]);
  });
});

describe('exercise library search', () => {
  it('resolves every reviewed alias to its intended exercise first', () => {
    const misses = [...EXERCISE_SEARCH_ALIASES].flatMap(([name, aliases]) => aliases.filter(alias =>
      exerciseId(searchCatalog(alias)[0]?.name) !== exerciseId(name)).map(alias => [alias, name]));
    expect(misses).toEqual([]);
  });

  it('keeps normal bench, competition bench and equipment choices distinct', () => {
    for (const query of ['bench press', 'normal bench', 'bench pres', 'bnech press', 'bankdrücken']) {
      const first = searchMovements(query)[0];
      expect(first).toMatchObject({name:'Barbell Bench Press', displayName:'Bench Press', exact:true});
      expect(movementVersions(first.movement).map(entry => entry.name)).toEqual(['Barbell Bench Press']);
    }
    expect(searchMovements('bench press','All','dumbbell')[0]).toMatchObject({name:'Flat Dumbbell Bench Press', exact:true});
    expect(searchMovements('bench press','All','smith machine')[0]).toMatchObject({name:'Smith Machine Bench Press',exact:true});
    expect(searchMovements('bench press powerlifting')[0]).toMatchObject({name:'Bench Press - Powerlifting',exact:true});
    expect(movementVersions(movementFor('Barbell Bench Press')).map(entry => entry.name)).toContain('Bench Press - Powerlifting');
  });

  it('keeps exercise variants inside their active muscle and equipment filters', () => {
    for (const group of GROUP_FILTERS.slice(1)) {
      expect(searchMovements('',group).every(result => result.movement.variants.every(entry => catalogueRegionLabels(entry).includes(group)))).toBe(true);
    }
    for (const equipment of EQUIPMENT_FILTERS.slice(1)) {
      expect(searchMovements('','All',equipment).every(result => result.movement.variants.every(entry => entry.equipment === equipment))).toBe(true);
    }
  });

  it('keeps wrist flexion, extension and the old wrist log identities distinct', () => {
    const behind = searchCatalog('cable behind the back wrist curl')[0], meow = searchCatalog('meow curl')[0];
    expect(behind.name).toBe('Behind-the-Back Cable Wrist Curl');
    expect(meow.name).toBe('Meow Curls');
    expect(exerciseDisplayName(meow.name)).toBe('High-Pulley Cable Wrist Extension');
    expect(movementFor(behind.name).name).toBe('Wrist Flexion');
    expect(movementFor(meow.name).name).toBe('Wrist Extension');
    expect(needsAttachment(meow)).toBe(false);
    expect(comparableRows(logs(lift('Meow Curls', [row(12,15)])), lift('Meow Curls', [], {attachment:'bar'}))).toEqual([]);
    expect(comparableRows(logs(lift('Meow Curls', [row(12,15)], {attachment:'bar'})), lift('Meow Curls', [], {attachment:'bar'}))).toEqual([row(12,15)]);
    expect(comparableRows(logs(lift(behind.name, [row(20,12)])), lift('Cable Wrist Flexion', [], {attachment:'bar'}))).toEqual([]);
  });
});

describe('machine exercises', () => {
  it('finds the equipment names without combining different machine setups', () => {
    expect(searchCatalog('low row machine').map(exercise => exercise.name)).toEqual(expect.arrayContaining(['Machine Low Row', 'Plate-Loaded Low Row']));
    expect(searchCatalog('low row machine', 'All', 'machine')[0].name).toBe('Machine Low Row');
    expect(searchCatalog('low row machine', 'All', 'plate-loaded machine')[0].name).toBe('Plate-Loaded Low Row');
    expect(searchCatalog('lat machine')[0].name).toBe('Lat Pulldown');
    expect(searchCatalog('vertical traction')[0].name).toBe('Vertical Traction Machine');
    expect(searchCatalog('plate loaded wide chest press')[0].name).toBe('Plate-Loaded Decline Chest Press');
    expect(attachmentFor('Machine Lat Pulldown', 'bar')).toBeUndefined();
    expect(comparableRows(logs(lift('Plate-Loaded Low Row', [row(40,8)])), lift('Machine Low Row', []))).toEqual([]);
  });

  it('keeps one-sided resistance and duration logging consistent with each machine', () => {
    const rearKick = CATALOG.find(entry => entry.name === 'Plate-Loaded Rear Kick');
    expect(rearKick.unilateral).toBe(true);
    expect(loggingHint(rearKick)).toContain('added plates for the working side');
    expect(warmupProfile(rearKick).equipment).toBe('plate-loaded machine');
    const oneArm = CATALOG.find(entry => entry.name === 'Single-Arm Vertical Traction Machine');
    expect(loggingWeightLabel(oneArm)).toBe('kg / side');
    expect(movement(oneArm.name).unit).toBe('kg per side');
    for (const name of ['Recumbent Bike', 'Upper Body Ergometer', 'Variable-Stride Elliptical', 'Curved Treadmill Run']) {
      expect(defaultTarget(name)).toBe('600 s');
      expect(measurement({ name })).toBe('seconds');
      expect(measurement({ name, target:'8' }, false)).toBe('reps');
    }
  });
});

describe('rank calculator', () => {
  it('rejects rep counts outside its estimate range', () => {
    expect(rankSet('Pull-up',0,12)).not.toBeNull();
    expect(rankSet('Pull-up',0,13)).toBeNull();
    expect(rankSet('Pull-up',0,1000)).toBeNull();
    expect(rankSet('Pull-up',0,3.5)).toBeNull();
  });

  it('uses the weigh-in for volume and keeps strength ranks on the game reference', () => {
    const strength = calculatorSet('Pull-up', 5, 12, { bodyWeightKg: 90 });
    expect(strength).toMatchObject({ load: 95, volume: 1140, weighIn: 90 });
    expect(strength.rank).toEqual(rankSet('Pull-up', 5, 12));
    expect(calculatorSet('Pull-up', 0, 50, { bodyWeightKg: 80 })).toMatchObject({
      rank: null, reps: 50, load: 80, volume: 4000,
    });
    expect(calculatorSet('Pull-up', 0, 1000)).toMatchObject({ rank: null, reps: 1000, load: null, volume: null });
    expect(calculatorSet('Pull-up', 0, 3.5)).toBeNull();
    expect(calculatorSet('Barbell Bench Press', 0, 15)).toBeNull();
    expect(calculatorSet('Flat Dumbbell Bench Press', 20, 15)).toMatchObject({
      rank: null, reps: 15, load: 40, volume: 600, perSide: false,
    });
  });
});

describe('exercise logging', () => {
  it('gives every catalog entry a logging label and instructions', () => {
    for (const entry of CATALOG) {
      const exercise = withLoggingSides({...entry, sets:entry.unilateral ? 6 : 3, target:defaultTarget(entry.name)});
      expect(loggingWeightLabel(exercise)).toBeTruthy();
      expect(loggingHint(exercise)).toBeTruthy();
      expect(exercise.sets / (exercise.unilateral ? 2 : 1)).toBe(3);
    }
    expect(searchCatalog('recline curls')[0]?.name).toBe('Incline Dumbbell Curl');
  });

  it('pairs dumbbell sides without changing the saved round count or splitting a shared dumbbell', () => {
    const plan = {name:'Incline Dumbbell Curl', sets:3, warmupSets:1};
    const paired = withLoggingSides(plan);
    expect(paired).toMatchObject({sets:6, warmupSets:2, unilateral:true});
    expect(withLoggingSides(paired)).toBe(paired);
    expect(plan.sets).toBe(3);
    expect(withLoggingSides({name:'Dumbbell Pullover', sets:3}).sets).toBe(3);
    expect(withLoggingSides({name:'Dumbbell Romanian Deadlift', sets:3}).sets).toBe(3);
  });

  it('keeps a right-only set in its original round and does not complete the pair', () => {
    const empty = row('', '', false);
    const sets = loggedWorkingSets([empty, row(12, 9), row(12, 8), empty, empty, empty], true);
    const exercise = lift('Incline Dumbbell Curl', sets, {unilateral:true});
    expect(workingSetProgress(exercise)).toEqual({done:0,total:2,partial:2});
    const history = sanitizeLogs(logs(exercise));
    expect(comparableRows(history, exercise)).toEqual(sets);
    expect(comparableRows(history, {...exercise,side:'R'})).toEqual([sets[1]]);
    expect(strengthStats(history, []).sets).toBe(0);
    sets[0] = row(12, 10);
    expect(workingSetProgress(exercise)).toEqual({done:1,total:2,partial:1});
  });

  it('preserves a partial round when a later row uses a different attachment or mode', () => {
    const left = {...row(12, 8), setup:{attachment:'handle',unilateral:true,side:'L'}};
    const right = {...row(13, 9), setup:{attachment:'handle',unilateral:true,side:'R'}};
    const bar = {...row(25, 10), setup:{attachment:'bar',unilateral:false}};
    const sets = loggedWorkingSets([left, row('', '', false), left, right, bar], false);
    const exercise = lift('Cable Curl',sets);
    expect(workingSetProgress(exercise)).toEqual({done:2,total:3,partial:1});
    expect(personalRecords(logs(exercise))[0].sets).toBe(2);
    expect(withLoggingSides({name:'1-Arm Cable Row',sets:2})).toMatchObject({sets:4,unilateral:true});
  });

  it('uses the latest eligible weigh-in and preserves a saved snapshot through sync', () => {
    const weighIns = [{date:'2026-12-10',weight:85}, {date:'2026-12-08',weight:80}];
    expect(bodyWeightOn(weighIns,date)).toBe(80);
    expect(bodyWeightOn(weighIns,'2026-12-07')).toBeNull();
    const recorded = logs(lift('Pull-up',[row(5,8)],{bodyWeightKg:80}));
    const olderClient = logs(lift('Pull-up',[row(5,8)]));
    olderClient[date][0].time = date + 'T13:00:00Z';
    expect(mergeLogs(olderClient,recorded)[date][0].exercises[0].bodyWeightKg).toBe(80);
  });

  it('keeps resistance and duration separate and calculates supported bodyweight volume', () => {
    const pullUp = lift('Weighted Pull-Up',[row(5,8),row(100,10,false)],{bodyWeightKg:80});
    const assisted = lift('Assisted Dip',[row(20,10)],{bodyWeightKg:80});
    const plank = lift('Weighted Plank',[row(10,30)],{target:'30 s',bodyWeightKg:80});
    const curl = lift('Incline Dumbbell Curl',[row(12,10),row(10,8)],{unilateral:true});
    const history = logs(pullUp, assisted, plank, curl);
    expect(bodyLoadMode('Plate-Loaded Triceps Dip')).toBe('');
    expect(effectiveLoadKg(assisted, 100)).toBe(0);
    expect(effectiveLoadKg(pullUp, '')).toBe(80);
    expect(effectiveLoadKg({...assisted,bodyWeightKg:null}, 20)).toBe(0);
    expect(workingRowVolume(assisted,row('',10))).toBe(0);
    expect(workingRowVolume(plank,plank.sets[0])).toBe(0);
    expect(workingRowVolume(lift('Dumbbell Goblet Squat',[]),row(12,10))).toBe(120);
    expect(workingRowVolume(lift('Dumbbell Romanian Deadlift',[]),row(12,10))).toBe(240);
    expect(workingRowVolume(lift('Two-Arm Kettlebell Row',[]),row(12,10))).toBe(240);
    expect(withLoggingSides({name:'Kettlebell Arnold Press',sets:2})).toMatchObject({sets:4,unilateral:true});
    const total = 85 * 8 + 60 * 10 + 12 * 10 + 10 * 8;
    expect(dailySummaries(history)[date].volume_kg_reps).toBe(total);
    expect(leaderboardStats(history).volume_kg_reps).toBe(total);
    expect(strengthStats(history, []).volume).toBe(total);
    expect(weeklyVolume(history,date,1)[0].volume).toBe(total);
    expect(monthComparison(history,date).current).toMatchObject({volume:total,sets:4});
    expect(personalRecords(history).some(record=>record.name==='Assisted Dip')).toBe(false);
  });
});

it('preserves leg ranks in a full rotation or partially planned week and keeps retired routines out', () => {
  const legPress = lift('Leg Press',[row(120,8)]);
  const curl = lift('Seated Leg Curl',[row(65,7)]);
  const bench = lift('Barbell Bench Press',[row(75,8)]);
  const retired = lift('Back Squat',[row(110,8)]);
  const history = logs(legPress,curl,bench,retired);
  const workouts = {Legs:[legPress,curl],Push:[bench],Old:[retired]};
  const now = new Date(2026,11,9);
  const nextSevenDays = {0:'Push'};
  const schedules = [
    rankSchedule(nextSevenDays, {on:true,repeats:true,fixed:{0:'Push',1:'Legs'},exceptions:{'2026-12-07':{1:null}}}, null, now),
    rankSchedule(nextSevenDays, {on:true,weeks:{'2026-11-30':{1:'Legs'},'2026-12-07':{0:'Push'}}}, null, now),
    rankSchedule(nextSevenDays, null, {on:true,cycle:['Push',null,null,null,null,null,null,'Legs']}, now),
  ];
  for (const schedule of schedules) {
    const stats = strengthStats(history,[],workouts,date,schedule);
    const shared = sharedRankStats(sharedRankSnapshot(stats));
    for (const group of ['quads','hamstrings']) {
      expect(shared.muscles.find(muscle => muscle.id === group)?.rank).toBeTruthy();
    }
    expect(shared.exercises.some(exercise => exercise.name === retired.name)).toBe(false);
  }
});

test('custom plate inventories use exact decimal sums without unavailable plates', () => {
  const profile = {equipment:'plate-loaded machine', name:'Plate-Loaded Leg Press', grip:'feetStandard', fraction:0.7};
  expect(warmupPlan(73,profile,2.5,{plates:[7.5,2.5]})).toEqual({w:50,detail:'3×7.5+2.5/side'});
  expect(warmupPlan(30,{...profile,name:'Plate-Loaded Leg Extension',grip:''},2.5,{plates:[7,3.5]})).toEqual({w:21,detail:'3×7'});
  const smith = {equipment:'smith machine', fraction:0.7};
  expect(warmupPlan(47.5,smith,2.5,{bar:12.5,plates:[10,1.25]})).toEqual({w:32.5,detail:'10/side + bar'});
  expect(warmupPlan(12.5,smith,2.5,{bar:12.5,plates:[10]}).w).toBe('');
  expect(warmupPlan(50,smith,2.5,{plates:[10]}).w).toBe('');
  expect(preferredWarmup(50,smith,2.5,{w:25},{bar:12.5,plates:[10]}).w).toBe(32.5);
});

test('stack loading respects the individual machine starting weight or exact stack', () => {
  const profile = {equipment:'machine',fraction:0.65};
  expect(warmupPlan(42,profile,2.5,{start:7,increment:5}).w).toBe(27);
  expect(warmupPlan(42,profile,2.5,{start:12,increment:10}).w).toBe(32);
  expect(warmupPlan(42,profile,2.5,{stack:[8,16,24,32]}).w).toBe(24);
  expect(warmupPlan(7,profile,2.5,{start:7,increment:5}).w).toBe('');
});

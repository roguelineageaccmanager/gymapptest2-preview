import { expect, test } from 'vitest';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseDisplayName, exerciseId } from '../../js/domain/exercises.js';
import { getExerciseGuide, isSelectableGuideExercise } from '../../js/domain/exercise-guide-data.js';
import { guideAttachmentQuery, searchExerciseGuide } from '../../js/domain/exercise-guide-search.js';
import { attachmentLabel, needsSetup, needsAttachment, setupAttachments } from '../../js/domain/attachments.js';
import { getGuideMedia } from '../../js/domain/guide-media.js';
import { withLoggingSides, workingRowVolume } from '../../js/domain/exercise-logging.js';
import { defaultTarget, measurement } from '../../js/domain/measurement.js';
import { sanitizeLogs, workingSetProgress } from '../../js/domain/logs.js';
import { comparableRows } from '../../js/domain/set-setup.js';

const byName = name => CATALOG.find(e=>e.name===name);

test('every selectable exercise is the first guide result for its displayed name',()=>{
  const missing = CATALOG.filter(isSelectableGuideExercise)
    .filter(({name})=>searchExerciseGuide(exerciseDisplayName(name))[0]!==exerciseId(name));
  expect(missing.map(e=>e.name)).toEqual([]);
},15000);

test('free weights and rope exercises do not request cable hardware',()=>{
  for(const name of ['EZ-Bar Curl','Jump Rope','Rope Climb','Wrist Rotations with Straight Bar']){
    expect(guideAttachmentQuery(name),name).toBeNull();
  }
  expect(guideAttachmentQuery('rope triceps pushdown')?.id).toBe('rope');
  expect(searchExerciseGuide('Jump Rope',{equipment:'cable'})).toEqual([]);
  expect(searchExerciseGuide('EZ-Bar Curl',{equipment:'e-z curl bar'})[0]).toBe('ez bar curl');
});

test('continuous cardio uses time without converting previously entered reps',()=>{
  for(const name of ['Outdoor Cycling','Trail Running/Walking','Skating','Treadmill Jog','Walking, Treadmill']){
    expect(defaultTarget(name),name).toBe('600 s');
    expect(measurement({name})).toBe('seconds');
    expect(measurement({name,target:'8–12'})).toBe('reps');
    expect(measurement({name,target:'45 reps'})).toBe('reps');
    expect(byName(name).equipment).toBe(/treadmill/i.test(name)?'machine':'other');
  }
  for(const name of ['Box Jump','Jump Rope','Side Plank with Hip Lift'])expect(measurement({name})).toBe('reps');
});

test('one-sided stations use paired rows for new lifts only',()=>{
  for(const name of ['Cable Hip Adduction','Cable Hip Abduction','Cable Glute Kickback','Standing Leg Curl',
    'Cable Internal Rotation','Cable External Rotation','Shotgun Row','Bent Over Low-Pulley Side Lateral','Meadows Row']){
    const item=byName(name);
    expect(item.unilateral,name).toBe(true);
    const attachment=setupAttachments(name,true)[1];
    const old={name,attachment,sets:[{w:'20',r:'10',done:true},{w:'20',r:'8',done:true}]};
    const logs=sanitizeLogs({'2026-02-01':[{day:'Test',exercises:[old]}]});
    const legacy=logs['2026-02-01'][0].exercises[0];
    expect(workingSetProgress(legacy),name).toMatchObject({done:2,total:2});
    expect(comparableRows(logs,{name,attachment,unilateral:true}),name).toEqual([]);
    expect(comparableRows(logs,{name,attachment,unilateral:false}),name).toHaveLength(2);
  }
});

test('equipment filters follow the actual station',()=>{
  for(const [name,equipment] of [
    ['Assisted Dip','machine'],['Assisted Pull-Up','machine'],['Lunge Sprint','smith machine'],
    ['Plate Front Raise','weight plate'],['Car Drivers','weight plate'],
    ['Pendlay Row','barbell'],['Safety Bar Squat','barbell'],['Meadows Row','barbell'],
    ['Band Assisted Pull-Up','bands'],['Close-Grip EZ Bar Curl','e-z curl bar'],
  ]){
    expect(byName(name).equipment,name).toBe(equipment);
    expect(searchExerciseGuide(exerciseDisplayName(name),{equipment}),name).toContain(exerciseId(name));
  }
});

test('two-pulley pulldown needs two handles and legacy setups remain launchable',()=>{
  const name='Full Range-Of-Motion Lat Pulldown';
  expect(setupAttachments(name)).toEqual(['none','handles']);
  expect(getExerciseGuide(name).attachmentIds).toEqual(['handles']);
  expect(getGuideMedia('exercise',exerciseId(name),'handles').thumbnail).toContain('/positions/reviewed/agent3-cable/full-range-of-motion-lat-pulldown--handles-thumb.webp');
  expect(needsSetup({name,attachment:'handles'})).toBe(false);
  for(const e of [{name,attachment:'latbar'},{name:'Seated Cable Row',attachment:'ballgrips'}]){
    expect(needsSetup(e)).toBe(true);
    expect(needsAttachment(e)).toBe(false);
  }
  expect(needsAttachment({name,attachment:'none'})).toBe(true);
});

test('paired cable tools show quantities without changing the saved attachment ID',()=>{
  expect(attachmentLabel({name:'Cable Fly',attachment:'handle'})).toBe('2 D-handles');
  expect(attachmentLabel({name:'Single-Arm Cable Fly',attachment:'handle'})).toBe('D-handle');
  expect(attachmentLabel({name:'Cable Lateral Raise',attachment:'cuff'})).toBe('2 wrist cuffs');
  expect(attachmentLabel({name:'Pallof Press',attachment:'handle'})).toBe('D-handle');
  expect(attachmentLabel({name:'Alternating Cable Shoulder Press',attachment:'handle'})).toBe('2 D-handles');
});

test('cable guides have steps and independent machines use single-side instructions',()=>{
  for(const entry of CATALOG.filter(isSelectableGuideExercise)){
    const guide=getExerciseGuide(entry.name);
    if(entry.equipment==='cable')expect(guide.steps.length,entry.name).toBeGreaterThan(0);
    if(entry.modeVariantOf && entry.name.startsWith('Single-Arm ')){
      expect(guide.steps.join(' '),entry.name).toMatch(/one |each |working /i);
      expect(guide.steps.join(' '),entry.name).not.toMatch(/both hands|handles back|grasp the handles/i);
    }
  }
});

test('classifying dumbbell rows does not multiply the weights of older sets',()=>{
  const row={done:true,w:'20',r:'10'};
  for(const name of ['Chest-supported Row','Incline Bench Pull']){
    const prior={name,target:'8-12',sets:3};
    expect(workingRowVolume(prior,row)).toBe(200);
    expect(withLoggingSides(prior)).toMatchObject({unilateral:true,sets:6});
    expect(workingRowVolume(withLoggingSides(prior),row)).toBe(200);
  }
});

test('short machine titles keep independent log IDs and match the original search terms',()=>{
  for (const [name, title] of [
    ['Abdominal Crunch Machine','Abdominal Machine Crunch'], ['Total Abdominal Machine','Total Abdominal'],
    ['Machine Preacher Curls','Preacher Curls · Stack'], ['Seated Lumbar Extension Machine','Back Extensions'],
    ['Plate-Loaded Decline Chest Press','Wide Chest Press · Plate Loaded'],
  ]) {
    expect(exerciseDisplayName(name)).toBe(title);
    expect(searchExerciseGuide(title)[0]).toBe(exerciseId(name));
    expect(searchExerciseGuide(name)).toContain(exerciseId(name));
  }
  expect(searchExerciseGuide('stack low row')).toContain('machine low row');
  expect(searchExerciseGuide('stack')).not.toContain('treadmill run');
  expect(searchExerciseGuide('M5800')[0]).toBe('cable rear delt fly');
  expect(searchExerciseGuide('Lower Back Machine')[0]).toBe('seated lumbar extension machine');
  expect(searchExerciseGuide('spin bike')[0]).toBe('indoor cycling');
});

test('each treadmill mode can be picked, logged by time and recalled separately',async()=>{
  const {searchMovements, movementVersions} = await import('../../js/domain/movement-groups.js');
  const modes = query => movementVersions(searchMovements(query)[0].movement).map(x=>x.name);
  const names = modes('treadmill');
  expect(new Set(names)).toEqual(new Set(CATALOG.filter(e=>/treadmill/i.test(e.name)).map(e=>e.name)));
  expect(names).toHaveLength(19);
  expect(searchExerciseGuide('cardio')).toEqual(expect.arrayContaining(names.map(exerciseId)));
  expect(modes('curved treadmill')).toHaveLength(5);
  expect(modes('incline treadmill')).toHaveLength(3);
  expect(modes('manual treadmill')).toHaveLength(2);
  for (const name of names) {
    expect(modes(exerciseDisplayName(name)),name).toEqual([name]);
    expect(measurement({name})).toBe('seconds');
    expect(getExerciseGuide(name).steps.length).toBeGreaterThan(0);
    expect(getGuideMedia('exercise',exerciseId(name)).thumbnail).toBeTruthy();
  }
  expect(defaultTarget('Treadmill Sprint')).toBe('30 s');
  expect(defaultTarget('Walking, Treadmill')).toBe('600 s');
  expect(modes('preacher curls')).toEqual(expect.arrayContaining(['Machine Preacher Curls','Plate-Loaded Preacher Curl','Preacher Curl']));
});

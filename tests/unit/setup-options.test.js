import { sanitizeExercise } from '../../js/domain/plan.js';
import { exerciseLoad } from '../../js/domain/exercise-loads.js';
import { rankSetupKey } from '../../js/domain/ranks.js';
import { sanitizeLogs } from '../../js/domain/logs.js';
import { comparableRows, recordedSetup } from '../../js/domain/set-setup.js';
import { expect, test } from 'vitest';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId } from '../../js/domain/exercises.js';
import { setupAttachments, setupGrips, setupPositions, loggingPositions, positionTitle, attachmentFor, gripFor, needsGrip, needsSetup, GRIPS, attachmentArms, isMenuAttachment } from '../../js/domain/attachments.js';
import { guideAttachments } from '../../js/domain/guide-media.js';
import { isSelectableGuideExercise, getExerciseGuide } from '../../js/domain/exercise-guide-data.js';
import { acceptsGuideAttachment, searchExerciseGuide } from '../../js/domain/exercise-guide-search.js';

test('foot placements survive saving without mixing different leg press sets', () => {
  for (const name of ['Leg Press','Linear Leg Press','Plate-Loaded Leg Press']) {
    const options = setupPositions(name);
    expect(options).toEqual(['feetStandard','feetNarrow','feetWide','feetHigh','feetLow']);
    expect(positionTitle(name)).toBe('Foot placement');
    expect(setupPositions(name,undefined,true)).toEqual([]);
    expect(needsSetup({name})).toBe(true);
    expect(needsSetup({name,grip:'feetStandard'})).toBe(false);
    expect(sanitizeExercise({name,sets:3}).grip).toBeUndefined();
    const sets = options.map((grip,i)=>({w:80+i,r:8,done:true,setup:{grip,attachment:'',unilateral:false}}));
    const logs = sanitizeLogs({'2026-01-02':[{day:'Legs',exercises:[{name,sets}]}]});
    for (const [i,grip] of options.entries()) {
      const saved = sanitizeExercise({name,sets:3,grip});
      expect(saved.grip).toBe(grip);
      expect(comparableRows(logs,saved).map(row=>row.w)).toEqual([String(80+i)]);
    }
  }
  for (const name of ['Leg Extension','Single-Leg Press','Leg Press Calf Raise','Wide-Stance Leg Press']) {
    expect(setupPositions(name)).toEqual([]);
  }
});

test('every suggested setup has matching media, arm mode and a saved ID', () => {
  for (const {name, unilateral, defaultAttachment} of CATALOG) {
    const choices = setupAttachments(name, unilateral);
    const art = guideAttachments(exerciseId(name));
    expect(new Set(choices).size, name).toBe(choices.length);
    if (defaultAttachment) expect(choices, name).toContain(defaultAttachment);
    for (const id of choices.slice(1)) {
      expect(isMenuAttachment(id)).toBe(true);
      expect(attachmentFor(name,id), name).toBe(id);
      expect(art, name).toContain(id);
      const arms = attachmentArms(name,id);
      if (arms) expect(arms, name).toBe(unilateral ? 'one' : 'two');
    }
    for (const id of setupAttachments(name,true)) expect(attachmentFor(name,id), name).toBe(id);
    expect(setupGrips(name,undefined,true), name).toEqual([]);
    if (unilateral) expect(setupGrips(name), name).toEqual([]);
  }
});

test('pull-ups need no grip and saved assisted grips retain their own history and rank keys', () => {
  for (const {name} of CATALOG.filter(e => /pull-up/i.test(e.name) && isSelectableGuideExercise(e))) {
    expect(loggingPositions(name),name).toEqual([]);
    expect(needsSetup({name}),name).toBe(false);
    expect(exerciseLoad({name}).complete,name).toBe(true);
    expect(sanitizeExercise({name,sets:3}).grip,name).toBeUndefined();
  }
  for (const name of ['Assisted Pull-Up','Assisted Pull-Ups']) {
    const grips = ['neutral','overhand','underhand'];
    const sets = grips.map(grip=>({w:'15',r:'8',done:true,setup:{grip,attachment:'',unilateral:false}}));
    const logs = sanitizeLogs({'2026-01-01':[{day:'Pull',exercises:[{name,grip:'overhand',sets}]}]});
    expect(logs['2026-01-01'][0].exercises[0]).toMatchObject({name,grip:'overhand'});
    const keys = new Set([rankSetupKey({name})]);
    for (const grip of grips) {
      const saved = sanitizeExercise({name,grip,sets:3});
      expect(saved).toMatchObject({name,grip});
      expect(exerciseLoad(saved).complete).toBe(true);
      expect(comparableRows(logs,saved).map(row=>row.setup.grip)).toEqual([grip]);
      keys.add(rankSetupKey(saved));
    }
    expect(keys.size).toBe(4);
  }
});

test('grip choices follow the specific pulldown hardware', () => {
  expect(setupAttachments('Single-Arm Lat Pulldown')).toEqual(['none','handle','softhandle']);
  expect(setupGrips('Single-Arm Lat Pulldown','handle')).toEqual([]);
  expect(setupGrips('Lat Pulldown','neutralhandle')).toEqual([]);
  expect(setupGrips('Lat Pulldown','latbar')).toContain('underhand');
  expect(setupGrips('Plate-Loaded Pulldown')).toContain('neutral');
  expect(setupAttachments('Upright Cable Row')).toEqual(['none','bar','rope']);
  expect(setupAttachments('Seated Cable Row')[1]).toBe('neutralhandle');
});

test('old combinations remain readable without offering them for new workouts', () => {
  expect(searchExerciseGuide('lying cable curl')).not.toContain('lying cable curl');
  expect(getExerciseGuide('Lying Cable Curl')).toBeTruthy();
  expect(attachmentFor('Lying Cable Curl','rope')).toBe('rope');
  expect(gripFor('Single-Arm Lat Pulldown','wide')).toBe('wide');
  expect(attachmentFor('Lat Pulldown','ballgrips')).toBe('ballgrips');
  for (const e of CATALOG.filter(isSelectableGuideExercise)) {
    expect(setupAttachments(e.name)).not.toContain('liftingstraps');
    if (/curl/i.test(e.name) && !/rope hammer/i.test(e.name)) expect(setupAttachments(e.name)).not.toContain('rope');
  }
});

test('row handle widths survive plan storage and only recall their own sets', () => {
  for (const name of ['Machine Low Row','Machine High Row','Plate-Loaded Low Row',
    'Plate-Loaded Row','Iso-Lateral Row Machine','T-Bar Row','Lying T-Bar Row']) {
    // Earlier plans used these IDs, including on machines with more specific handles now.
    expect(setupGrips(name,undefined,true)).toEqual([]);
    const sets = ['close','wide'].map((grip,i) => ({
      done:true, w:50-i*15, r:8, setup:{grip,unilateral:false},
    }));
    const logs = {'2026-01-01':[{day:'Back',exercises:[{name,sets}]}]};
    for (const row of sets) {
      const exercise = sanitizeExercise({name,sets:3,grip:row.setup.grip});
      expect(exercise.grip).toBe(row.setup.grip);
      expect(comparableRows(logs,exercise)).toEqual([row]);
    }
  }
  expect(setupGrips('Seated Cable Row','neutralhandle')).toEqual([]);
  expect(setupGrips('Single-Arm Plate-Loaded Row')).toEqual([]);
});

test('all grip menus require a real choice, with a plan and history round trip', () => {
  for (const {name,unilateral} of CATALOG.filter(isSelectableGuideExercise)) {
    const choices = setupAttachments(name,unilateral).slice(1);
    for (const attachment of choices.length ? choices : [undefined]) {
      const exercise = {name,attachment,unilateral,sets:3};
      const grips = setupGrips(name,attachment,unilateral);
      expect(grips, name).not.toContain('default');
      expect(new Set(grips).size, name).toBe(grips.length);
      expect(needsGrip(exercise), name).toBe(loggingPositions(name,attachment,unilateral).length > 0);
      if (!grips.length) continue;
      expect(grips.length, name).toBeGreaterThan(1);
      expect(needsSetup({...exercise,grip:'default'}),name).toBe(true);
      for (const grip of grips) {
        expect(GRIPS[grip],name).toBeTruthy();
        expect(GRIPS[grip]).not.toMatch(/[()]/);
        const plan = sanitizeExercise({...exercise, grip});
        expect(plan.grip,name).toBe(grip);
        expect(needsSetup(plan),name).toBe(false);
        const sets = grips.map((id,i)=>({w:10+i,r:8,done:true,setup:{grip:id,attachment:attachment||'',unilateral:false}}));
        const logs = {'2026-01-01':[{day:'Test',exercises:[{...plan,sets}]}]};
        expect(comparableRows(logs,plan),name).toEqual([sets[grips.indexOf(grip)]]);
        const saved = sanitizeLogs(JSON.parse(JSON.stringify(logs)));
        expect(sanitizeLogs(saved),name).toEqual(saved);
        expect(comparableRows(saved,plan).map(row=>row.setup.grip),name).toEqual([grip]);
      }
    }
  }
});

test('press handles, row widths and detachable cables have different controls', () => {
  for (const name of ['Machine Shoulder Press','Plate-Loaded Shoulder Press','Chest Press Machine',
    'Machine Incline Chest Press','Plate-Loaded Incline Chest Press','Machine Decline Chest Press',
    'Plate-Loaded Decline Chest Press','Plate-Loaded Chest Press']) {
    expect(setupGrips(name),name).toEqual(expect.arrayContaining(['neutral','overhand']));
    expect(setupAttachments(name),name).toEqual([]);
  }
  expect(setupGrips('Plate-Loaded Wide Row')).toEqual(['wideNeutral','wideOverhand']);
  expect(setupGrips('Rear Delt Row Machine')).toContain('overhand');
  expect(setupGrips('Reverse Pec Deck')).toEqual(['neutral','overhand']);
  for (const name of ['Single-Arm Machine Low Row','Smith Machine Bench Press','Single-Arm Chest Press Machine',
    'Leg Press','Chest-supported Row','Cable Chest Press','Seated Cable Row']) expect(setupGrips(name),name).toEqual([]);
});

test('technique text agrees with arm mode and does not prescribe an incompatible grip',()=>{
  const steps = name => getExerciseGuide(name).steps.join(' ');
  expect(steps('Single-Arm Cable Fly')).toMatch(/one pulley/);
  expect(steps('Single-Arm Cable Fly')).not.toMatch(/each hand|both pulleys/);
  expect(steps('T-Bar Row')).toMatch(/both hands/);
  expect(steps('Seated Cable Row')).not.toMatch(/V-bar/);
  for(const name of ['Machine High Row','Chest Press Machine','Plate-Loaded Shoulder Press']){
    expect(steps(name),name).toMatch(/handle|hand position/);
    expect(steps(name),name).not.toMatch(/pronated grip|palms-down grip/i);
  }
});

test('row handles describe distinct physical positions without overlapping labels', () => {
  for (const name of ['Machine Low Row','Plate-Loaded Low Row','T-Bar Row','Lying T-Bar Row','T-Bar Row Kelso Shrug']) {
    expect(setupGrips(name),name).toEqual(['close','wide']);
  }
  for (const name of ['Plate-Loaded Row','Iso-Lateral Row Machine']) {
    expect(setupGrips(name),name).toEqual(['closeNeutral','wideNeutral','closeOverhand','wideOverhand']);
  }
  expect(setupGrips('Machine High Row')).toEqual(['neutral','overhand','semiUnderhand']);
  for (const attachment of ['neutralhandle','mediumhandle','widehandle','rope']) {
    expect(setupGrips('Seated Cable Row',attachment)).toEqual([]);
  }
  expect(setupGrips('Seated Cable Row','bar')).toEqual(['overhand','underhand']);
  expect(needsSetup({name:'Seated Cable Row',attachment:'bar'})).toBe(true);
  expect(needsSetup({name:'Seated Cable Row',attachment:'bar',grip:'wide'})).toBe(true);
  expect(needsSetup({name:'Seated Cable Row',attachment:'bar',grip:'underhand'})).toBe(false);
});

test('older sets without a grip only inherit it for matching hardware and arm mode',()=>{
  const name='Seated Cable Row';
  const exercise={name,attachment:'bar',grip:'underhand',sets:[
    {done:true,w:'30',r:'10',setup:{attachment:'neutralhandle',unilateral:false}},
    {done:true,w:'45',r:'8',setup:{attachment:'bar',unilateral:false}},
    {done:true,w:'50',r:'8',setup:{attachment:'bar',unilateral:false,grip:'overhand'}},
  ]};
  const logs=sanitizeLogs({'2026-01-02':[{day:'Back',exercises:[exercise]}]});
  const weights=selection=>comparableRows(logs,{name,...selection}).map(row=>Number(row.w));
  expect(weights({attachment:'neutralhandle'})).toEqual([30]);
  expect(weights({attachment:'bar',grip:'underhand'})).toEqual([45]);
  expect(weights({attachment:'bar',grip:'overhand'})).toEqual([50]);
  expect(recordedSetup({name:'Machine Low Row',grip:'wide'},
    {setup:{attachment:'',unilateral:true}}).grip).toBe('default');
  expect(recordedSetup({name:'Wide-Grip Lat Pulldown'},
    {setup:{attachment:'neutralhandle',unilateral:false}}).grip).toBe('default');
});

test('legacy setups are readable without allowing stale hardware on new exercises',()=>{
  const retired={name:'Lat Pulldown',attachment:'ballgrips',sets:3};
  expect(sanitizeExercise(retired).attachment).toBe('ballgrips');
  expect(needsSetup(retired)).toBe(true);
  expect(acceptsGuideAttachment(retired,'none')).toBe(false);
  expect(needsSetup({name:'Lat Pulldown',attachment:'latbar',unilateral:true})).toBe(true);
  const curl={name:'Cable Curl',attachment:'softhandle',unilateral:true,sets:4};
  expect(setupAttachments(curl.name,true)).toContain('softhandle');
  expect(sanitizeExercise(curl).attachment).toBe('softhandle');
  expect(needsSetup(curl)).toBe(false);
  expect(needsSetup({...curl,unilateral:false})).toBe(true);
});

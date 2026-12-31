import {describe, expect, it} from 'vitest';
import {exerciseLoad} from '../../js/domain/exercise-loads.js';
import {entryKilograms, loadHistoryRows, weightPickerOptions, programmedWarmups, progressionLoad} from '../../js/domain/weight-picker.js';
import {withStackStep} from '../../js/domain/load-equipment.js';
import {preferredWarmup, warmupPlan, warmupProfile} from '../../js/domain/auto-warmup.js';
import {effectiveLoadKg, workingRowVolume} from '../../js/domain/exercise-logging.js';
import {defaultTarget, measurement} from '../../js/domain/measurement.js';
import {cleanSettings, trainingIncrease} from '../../js/domain/settings.js';
import {CATALOG} from '../../js/domain/catalog.js';
import {exerciseId} from '../../js/domain/exercises.js';
import {EXERCISE_LOAD_DATA} from '../../js/domain/exercise-load-data.js';

const gym = profile => cleanSettings({loadEquipment:{other:{unit:'kg',...profile}}});
const stock = gym({bar:20,ezBar:8,plates:[5,10],counts:{5:2,10:2},
  dumbbellRack:[5,10,15,20,25,30],kettlebellRack:[4,8,12,16]});
const bench = {name:'Barbell Bench Press'};
const press = {name:'Flat Dumbbell Bench Press'};
const lowRow = {name:'Machine Low Row',grip:'close'};
const row = w => ({w:String(w),r:'8',done:true});
const session = (exercise,...loads) => ({exercises:[{...exercise,sets:loads.map(row)}]});
const weights = plan => plan.values.map(v=>v.value);
const warm = plan => plan.warmups.map(v=>v.value);

describe('machine steps',()=>{
  const leg = {name:'Leg Press',grip:'feetStandard'};
  const first = (lift,settings={}) => weights(weightPickerOptions(lift,settings,{ceilingKg:120})).slice(0,3);
  it('distinguishes marked stacks from plates, incomplete setups and assistance',()=>{
    expect(first(leg)).toEqual([10,20,30]);
    expect(first({name:'Linear Leg Press',grip:leg.grip})).toEqual([]);
    expect(first({name:'Plate-Loaded Leg Press',grip:leg.grip},{gymPlates:[20]})).toEqual([40,80,120]);
    expect(first({name:'Leg Press'})).toEqual([]);
    for (const name of ['Leg Extension','Seated Leg Curl','Chest Press Machine','Wide-Grip Lat Pulldown']) {
      const lift = name === 'Chest Press Machine' ? {name,grip:'neutral'} : {name};
      expect(first(lift),name).toEqual([5,10,15]);
    }
    expect(first({name:'Machine Lateral Raise'})).toEqual([2.5,5,7.5]);
    expect(first({name:'Cable Lateral Raise',attachment:'handle'})).toEqual([2.5,5,7.5]);
    expect(weightPickerOptions({name:'Assisted Pull-Up'},{},{workingKg:60}).warmups).toEqual([]);
    const plan = weightPickerOptions(leg,{},{workingKg:160});
    expect(programmedWarmups(plan,[null,null]).map(row=>row.kg)).toEqual([80,120]);
  });

  it('keeps per-gym steps through settings cleanup, leaves other lifts and legacy overrides alone',()=>{
    const settings = {machineLoads:{'barbell bench press':{bar:15}},gymPlates:[5],progressIncreaseKg:2.5};
    const changed = cleanSettings(withStackStep(settings,exerciseLoad(leg),7.5));
    expect(first(leg,changed)).toEqual([7.5,15,22.5]);
    expect(first(leg,{...changed,locationId:'injoy-nord'})).toEqual([10,20,30]);
    expect(first(bench,changed)).toEqual([15,25,35]);
    expect(first(leg,settings)).toEqual([10,20,30]);
    expect(trainingIncrease(changed,leg)).toBe(7.5);
    expect(trainingIncrease({...changed,progressSuggestions:false},leg)).toBe(0);
    expect(warm(weightPickerOptions(leg,changed,{workingKg:90}))).toEqual([67.5]);
    for (const bad of [0,-5,1.234,NaN]) expect(withStackStep(settings,exerciseLoad(leg),bad)).toBe(settings);
  });

  it('keeps exact lists, maximums, add-ons, starts and native pounds when changing step',()=>{
    const rule = exerciseLoad(leg);
    const settings = gym({unit:'lb',overrides:{
      [rule.key]:{start:15,increment:10,max:30,addons:[1]},[rule.id]:{stack:[12,19,30]},
    }});
    const changed = withStackStep({...settings,weightUnit:'lb',progressIncreaseKg:2.5},rule,5);
    expect(weights(weightPickerOptions(leg,changed))).toEqual([15,16,20,21,25,26,30]);
    const hint = {last:entryKilograms(15,'lb'),step:trainingIncrease(changed,leg)};
    expect(progressionLoad(leg,changed,hint)).toBe(20);
    const exact = gym({overrides:{[rule.id]:{stack:[12,19,30]}}});
    expect(withStackStep(exact,rule,10)).toBe(exact);
    const logs = {'2026-03-10':[session(leg,77.5)]};
    expect(loadHistoryRows(leg,{}, {logs})[0].w).toBe('77.5');
  });
});

describe('exercise load conventions',()=>{
  it('maps every canonical catalogue ID and leaves custom exercises on exact entry',()=>{
    const ids = new Set(CATALOG.map(e=>exerciseId(e.name)));
    expect(new Set(EXERCISE_LOAD_DATA.keys())).toEqual(ids);
    for (const e of CATALOG) expect(exerciseLoad(e).id).toBe(exerciseId(e.name));
    const unknown=weightPickerOptions({name:'Custom shoulder exercise'},stock,{workingKg:20});
    expect(unknown).toMatchObject({values:[],warmups:[],exactAllowed:true});
  });

  it('reports the whole loaded bar and only uses confirmed bar weights',()=>{
    expect(exerciseLoad(bench).convention).toBe('bar-included');
    expect(weights(weightPickerOptions(bench,stock))).toEqual([20,30,40,50]);
    expect(weights(weightPickerOptions({name:'EZ-Bar Curl'},stock))).toEqual([8,18,28,38]);
    expect(weightPickerOptions({name:'Smith Machine Bench Press'},stock).values).toEqual([]);
    expect(weightPickerOptions({name:'T-Bar Row',grip:'wide'},stock).values).toEqual([]);
    const special=gym({bar:20,plates:[5],counts:{5:2},overrides:{'t bar row':{bar:10}}});
    expect(weights(weightPickerOptions({name:'T-Bar Row',grip:'wide'},special))).toEqual([10,15,20]);
    expect(weightPickerOptions(bench,{gymPlates:[10]},{workingKg:80}).warmups).toEqual([]);
  });

  it('distinguishes one working side, balanced pairs and two hand-held plates',()=>{
    const config = gym({plates:[5,10],counts:{5:1,10:2}});
    const both = {name:'Plate Loaded Row',grip:'closeNeutral'};
    const single = {name:'Single Arm Plate Loaded Row',grip:'closeNeutral'};
    expect(weights(weightPickerOptions(both,config))).toEqual([20]);
    expect(weights(weightPickerOptions(single,config))).toEqual([5,10,15,20,25]);
    expect(weights(weightPickerOptions({name:'Svend Press'},config))).toEqual([20]);
    const ambiguous = weightPickerOptions({name:'Single Leg Plate Loaded Leg Press'},config,{workingKg:90});
    expect(ambiguous.rule.issue).toMatch(/sled/);
    expect(ambiguous.values).toEqual([]);
  });

  it('keeps new per-hand rows distinct from shared or older combined totals',()=>{
    expect(exerciseLoad(press)).toMatchObject({unilateral:true,convention:'per-dumbbell'});
    expect(exerciseLoad({name:'Dumbbell Goblet Squat'}).convention).toBe('shared-dumbbell');
    const old = {name:'Chest-supported Row',unilateral:false};
    expect(weightPickerOptions(old,stock,{historical:true,currentKg:24})).toMatchObject({
      label:'kg total',values:[],warmups:[],currentKg:24,exactAllowed:true});
    expect(workingRowVolume(old,row(24))).toBe(192);
    expect(exerciseLoad({name:'Double Kettlebell Push Press'}).convention).toBe('per-kettlebell');
    expect(weights(weightPickerOptions({name:'Kettlebell Swing'},stock))).toEqual([4,8,12,16]);
  });

  it('records only added kg for pull-ups and keeps unknown body mass out of assistance',()=>{
    const pull = {name:'Pull-Up'}, assist={name:'Assisted Pull-Up',grip:'neutral'};
    const plan=weightPickerOptions(pull,stock,{workingKg:10});
    expect(plan.values[0]).toMatchObject({value:0,detail:'Bodyweight only'});
    expect(plan.label).toBe('Added kg');
    expect(plan.warmups).toEqual([]);
    expect(effectiveLoadKg(pull,10)).toBe(10);
    expect(effectiveLoadKg({...pull,bodyWeightKg:70},10)).toBe(80);
    expect(effectiveLoadKg(assist,20)).toBe(0);
    expect(effectiveLoadKg({...assist,bodyWeightKg:70},20)).toBe(50);
    const pins=gym({overrides:{'assisted pull up':{stack:[10,20,30]}}});
    const assisted=weightPickerOptions(assist,pins,{workingKg:30});
    expect(assisted.label).toBe('Assist kg');
    expect(weights(assisted)).toEqual([10,20,30]);
    expect(assisted.warmups).toEqual([]);
  });

  it('skips numeric suggestions for bands, distance and cardio, and preserves earlier rep counts',()=>{
    for (const name of ['Band Assisted Pull-Up','Side Hop Sprint','Outdoor Run','Rowing Machine']) {
      expect(weightPickerOptions({name},stock,{workingKg:30})).toMatchObject({
        values:[],warmups:[],exactAllowed:false});
    }
    for (const name of ['Plank','Crucifix','Isometric Chest Squeezes']) {
      expect(defaultTarget(name)).toMatch(/ s$/);
      expect(exerciseLoad({name}).measurement).toBe('seconds');
      expect(measurement({name,target:'8'},false)).toBe('reps');
      expect(weightPickerOptions({name},stock,{workingKg:20}).warmups).toEqual([]);
    }
    expect(measurement({name:'Crucifix',target:'8–12'})).toBe('reps');
    expect(weights(weightPickerOptions({name:'Plank'},stock))).toEqual([0]);
  });
});

describe('one set of achievable weights for history, the picker and warm-ups',()=>{
  it('builds a leg press in stages without temporary plates, including when 25s are available',()=>{
    const lift = {name:'Linear Leg Press',grip:'feetStandard'};
    for (const plates of [[5,10,20],[0.5,1,1.25,2.5,5,10,15,20,25]]) {
      const settings = gym({plates});
      const plan = weightPickerOptions(lift,settings,{workingKg:120});
      expect(plan.values.find(v=>v.kg===120).detail).toBe('3×20/side');
      expect(plan.warmups).toMatchObject([{kg:80,detail:'2×20/side'}]);
      expect(weights(plan)).toContain(90);
      expect(warm(weightPickerOptions(lift,settings,{workingKg:120,preference:{from:120,w:90}}))).toEqual([90]);
      const next = weightPickerOptions(lift,settings,{workingKg:160,fractions:[0.3,0.5,0.75]});
      expect(next.values.find(v=>v.kg===160).detail).toBe('4×20/side');
      expect(next.warmups.map(v=>v.detail)).toEqual(['20/side','2×20/side','3×20/side']);
      expect(warm(weightPickerOptions(lift,settings,{workingKg:160,excludeKg:[120]}))).toEqual([80]);
    }
  });

  it('counts usable pairs and allows a single smaller plate when the working load uses just one',()=>{
    const lift = {name:'Plate-Loaded Leg Press',grip:'feetStandard'};
    const settings = gym({plates:[5,10,20,25],counts:{5:6,10:4,20:5,25:1}});
    const plan = weightPickerOptions(lift,settings,{workingKg:120});
    expect(plan.values.find(v=>v.kg===120).detail).toBe('2×20+2×10/side');
    expect(plan.warmups).toMatchObject([{kg:80,detail:'2×20/side'}]);
    expect(weightPickerOptions(lift,settings,{workingKg:40}).warmups).toMatchObject([{kg:20,detail:'10/side'}]);
    // Outside this inventory, keep the closest achievable load without
    // claiming the app knows which plates are on the sled.
    expect(warm(weightPickerOptions(lift,settings,{workingKg:121}))).toEqual([90]);
    expect(weightPickerOptions({name:'Single Arm Plate Loaded Row',grip:'closeNeutral'},
      settings,{workingKg:60}).warmups).toMatchObject([{kg:40,detail:'2×20'}]);
  });

  it('keeps the bar in every stage with lb rounding or mixed bar and plate units',()=>{
    const imperial = {...gym({unit:'lb',bar:45,plates:[2.5,5,10,25,45]}),weightUnit:'lb'};
    const pounds = weightPickerOptions(bench,imperial,{workingKg:entryKilograms(315,'lb')});
    expect(pounds.warmups).toMatchObject([{value:225,detail:'2×45/side + bar'}]);
    const mixed = {...gym({unit:'lb',bar:45}),gymPlates:[1.25,2.5,5,10,20]};
    const plan = weightPickerOptions(bench,mixed,{workingKg:entryKilograms(45,'lb')+120});
    expect(plan.warmups).toMatchObject([{kg:100.41165665,detail:'2×20/side + bar'}]);
  });

  it('updates a leg press on a new first working load even if an old warm-up is available',()=>{
    const config = gym({plates:[5,10,20],overrides:{'leg press':{stack:[40,80,120,160]}}});
    for (const name of ['Leg Press','Linear Leg Press','Plate-Loaded Leg Press']) {
      const lift = {name,grip:'feetStandard'};
      const logs = {'2026-03-04':[session(lift,120)]};
      const preference = {from:120,w:80};
      expect(warm(weightPickerOptions(lift,config,{logs,preference}))).toEqual([80]);
      const workingRows = [row(160),row(120)];
      const plan = weightPickerOptions(lift,config,{logs,preference,workingRows});
      expect(plan.workingKg).toBe(160);
      expect(warm(plan)).toEqual([120]);
      expect(warm(weightPickerOptions(lift,config,{workingRows:[row(40)],preference})))
        .toEqual(name === 'Leg Press' ? [] : [20]);
    }
    const linear = {name:'Linear Leg Press',grip:'feetStandard'};
    expect(warm(weightPickerOptions(linear,gym({plates:[10]}),{workingKg:120}))).toEqual([80]);
    expect(warm(weightPickerOptions(linear,gym({plates:[20],counts:{20:4}}),{workingKg:160}))).toEqual([80]);
    expect(warm(weightPickerOptions(linear,{}, {workingKg:160}))).toEqual([]);
    expect(warm(weightPickerOptions(bench,gym({bar:20,plates:[1]}),{workingKg:160}))).toEqual([112]);
  });

  it('does not select a first-use weight or manufacture stock',()=>{
    expect(weightPickerOptions(press,stock)).toMatchObject({workingKg:null,selectedIndex:-1,warmups:[]});
    expect(weightPickerOptions(press,{}, {workingKg:20})).toMatchObject({
      values:[],warmups:[],exactAllowed:true,reason:'exact-only'});
    expect(weightPickerOptions(bench,stock,{workingKg:20}).warmups).toEqual([]);
    expect(weightPickerOptions(bench,{...stock,autoWarmup:false},{workingKg:50}).warmups).toEqual([]);
  });

  it('includes the full known inventory even when the last pin or plate pair is high',()=>{
    const complete=gym({bar:20,plates:[20],counts:{20:9},
      overrides:{'machine low row':{start:2,increment:2,max:110}}});
    expect(weights(weightPickerOptions(bench,complete))).toEqual([20,60,100,140,180]);
    expect(weights(weightPickerOptions(lowRow,complete)).at(-1)).toBe(110);
  });

  it('round-trips lb, even when equipment units differ from workout display',()=>{
    const pounds = {...gym({unit:'lb',dumbbellRack:[10,15,20,25,30]}),weightUnit:'lb'};
    const currentKg = entryKilograms('25','lb');
    const picked=weightPickerOptions(press,pounds,{currentKg,workingKg:currentKg});
    expect(currentKg).toBe(11.339809);
    expect(picked.selectedIndex).toBe(3);
    expect(weights(picked)).toEqual([10,15,20,25,30]);
    expect(warm(picked)).toEqual([20]);
    const metric = weightPickerOptions(press,{...pounds,weightUnit:'kg'},{currentKg,workingKg:currentKg});
    expect(metric.warmups[0].kg).toBe(picked.warmups[0].kg);
    expect(metric.selectedIndex).toBe(3);
    expect(entryKilograms('26','lb')).toBe(11.793402);
    expect(entryKilograms('19.75','kg')).toBe(19.75);
    for (const bad of [null,NaN,'','  ','-5','2x',Infinity]) expect(entryKilograms(bad)).toBeNull();
  });

  it('requires explicit hardware and positions and separates saved pin sequences',()=>{
    const cable = {name:'Seated Cable Row',attachment:'bar',grip:'overhand'};
    const variant = {...cable,grip:'underhand'};
    const config = gym({overrides:{
      'seated cable row':{start:7,increment:5,max:24},
      [exerciseLoad(variant).key]:{stack:[5,12,16,30]},
    }});
    for (const incomplete of [{name:cable.name},{...cable,grip:''},{name:'Leg Press'}, {...lowRow,grip:'default'}]) {
      expect(weightPickerOptions(incomplete,config,{workingKg:30})).toMatchObject({
        reason:'select-setup',values:[],warmups:[]});
    }
    expect(weights(weightPickerOptions(cable,config))).toEqual([7,12,17,22]);
    expect(weights(weightPickerOptions(variant,config))).toEqual([5,12,16,30]);
    const logs = {'2026-03-10':[session(cable,22)]};
    expect(weightPickerOptions(variant,config,{logs}).workingKg).toBeNull();
    expect(weightPickerOptions({...cable,attachment:'neutralhandle',grip:''},config,{logs}).workingKg).toBeNull();
    expect(weightPickerOptions(cable,config,{logs}).workingKg).toBe(22);
  });

  it('uses the latest comparable session, ignores future, edited and other gym sessions, and rechecks stock',()=>{
    const logs = {
      '2026-03-01':[session(lowRow,20)],
      '2026-03-02':[session({...lowRow,grip:'wide'},10)],
      '2026-03-03':[{...session(lowRow,10),locationId:'fitinn-liebenau'}],
      '2026-03-04':[{...session(lowRow,25),id:'active'}],
      '2026-03-05':[session(lowRow,30)],
    };
    const context = {logs,date:'2026-03-04',excludeSessionId:'active'};
    const station = stack => ({unit:'kg',overrides:{'machine low row':{stack}}});
    const config = cleanSettings({loadEquipment:{other:station([10,20,25,30]),
      'mcfit-center-west':station([5,15,25])}});
    expect(weightPickerOptions(lowRow,config,context)).toMatchObject({source:'history',workingKg:20});
    const changed = {...config,locationId:'mcfit-center-west'};
    expect(weightPickerOptions(lowRow,changed,context)).toMatchObject({source:null,warmups:[]});
    expect(loadHistoryRows(lowRow,changed,context)[0].w).toBe('');
    expect(loadHistoryRows(lowRow,changed,{...context,displayOnly:true})[0].w).toBe('20');
    expect(logs['2026-03-01'][0].exercises[0].sets[0].w).toBe('20');
    const current = weightPickerOptions(lowRow,changed,{...context,workingRows:[row(24)]});
    expect(current.source).toBe('working');
    expect(warm(current)).toEqual([15]);
  });

  it('separates sides and rejects a different setup in an active draft',()=>{
    const logs={'2026-01-20':[session({...press,unilateral:true},20,30)]};
    expect(weightPickerOptions(press,stock,{logs,side:'R'}).workingKg).toBe(30);
    expect(weightPickerOptions(press,stock,{logs,side:'L'}).workingKg).toBe(20);
    const workingRows=[{...row(100),setup:{grip:'wide'}},row(25)];
    expect(weightPickerOptions(lowRow,{}, {workingRows}).workingKg).toBe(25);
    expect(weightPickerOptions(press,stock,{logs,workingRows:[row(0)],side:'L'}).warmups).toEqual([]);
  });

  it('honors eligible saved warm-ups, removes repeated pins and never promotes a warm-up to work weight',()=>{
    const config=gym({overrides:{'machine low row':{stack:[5,10,20,35]}}});
    const profile=warmupProfile(lowRow);
    const plan=weightPickerOptions(lowRow,config,{workingKg:35,fractions:[0.3,0.31,0.65,0.9,1,1.3]});
    expect(warm(plan)).toEqual([10,20]);
    expect(warm(weightPickerOptions(lowRow,config,{workingKg:35,excludeKg:[20]}))).toEqual([10]);
    for (const w of [5,17,35]) {
      const expected = w===5 ? 5 : 20;
      const chosen=weightPickerOptions(lowRow,config,{workingKg:35,preference:{w}});
      expect(warm(chosen)).toEqual([expected]);
      expect(preferredWarmup(35,profile,3,{w},{settings:config}).w).toBe(expected);
    }
    expect(warmupPlan(35,profile,3,{settings:config}).w).toBe(20);
    for (const exercise of [press,bench,{name:'Kettlebell Swing'},{name:'EZ-Bar Curl'}]) {
      const result = weightPickerOptions(exercise,stock,{workingKg:30});
      expect(result.values).toContainEqual(result.warmups[0]);
      expect(result.warmups[0].kg).toBeLessThan(30);
      expect(warmupPlan(30,warmupProfile(exercise),3,{settings:stock}).w).toBe(result.warmups[0].kg);
    }
  });
});

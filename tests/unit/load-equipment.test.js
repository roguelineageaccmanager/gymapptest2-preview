import {describe, expect, it} from 'vitest';
import {CATALOG} from '../../js/domain/catalog.js';
import {exerciseId} from '../../js/domain/exercises.js';
import {exerciseLoad} from '../../js/domain/exercise-loads.js';
import {cleanMachineLoads, equipmentSpec, equipmentValues, gymPlateInventory} from '../../js/domain/load-equipment.js';
import {toKg} from '../../js/domain/load-values.js';
import {switchLocation} from '../../js/domain/locations.js';
import {cleanSettings} from '../../js/domain/settings.js';
import {weightPickerOptions} from '../../js/domain/weight-picker.js';

const choices = (rule,settings) => equipmentValues(equipmentSpec(rule,settings),100).map(row => row.kg);

describe('saved equipment', () => {
  it('uses the same plates in Training and the picker without carrying sizes between gyms', () => {
    const leg = exerciseLoad({name:'Linear Leg Press',grip:'feetStandard'});
    const settings = cleanSettings({locationId:'injoy-nord',gymPlates:[10],
      plateInventories:{'fitinn-liebenau':[5],other:[]},
      loadEquipment:{'injoy-nord':{unit:'lb',plates:[25],counts:{25:2}}}});
    const inventory = gymPlateInventory(settings);
    expect(inventory).toEqual({unit:'lb',plates:[25],counts:{25:2},fromEquipment:true});
    expect(equipmentSpec(leg,settings)).toMatchObject({unit:inventory.unit,plates:inventory.plates,counts:inventory.counts});
    expect(gymPlateInventory(settings,'fitinn-liebenau').plates).toEqual([5]);
    expect(gymPlateInventory(settings,'').plates).toEqual([]);
    expect(gymPlateInventory(settings,'injoy-ost').plates).toBeUndefined();
    delete settings.loadEquipment['injoy-nord'];
    expect(gymPlateInventory(settings).plates).toEqual([10]);
    delete settings.gymPlates;
    settings.locationId = 'fitinn-liebenau';
    expect(equipmentSpec(leg,settings).plates).toEqual(gymPlateInventory(settings).plates);
  });

  it('retains every previously valid machine and bar profile without changing the new logging rules', () => {
    const equipment = new Map(CATALOG.map(entry => [exerciseId(entry.name),entry.equipment]));
    for (const [id,type] of equipment) {
      if (['barbell','smith machine'].includes(type)) {
        expect(cleanMachineLoads({[id]:{bar:0}}),id).toEqual({[id]:{bar:0}});
      } else if (['machine','cable'].includes(type)) {
        const pins = {stack:[10,5,10,0],start:2,increment:3};
        expect(cleanMachineLoads({[id]:pins}),id).toEqual({[id]:{stack:[5,10]}});
        expect(cleanMachineLoads({[id]:{...pins,stack:[]}}),id).toEqual({[id]:{start:2,increment:3}});
      }
    }
    const settings = cleanSettings({machineLoads:{'treadmill run':{stack:[5,10]},'weighted sissy squat':{bar:25}}});
    expect(weightPickerOptions({name:'Treadmill Run'},settings).values).toEqual([]);
    expect(weightPickerOptions({name:'Weighted Sissy Squat'},settings).values).toEqual([]);
  });

  it('round-trips an inventory spanning all bar and stack IDs without the old global limit', () => {
    const overrides = {};
    for (const entry of CATALOG) {
      const {id,kind} = exerciseLoad(entry);
      if (['barbell','smith','ez-bar'].includes(kind)) overrides[id] = {bar:15};
      if (['stack','cable','assistance'].includes(kind)) overrides[id] = {stack:[5,10]};
    }
    expect(Object.keys(overrides).length).toBeGreaterThan(200);
    const settings = cleanSettings({loadEquipment:{other:{unit:'kg',overrides}}});
    expect(settings.loadEquipment.other.overrides).toEqual(overrides);
  });

  it('keeps global kg profiles on file and isolates a configured gym, including a cleared override', () => {
    const leg = exerciseLoad({name:'Leg Press',grip:'feetStandard'});
    const smith = exerciseLoad({name:'Smith Machine Squat'});
    const machineLoads = {[leg.id]:{stack:[7,14]},[smith.id]:{bar:12}};
    const settings = cleanSettings({machineLoads,weightUnit:'lb',gymPlates:[10],loadEquipment:{
      'injoy-nord':{unit:'lb',overrides:{[leg.id]:{start:15,increment:10,max:35}}},
      'fitinn-liebenau':{unit:'kg',plates:[10],overrides:{}},
    }});
    expect(choices(leg,settings)).toEqual([7,14]);
    expect(choices(smith,settings)).toEqual([12,32,52,72,92]);
    switchLocation(settings,'injoy-nord');
    expect(choices(leg,settings)).toEqual([15,25,35].map(n=>toKg(n,'lb')));
    expect(choices(smith,settings)).toEqual([]);
    switchLocation(settings,'fitinn-liebenau');
    // The local default must not inherit the 7 kg pins or the other gym's pounds.
    expect(choices(leg,settings)).toEqual([10,20,30,40,50,60,70,80,90,100]);
    expect(settings.loadEquipment['fitinn-liebenau'].overrides).toEqual({});
    expect(choices(smith,settings)).toEqual([]);
    switchLocation(settings,'');
    expect(choices(leg,settings)).toEqual([7,14]);
    expect(choices(smith,settings)).toEqual([12,32,52,72,92]);
    expect(settings.machineLoads).toEqual(machineLoads);
  });

  it('prefers an exact setup to an exercise override without mixing stacks or accepting incomplete keys', () => {
    const row = {name:'Seated Cable Row'};
    const wide = exerciseLoad({...row,attachment:'widehandle'});
    const close = exerciseLoad({...row,attachment:'neutralhandle'});
    const standard = exerciseLoad({name:'Leg Press',grip:'feetStandard'});
    const high = exerciseLoad({name:'Leg Press',grip:'feetHigh'});
    const overrides = {[wide.id]:{start:8,increment:8,max:32},[wide.key]:{stack:[5,15,35]},
      [standard.id]:{stack:[15,30]},[high.key]:{start:10,increment:10,max:30}};
    const settings = cleanSettings({loadEquipment:{other:{overrides:{
      ...overrides,[exerciseLoad(row).key]:{stack:[20]},'unknown exercise':{bar:30},
    }}}});
    expect(settings.loadEquipment.other.overrides).toEqual(overrides);
    expect(choices(close,settings)).toEqual([8,16,24,32]);
    expect(choices(wide,settings)).toEqual([5,15,35]);
    expect(choices(standard,settings)).toEqual([15,30]);
    expect(choices(high,settings)).toEqual([10,20,30]);
  });

  it('resolves mixed-unit bars and legacy plates without assuming a specialty bar has the standard mass', () => {
    const settings = cleanSettings({gymPlates:[10],loadEquipment:{other:{unit:'lb',bar:45,ezBar:20}}});
    const bench = exerciseLoad({name:'Barbell Bench Press'});
    const curl = exerciseLoad({name:'EZ-Bar Curl'});
    expect(choices(bench,settings)).toEqual([20.41165665,40.41165665,60.41165665,80.41165665]);
    expect(choices(curl,settings)).toEqual([9.0718474,29.0718474,49.0718474,69.0718474,89.0718474]);
    expect(choices(exerciseLoad({name:'Trap Bar Deadlift'}),settings)).toEqual([]);
    expect(choices(exerciseLoad({name:'Smith Machine Squat'}),settings)).toEqual([]);
  });

  it('requires two matching plates for paired handheld totals, and never treats broken counts as unlimited', () => {
    const raise = exerciseLoad({name:'Lu Raise'});
    const settings = counts => cleanSettings({loadEquipment:{other:{plates:[5,10,15],counts}}});
    expect(choices(raise,settings({5:2,10:1,15:3}))).toEqual([10,30]);
    expect(choices(raise,settings({5:-2,10:2.5,15:'2'}))).toEqual([]);
    expect(choices(raise,settings(null))).toEqual([]);
  });
});

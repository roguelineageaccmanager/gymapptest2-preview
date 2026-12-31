import {describe, expect, it} from 'vitest';
import {exerciseLoad} from '../../js/domain/exercise-loads.js';
import {cleanMachineLoads} from '../../js/domain/load-equipment.js';
import {loadValues, toKg} from '../../js/domain/load-values.js';
import {cleanSettings, editPreferences, mergePreferences} from '../../js/domain/settings.js';
import {entryKilograms, weightPickerOptions} from '../../js/domain/weight-picker.js';

const raise = {name:'Cable Lateral Raise',attachment:'handle'};
const {id,key} = exerciseLoad(raise);
const values = plan => plan.values.map(row=>row.value);

describe('optional machine stack add-ons', () => {
  it('only uses a single listed add-on with real pins and prefers the bare pin', () => {
    const stack = {type:'stack',stack:[12,5,10,5],addons:[2.5,1,5,1]};
    const options = loadValues(stack,15);
    expect(options.map(row=>row.kg)).toEqual([5,6,7.5,10,11,12,12.5,13,14.5,15]);
    expect(options.find(row=>row.kg===10).detail).toBe('');
    expect(options.find(row=>row.kg===11).detail).toBe('10 + 1');
    expect(loadValues({...stack,stack:[10,11],addons:[1,2]},12).at(-1).detail).toBe('11 + 1');
    expect(loadValues({...stack,stack:[]},15)).toEqual([]);
    expect(loadValues({...stack,type:'rack',rack:[5]},15)).toEqual([{kg:5,detail:''}]);
  });

  it('uses hundredths for stepped stacks and caps both pin and total', () => {
    const spec = {type:'stack',start:0.1,increment:0.3,max:1,addons:[0.2]};
    expect(loadValues(spec,2).map(row=>row.kg)).toEqual([0.1,0.3,0.4,0.6,0.7,0.9,1]);
    expect(loadValues(spec,0.6).at(-1)).toEqual({kg:0.6,detail:'0.4 + 0.2'});
    expect(loadValues({...spec,stack:[0.7,0.9]},2).at(-1)).toEqual({kg:0.9,detail:''});
    expect(loadValues({...spec,increment:0},2)).toEqual([]);
  });

  it('keeps the current gym and setup in sync between warm-ups and the picker', () => {
    const station = {start:5,increment:5,max:20,addons:[1]};
    const override = {stack:[5,10,21],addons:[1]};
    const settings = {loadEquipment:{
      other:{unit:'kg',dumbbellRack:[0.5,1,2],overrides:{[id]:station,[key]:override}},
      'injoy-nord':{unit:'kg',overrides:{[id]:{stack:[5,10,15]}}},
    }};
    const merged = mergePreferences({},JSON.parse(JSON.stringify(editPreferences({},settings))));
    expect(merged.values).toEqual(settings);
    const plan = weightPickerOptions(raise,merged.values,{workingKg:22});
    expect(values(plan)).toEqual([5,6,10,11,21,22]);
    expect(plan.warmups).toEqual([{kg:11,value:11,detail:'10 + 1'}]);
    expect(values(weightPickerOptions({...raise,attachment:'cuff'},merged.values))).toEqual([5,6,10,11,15,16,20]);
    expect(values(weightPickerOptions(raise,{...settings,locationId:'injoy-nord'}))).toEqual([5,10,15]);
    const defaults = weightPickerOptions(raise,{loadEquipment:{other:{dumbbellRack:[1,2]}}});
    expect(values(defaults).slice(0,5)).toEqual([2.5,5,7.5,10,12.5]);
    expect(defaults.values.every(row=>!row.detail)).toBe(true);
  });

  it('shows the last adjusted pin and converts native lb totals once', () => {
    const settings = {loadEquipment:{other:{unit:'lb',overrides:{[id]:{stack:[2.5,10.1],addons:[0.7]}}}}};
    const currentKg = entryKilograms(10.8,'lb');
    for (const weightUnit of ['kg','lb']) {
      const plan = weightPickerOptions(raise,{...settings,weightUnit},{currentKg});
      expect(plan.selectedIndex).toBe(3);
      expect(plan.values[3]).toMatchObject({kg:toKg(10.8,'lb'),detail:'10.1 + 0.7'});
      expect(plan.stockUnit).toBe('lb');
    }
  });

  it('cleans the same options on form submission and settings reload', () => {
    const overrides = {[id]:{stack:[5],addons:[1,0,1.235,0.1,1,-1,NaN,'2']},[key]:{addons:[1]}};
    const expected = {[id]:{stack:[5],addons:[0.1,1]}};
    expect(cleanMachineLoads(overrides)).toEqual(expected);
    expect(cleanSettings({loadEquipment:{other:{overrides}}}).loadEquipment.other.overrides).toEqual(expected);
    expect(cleanMachineLoads({[id]:{stack:[5],addons:[]}})).toEqual({[id]:{stack:[5]}});
    expect(cleanMachineLoads({[id]:{start:5,increment:5,addons:[1]}}))
      .toEqual({[id]:{start:5,increment:5,addons:[1]}});
  });
});

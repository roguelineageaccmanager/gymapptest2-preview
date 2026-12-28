import {describe, expect, it} from 'vitest';
import {preferredWarmup, warmupProfile} from '../../js/domain/auto-warmup.js';
import {switchLocation} from '../../js/domain/locations.js';
import {cleanSettings} from '../../js/domain/settings.js';
import {entryKilograms, programmedWarmups, weightPickerOptions} from '../../js/domain/weight-picker.js';

const press = {name:'Linear Leg Press',grip:'feetStandard'};
const loads = (plan,slots=[null,null]) => programmedWarmups(plan,slots).map(row=>row?.kg ?? null);

describe('programmed warm-up rounds',()=>{
  it('prefills programmed straight-bar sets without changing an unconfigured picker or gym',()=>{
    const bench = {name:'Barbell Bench Press'};
    const logs = {'2026-01-01':[{exercises:[{...bench,sets:[{w:'60',r:'8',done:true}]}]}]};
    const context = {programmed:true,logs};
    const settings = {};
    expect(loads(weightPickerOptions(bench,settings,context))).toEqual([30,40]);
    expect(settings).toEqual({});
    expect(weightPickerOptions(bench,settings,{logs}).values).toEqual([]);
    expect(loads(weightPickerOptions(bench,{gymPlates:[]},context))).toEqual([null,null]);
    expect(loads(weightPickerOptions(bench,{gymPlates:[10,20]},context))).toEqual([20,40]);
    expect(loads(weightPickerOptions(bench,{loadEquipment:{other:{bar:20,plates:[10,20]}}},context))).toEqual([20,40]);
    for (const name of ['Smith Machine Bench Press','EZ-Bar Curl','T-Bar Row']) {
      expect(weightPickerOptions({name},{},{programmed:true,workingKg:60}).values).toEqual([]);
    }
  });

  it('reserves the lighter stage when two targets would choose the same pair of plates',()=>{
    for (const gymPlates of [[20],[5,10,15,20,25]]) {
      const plan = w => weightPickerOptions(press,{gymPlates},{workingRows:[{w},{w:120}]});
      expect(loads(plan(120))).toEqual([40,80]);
      expect(loads(plan(160))).toEqual([80,120]);
      expect(loads(plan(160),[null,null,null])).toEqual([40,80,120]);
      expect(loads(plan(80))).toEqual([40,null]);
    }
  });

  it('keeps entered rounds intact and only fills slots between them',()=>{
    const plan = weightPickerOptions(press,{gymPlates:[20]},{workingKg:160});
    expect(loads(plan,[80,null])).toEqual([null,120]);
    expect(loads(plan,[null,80])).toEqual([40,null]);
    expect(loads(plan,[40,null,120])).toEqual([null,80,null]);
    expect(loads(plan,[120,null])).toEqual([null,null]);
    expect(loads(weightPickerOptions(press,{gymPlates:[20]}))).toEqual([null,null]);
  });

  it('uses the selected gym’s rack per hand and leaves unavailable rounds empty',()=>{
    const settings = cleanSettings({loadEquipment:{
      other:{dumbbellRack:[4,8,12,16,20,24]},
      'fitinn-liebenau':{dumbbellRack:[5,16]},
    }});
    const workingRows = [{w:'16'},{w:'24'}];
    const sideLoads = side => loads(weightPickerOptions({name:'Flat Dumbbell Bench Press'},
      settings,{workingRows,side}));
    expect(sideLoads('L')).toEqual([8,12]);
    expect(sideLoads('R')).toEqual([12,16]);
    switchLocation(settings,'fitinn-liebenau');
    expect(sideLoads('L')).toEqual([5,null]);
    expect(sideLoads('R')).toEqual([5,16]);
    switchLocation(settings,'');
    expect(sideLoads('L')).toEqual([8,12]);
  });

  it('recognizes 225 lb even when its stored kg total rounds below the working combination',()=>{
    const equipment = {unit:'lb',bar:45,plates:[2.5,5,10,25,45]};
    const work = entryKilograms(225,'lb');
    const expected = {w:61.23496995,detail:'45/side + bar'};
    const profile = warmupProfile({name:'Barbell Bench Press'});
    expect(preferredWarmup(work,profile,0,{},equipment)).toEqual(expected);
    expect(preferredWarmup(work,{equipment:'barbell',compound:true},0,{},equipment)).toEqual(expected);
  });

  it('builds each multi-plate working set by adding only available pairs',()=>{
    for (const counts of [{10:4,20:6,25:1},{1.25:3,5:2,10:5,20:3},{2.5:5,7.5:3,15:4}]) {
      const plates = Object.keys(counts).map(Number);
      const settings = cleanSettings({gymPlates:[35],loadEquipment:{other:{plates,counts}}});
      function perSide({kg,detail}) {
        const sizes = detail.replace('/side','').split('+').flatMap(part=>{
          const [size,n=1] = part.split('×').map(Number).reverse();
          expect(n*2).toBeLessThanOrEqual(counts[size]);
          return Array(n).fill(size);
        });
        expect(sizes.reduce((sum,size)=>sum+2*size,0)).toBe(kg);
        return sizes;
      }
      const stock = weightPickerOptions(press,settings).values;
      expect(stock.at(-1).kg).toBe(plates.reduce((sum,w)=>sum+2*w*Math.floor(counts[w]/2),0));
      for (const work of stock) {
        const full = perSide(work);
        if (full.length < 2) continue;
        const plan = weightPickerOptions(press,settings,{workingKg:work.kg});
        const stages = programmedWarmups(plan,[null,null]).filter(Boolean);
        expect(stages).toHaveLength(Math.min(2,full.length-1));
        let last = 0;
        for (const stage of stages) {
          expect(stage.kg).toBeGreaterThan(last);
          expect(stage.kg).toBeLessThan(work.kg);
          const sizes = perSide(stage);
          expect(sizes).toEqual(full.slice(0,sizes.length));
          last = stage.kg;
        }
      }
    }
  });
});

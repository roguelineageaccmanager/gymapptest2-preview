import {describe, expect, it} from 'vitest';
import {fromKg, loadValues, toKg} from '../../js/domain/load-values.js';

const kgList = (spec, ceiling = 100) => loadValues(spec, ceiling).map(option => option.kg);

describe('equipment load choices in the recorded unit', () => {
  it('converts only completed loads and round-trips hundredths of a pound', () => {
    expect(toKg(1,'lb')).toBe(0.45359237);
    expect(toKg(0.01,'lb')).toBe(0.0045359237);
    expect(toKg(27.5)).toBe(27.5);
    expect(fromKg(27.5,'kg')).toBe(27.5);
    for (const pounds of [0,0.01,1.25,2.5,35,45,87.32,225,997.15]) {
      expect(fromKg(toKg(pounds, 'lb'), 'lb')).toBe(pounds);
    }
    const spec = {type:'bar', unit:'lb', bar:45, plates:[45]};
    expect(loadValues(spec,61.23496995)).toEqual([
      {kg:20.41165665, detail:'bar only'},
      {kg:61.23496995, detail:'45/side + bar'},
    ]);
    expect(kgList(spec,61.23496994)).toEqual([20.41165665]);
  });

  it('returns only available rack weights, ordered and deduplicated', () => {
    const rack = Object.freeze([20,12.5,5,12.5,10,0,-1,'11',NaN,Infinity]);
    expect(kgList({type:'rack', rack},12.5)).toEqual([5,10,12.5]);
    const imperial = loadValues({type:'rack', unit:'lb', rack:[50,30,35,5], max:35},100);
    expect(imperial.map(item => fromKg(item.kg,'lb'))).toEqual([5,30,35]);
    expect(imperial.every(item => item.detail === '')).toBe(true);
  });

  it('uses the exact pins when available and respects both kinds of ceilings', () => {
    const pins = {type:'stack',start:5,increment:5,stack:[27,10,8,8,32],max:27};
    expect(kgList(pins)).toEqual([8,10,27]);
    expect(kgList({...pins,stack:[]})).toEqual([]);
    expect(kgList({type:'stack',start:7,increment:5},22)).toEqual([7,12,17,22]);
    const decimals = {type:'stack',start:0.1,increment:0.1};
    expect(kgList(decimals,0.3)).toEqual([0.1,0.2,0.3]);
    const lb = {type:'stack',unit:'lb',start:12.5,increment:5,max:25};
    expect(kgList(lb).map(kg => fromKg(kg,'lb'))).toEqual([12.5,17.5,22.5]);
  });

  it('does not infer an empty bar weight, stack increment or first usable load', () => {
    for (const spec of [null, {}, {type:'other'}, {type:'rack'}, {type:'plates',plates:[]},
      {type:'bar',plates:[10]}, {type:'bar',bar:-1,plates:[10]}, {type:'stack',increment:5},
      {type:'stack',start:5}, {type:'stack', start:10,increment:0}, {type:'stack',start:0,increment:5},
      {type:'rack',unit:'stone',rack:[15]}, {type:'rack',rack:[10],max:0}]) {
      expect(loadValues(spec,80)).toEqual([]);
    }
    expect(loadValues({type:'bar',bar:12.5,plates:[]},12.5)).toEqual([{kg:12.5,detail:'bar only'}]);
    expect(kgList({type:'bar',bar:12.5},10)).toEqual([]);
    // Explicitly counterbalanced Smith bars can have zero starting resistance.
    expect(kgList({type:'bar',bar:0,plates:[10]},30)).toEqual([20]);
  });

  it('uses the fewest available plates and changes only the loaded sides', () => {
    const inventory = Object.freeze([7.5,2.5,7.5]);
    const two = {type:'plates',plates:inventory,sides:2};
    const options = loadValues(two,50);
    expect(options.map(o=>o.kg)).toEqual([5,10,15,20,25,30,35,40,45,50]);
    expect(options.at(-1)).toEqual({kg:50,detail:'3×7.5+2.5/side'});
    expect(loadValues({...two,sides:1},25).at(-1)).toEqual({kg:25,detail:'3×7.5+2.5'});
    expect(kgList({type:'plates',plates:[0.1,0.05]},0.3)).toEqual([0.05,0.1,0.15,0.2,0.25,0.3]);
    expect(loadValues({type:'plates',plates:[1,3,4]},6).at(-1)).toEqual({kg:6,detail:'2×3'});
  });

  it('pairs actual plates and never assumes unlisted sizes have stock', () => {
    const counts = Object.freeze({10:3,2.5:2,20:1});
    const spec = Object.freeze({type:'bar', bar:12.5, plates:[10,5,2.5,20],counts});
    expect(loadValues(spec,100)).toEqual([
      {kg:12.5,detail:'bar only'},
      {kg:17.5,detail:'2.5/side + bar'},
      {kg:32.5,detail:'10/side + bar'},
      {kg:37.5,detail:'10+2.5/side + bar'},
    ]);
    expect(kgList({...spec,type:'plates',sides:1}).at(-1)).toBe(55);
    expect(kgList({...spec,counts:{}})).toEqual([12.5]);
    expect(kgList({...spec,counts:{10:2.5,5:-1}})).toEqual([12.5]);
  });

  it('matches exhaustive finite stock for reachability, minimum plate count and loading detail', () => {
    const plates = [2,3,7];
    for (const sides of [1,2]) for (const counts of [{2:8,3:5,7:3},{2:2,3:4,7:1},{2:15,3:7,7:6}]) {
      const expected = new Map();
      for (let a=0;a*sides<=counts[2];a++) for (let b=0;b*sides<=counts[3];b++) for (let c=0;c*sides<=counts[7];c++) {
        const kg = (2*a+3*b+7*c)*sides;
        if (kg && kg <= 60) expected.set(kg, Math.min(expected.get(kg) ?? Infinity, a+b+c));
      }
      const options = loadValues({type:'plates',plates,sides,counts},60);
      expect(options.map(x=>x.kg)).toEqual([...expected.keys()].sort((a,b)=>a-b));
      for (const {kg,detail} of options) {
        let total=0, used=0;
        for (const part of detail.replace('/side','').split('+')) {
          const [weight,quantity=1] = part.split('×').map(Number).reverse();
          expect(quantity*sides).toBeLessThanOrEqual(counts[weight]);
          total += weight*quantity*sides;
          used += quantity;
        }
        expect(total).toBe(kg);
        expect(used).toBe(expected.get(kg));
      }
    }
  });

  it('bounds computational work without turning the bound into a suggested machine limit', () => {
    const spec = {type:'plates',sides:2,plates:[25]};
    for (const limit of [undefined,0,-1,NaN,Infinity]) expect(loadValues(spec,limit)).toEqual([]);
    expect(kgList(spec,Number.MAX_VALUE).at(-1)).toBe(2000);
    expect(kgList({type:'stack',start:0.01,increment:Number.MIN_VALUE},1e10)).toEqual([]);
    expect(kgList({type:'stack',start:1,increment:1},5000).at(-1)).toBe(5000);
  });
});

import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {blsFood} from '../../js/ui/food-library.js';

const catalog = JSON.parse(readFileSync(new URL('../../vendor/bls-foods.json',import.meta.url),'utf8'));
const food = id => blsFood(catalog.find(row=>row[0]===id));

it('keeps the BLS nutrition columns in grams per 100 g, including salt rather than sodium', () => {
  expect(catalog).toHaveLength(7140);
  expect(food('bls:B101000')).toMatchObject({
    name:'Vollkornbrot', gramsPerServing:100, portions:1,
    kcal:210, protein:7.16, carbs:38, fat:1.01, kJ:885,
    fiber:10.04, saturatedFat:0.12, saltGrams:1.198,
  });
});

it('preserves known zeros and keeps missing BLS nutrition values unknown', () => {
  expect(food('bls:C549000')).toMatchObject({fiber:null, saturatedFat:0});
  expect(food('bls:G492100').saturatedFat).toBeNull();
  // BLS derives salt from sodium, which was below quantification here.
  expect(food('bls:C335032').saltGrams).toBeNull();
  expect(blsFood([...catalog[0].slice(0,8),'TR'])).toMatchObject({
    fiber:null, saturatedFat:null, saltGrams:null,
  });
});

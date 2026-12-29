import { expect, it } from 'vitest';
import { diaryCSV, goalsOn, labelProduct, mealScore, readDiaryCSV, recipeFood, recordGoalChange } from '../../js/domain/food-diary.js';

const goals = {protein:90, carbs:225, fat:60};
const target = {protein:0.2, carbs:0.5, fat:0.3};
const meal = {protein:18, carbs:9, fat:4};
const actual = {protein:0.5, carbs:0.25, fat:0.25};
const full = {kcal:360, protein:18, carbs:45, fat:12, fiber:6, saturatedFat:3, saltGrams:0.5, addedSugar:5, portions:1};

it('distinguishes meals with identical macros by their label nutrients',()=>{
  const second = {...full,fiber:0,saturatedFat:8,addedSugar:18,saltGrams:2.1};
  expect(mealScore([full],goals)).toMatchObject({score:100,macroScore:100,quality:{score:100,weight:0.5}});
  expect(mealScore([second],goals)).toMatchObject({score:50,macroScore:100,quality:{score:0,weight:0.5}});
  for (const key of ['fiber','saturatedFat','addedSugar','saltGrams']) {
    expect(mealScore([{...full,[key]:second[key]}],goals).score).toBe(88);
  }
  const middle = {...full, fiber:2.52, saturatedFat:5.4, saltGrams:1.5525, addedSugar:13.5};
  expect(mealScore([middle],goals)).toMatchObject({score:75,quality:{score:50}});
});

it('scales the whole meal by portions, and never awards credit for unknown amounts',()=>{
  const rows=[{...full,portions:0.5},{...full,portions:1.5,addedSugar:undefined,sugar:42,saturatedFat:9}];
  const result=mealScore(rows,goals);
  expect(result).toMatchObject({macroScore:100,score:88,quality:{weight:0.375}});
  expect(result.quality.metrics.map(m=>[m.key,m.grams])).toEqual([['fiber',12],['saturatedFat',15],['saltGrams',1]]);
  expect(mealScore(rows.map(r=>({...r,portions:r.portions*3})),goals).score).toBe(result.score);
  expect(mealScore([full,{...meal,kcal:144}],goals).quality).toBeUndefined();
  for (const kcal of [undefined,0,-1,Infinity,NaN]) {
    expect(mealScore([{...full,kcal}],goals).quality).toBeUndefined();
  }
});

it('requires fiber and two other measures to score without macro targets',()=>{
  expect(mealScore([full],{})).toMatchObject({score:100,macroScore:null,quality:{weight:1}});
  expect(mealScore([{...full,addedSugar:null}],null).score).toBe(100);
  expect(mealScore([{...full,fiber:null}],null).score).toBeNull();
  expect(mealScore([{...full,addedSugar:null,saltGrams:null}],null).score).toBeNull();
  const invalid = {...full,fiber:'TR',saturatedFat:13,addedSugar:46,saltGrams:-1};
  expect(mealScore([invalid],goals).quality).toBeUndefined();
});

it('uses sodium once when salt is missing, never substituting total sugar for added sugar',()=>{
  const product = {product_name:'Example',nutriments:{'energy-kcal_100g':360,proteins_100g:18,
    carbohydrates_100g:45,fat_100g:12,sodium_100g:0.8,'saturated-fat_100g':3,sugars_100g:40,fiber_100g:6}};
  const entry=labelProduct(product,'123');
  expect(entry.addedSugar).toBeUndefined();
  const details=mealScore([entry],goals).quality;
  expect(details.metrics).toHaveLength(3);
  expect(details.metrics.find(m=>m.key==='saltGrams').grams).toBe(2);
  product.nutriments.salt_100g=0.1;
  product.nutriments['added-sugars_100g']=0;
  expect(mealScore([labelProduct(product,'123')],goals).quality.score).toBe(100);
});

it('keeps recipe yields and old and new CSV imports consistent with the original meal',()=>{
  const recipe=recipeFood('Two servings',[full,{...full,portions:3,addedSugar:null,saltGrams:null,sodiumGrams:0.2}],null,2);
  expect(recipe).toMatchObject({kcal:720,saturatedFat:6,fiber:12,saltGrams:1});
  expect(recipe.addedSugar).toBeUndefined();
  expect(recipeFood('By weight',[full],200,1)).toMatchObject({addedSugar:2.5,fiber:3});
  const row={...full,id:'abc',date:'2026-03-10',name:'Example',meal:'Lunch'};
  const csv=diaryCSV([row],'me');
  const [restored]=readDiaryCSV(csv,'me');
  expect(restored).toMatchObject(row);
  expect(mealScore([restored],goals)).toEqual(mealScore([row],goals));
  const legacy=csv.split('\r\n').map(line=>line.split(',').slice(0,12).join(',')).join('\r\n');
  const [older]=readDiaryCSV(legacy,'me');
  expect(mealScore([older],goals).quality).toBeUndefined();
  expect(()=>readDiaryCSV(csv,'someone else')).toThrow();
});

it('compares macro energy shares independently of reported calories and meal size', () => {
  const expected = {score:70, reason:null, actual, target};
  expect(mealScore([meal], goals)).toEqual(expected);
  expect(mealScore([{...meal, portions:0.25, kcal:145}], {...goals, kcal:2000})).toEqual(expected);
  expect(mealScore([{...goals, portions:0.125}], goals).score).toBe(100);
});

it('combines portions before calculating the overlap and only rounds the final score', () => {
  const rows = [
    {protein:9, carbs:0, fat:0, portions:2},
    {protein:0, carbs:18, fat:8, portions:0.5},
  ];
  expect(mealScore(rows, goals)).toEqual({score:70, reason:null, actual, target});
  const fatOnly = {protein:0, carbs:0, fat:1};
  expect(mealScore([fatOnly], {protein:4.5, carbs:4.5, fat:8}).score).toBe(67);
  expect(mealScore([fatOnly], {protein:500, carbs:500, fat:1}).score).toBe(0);
});

it('distinguishes empty meals, all-zero macros and a known zero on one row', () => {
  const zero = {protein:0, carbs:0, fat:0};
  expect(mealScore([], goals)).toEqual({score:null, reason:'empty', actual:null, target});
  expect(mealScore([zero], goals)).toEqual({score:null, reason:'zero', actual:null, target});
  expect(mealScore([zero, meal], goals)).toEqual(mealScore([meal], goals));
});

it('keeps the target but withholds the score when any row is incomplete or invalid', () => {
  for (const bad of [null, {}, {...meal, protein:null}, {...meal, carbs:undefined},
    {...meal, fat:'4'}, {...meal, fat:-1}, {...meal, protein:NaN}, {...meal, carbs:Infinity},
    {...meal, portions:0}, {...meal, portions:-1}, {...meal, portions:'2'},
    {...meal, portions:Infinity}, {...meal, portions:Number.MAX_VALUE}]) {
    expect(mealScore([meal, bad], goals)).toEqual({score:null, reason:'missing', actual:null, target});
  }
});

it('keeps the meal mix when a personal target is missing or invalid', () => {
  for (const bad of [undefined, null, {}, {...goals, protein:0}, {...goals, carbs:null},
    {...goals, fat:-1}, {...goals, carbs:'225'}, {...goals, fat:Infinity}, {...goals, protein:NaN}]) {
    expect(mealScore([meal], bad)).toEqual({score:null, reason:'goals', actual, target:null});
  }
});

it('compares a past meal against its dated goals after a target change', () => {
  const today = '2026-12-30';
  const history = recordGoalChange({}, goals, meal, today);
  expect(mealScore([meal], goalsOn(history, meal, '2026-12-29', today)).score).toBe(70);
  expect(mealScore([meal], goalsOn(history, meal, today, today)).score).toBe(100);
});

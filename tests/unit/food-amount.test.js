import { calorieStatus, dueMealReminder, diaryWeek, validateGoalBackup } from '../../js/domain/food-diary.js';
import { expect, it } from 'vitest';
import { labelProduct, productAmount } from '../../js/domain/food-diary.js';

it('uses the scanned liquid volume with the API’s per-100 nutrient keys', () => {
  const drink = labelProduct({
    product_name: 'Sample energy drink',
    product_quantity: '250',
    product_quantity_unit: 'ml',
    nutrition_data_per: '100g',
    nutriments: {'energy-kcal_100g':46, 'carbohydrates_100g':11},
  }, '3017620422003');
  expect(drink).toMatchObject({mlPerServing:100, packAmount:250, portions:2.5, kcal:46, carbs:11});
  expect(drink.gramsPerServing).toBeUndefined();
  expect(drink.kcal * drink.portions).toBe(115);
});

it('uses defined weight, normalizes pack labels and offers the single item in a multipack', () => {
  expect(productAmount({quantity:'0,45 kg'})).toMatchObject({gramsPerServing:100, packAmount:450, portions:4.5});
  expect(productAmount({quantity:'6 × 25 cl', product_quantity:1500, product_quantity_unit:'ml'}))
    .toMatchObject({mlPerServing:100, itemAmount:250, packAmount:1500, portions:2.5});
  expect(productAmount({quantity:'unknown'})).toEqual({gramsPerServing:100, portions:1});
  expect(productAmount({nutrition_data_per:'100 g', product_quantity:330, product_quantity_unit:'ml'}))
    .toEqual({gramsPerServing:100, portions:1});
});

it('evaluates calories against a time-aware allowance and ignores a one-calorie overage', () => {
  const date = '2026-12-13';
  const morning = new Date(2026, 11, 13, 8);
  const afternoon = new Date(2026, 11, 13, 16);
  expect(calorieStatus(100, 2000, date, morning)).toBe('');
  expect(calorieStatus(100, 2000, date, afternoon)).toBe('behind');
  expect(calorieStatus(0, 2000, '2026-12-14', afternoon)).toBe('');
  expect(calorieStatus(2001, 2000, date, afternoon)).toBe('near');
  expect(calorieStatus(2150, 2000, date, afternoon)).toBe('over');
  expect(calorieStatus(0, 0, date, afternoon)).toBe('');
});
it('prompts only for an unlogged meal in its local time window', () => {
  const now = new Date(2026, 11, 13, 11);
  expect(dueMealReminder([], new Date(2026, 11, 13, 10, 59))).toBe('');
  expect(dueMealReminder([{date:'2026-12-12', meal:'Breakfast'}], now)).toBe('Breakfast');
  expect(dueMealReminder([{date:'2026-12-13', meal:'Breakfast'}], now)).toBe('');
  expect(dueMealReminder([], new Date(2026, 11, 13, 15))).toBe('Lunch');
});

it('averages only logged days with known calories and applies portions across a year boundary',()=>{
  const week=diaryWeek([
    {date:'2026-12-24',kcal:1000,portions:1},
    {date:'2026-12-26',kcal:100,portions:1.5},
    {date:'2026-12-26',kcal:50,portions:1},
    {date:'2026-12-28',kcal:null,portions:1},
    {date:'2027-01-01',kcal:0,portions:1}
  ],'2027-01-01');
  expect(week).toMatchObject({logged:3,known:2,average:100});
  expect(week.days[0]).toMatchObject({date:'2026-12-26',kcal:200,count:2});
  expect(diaryWeek([],'2027-01-01').average).toBeNull();
});

it('accepts legacy goals and dated carb overrides but rejects malformed backup values',()=>{
  expect(()=>validateGoalBackup({carbs:140})).not.toThrow();
  expect(()=>validateGoalBackup({trainingCarbs:240,restCarbs:120},{'0000-00-00':{},'2026-12-18':{protein:105}})).not.toThrow();
  for(const goals of [{trainingCarbs:-1},{restCarbs:'150'},{other:10},[],null]){
    expect(()=>validateGoalBackup(goals)).toThrow();
    expect(()=>validateGoalBackup({},{'2026-12-18':goals})).toThrow();
  }
  expect(()=>validateGoalBackup({},{'2026-02-31':{}})).toThrow();
});

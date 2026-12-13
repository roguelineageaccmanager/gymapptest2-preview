import { calorieStatus, dueMealReminder } from '../../js/domain/food-diary.js';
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

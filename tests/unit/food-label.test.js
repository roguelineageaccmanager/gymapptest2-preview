import { expect, it } from 'vitest';
import { labelCompleteness, parseLabel } from '../../js/domain/food-label.js';

it('reads English nutrition facts and distinguishes added sugar from total sugar', () => {
  const text = `Per serving
Calories 230
Total Fat 8g 10%
 Saturated Fat 1.5g 8%
 Sodium 160mg 7%
Total Carbohydrate 37g 13%
 Dietary Fiber 4g 14%
 Total Sugars 12g
   Includes 3g Added Sugars 6%
Protein 3g`;
  expect(parseLabel(text)).toEqual({
    kcal:230, protein:3, carbs:37, fat:8, saturatedFat:1.5, fiber:4, sodiumGrams:0.16, addedSugar:3,
  });
  expect(labelCompleteness({text})).toBe(4);
});

it('keeps German label columns separate and converts milligrams to grams', () => {
  const text = `pro 100 g    pro Portion
Fett 4,2 g   2,1 g
– davon gesättigte Fettsäuren 1,4 g   0,7 g
davon Zucker 14 g   7 g
davon zugesetzter Zucker 0 g   0 g
Ballaststoffe 3,8 g   1,9 g
Salz 400 mg   0,2 g`;
  expect(parseLabel(text,0)).toEqual({fat:4.2,saturatedFat:1.4,fiber:3.8,addedSugar:0,saltGrams:0.4});
  expect(parseLabel(text,1)).toEqual({fat:2.1,saturatedFat:0.7,fiber:1.9,addedSugar:0,saltGrams:0.2});
});

it('handles common alternate names and explicit zeros', () => {
  expect(parseLabel('Per 100 ml\nOf which saturates 0 g\nFibre .5g\nSalt: 0.02g\nAdded sugars 0 g'))
    .toEqual({saturatedFat:0, fiber:0.5, saltGrams:0.02, addedSugar:0});
  expect(parseLabel('Natrium 275 mg\nGesättigte Fettsäuren 3 g'))
    .toEqual({sodiumGrams:0.275, saturatedFat:3});
});

it('ignores claims, unrelated nutrients, limits and implausible per-100 g values', () => {
  expect(parseLabel(`per 100 g
Total Sugars 9g
of which sugars 7g
davon Zucker 8 g
No added sugar 8 g
Ohne zugesetzten Zucker 4 g
Monounsaturated Fat 3g
mehrfach ungesättigte Fettsäuren 2g
Sodium chloride 2g
Sodium <5 mg
Sodium 1,200 mg
Fibre – 2g
Fiber 250g
Salt ≤ 0.5 g
Salt-free snack 50g
Saturated fat 5%
Includes <1g added sugars`)).toEqual({});
});

it('never fills a missing column from the other column and uses OCR positions when available', () => {
  const partial='per 100g per serving\nSalt <0.1g 0.3g';
  expect(parseLabel(partial,0)).toEqual({});
  expect(parseLabel(partial,1)).toEqual({saltGrams:0.3});
  const text='per 100g per serving\nFibre 2g';
  expect(parseLabel(text,0)).toEqual({});
  expect(parseLabel(text,1)).toEqual({});
  const word=(text,x0)=>({text,bbox:{x0,x1:x0+10}});
  const blocks=[{paragraphs:[{lines:[
    {bbox:{y0:0,y1:10},words:[word('100g',100),word('serving',200)]},
    {bbox:{y0:20,y1:30},words:[word('Fibre',0),word('2g',200)]},
  ]}]}];
  expect(parseLabel(text,0,blocks)).toEqual({});
  expect(parseLabel(text,1,blocks)).toEqual({fiber:2});
});

it('counts only the core food values when deciding to retry OCR', () => {
  const text='Calories 150\nProtein 5g\nFat 1g\nSalt 0.3g';
  expect(labelCompleteness({text})).toBe(3);
  expect(labelCompleteness({text:text+'\nFibre 2g\nCarbohydrates 27g'})).toBe(4);
});

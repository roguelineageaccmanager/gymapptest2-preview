// TorchVision ImageNet class indices. Nutrition is approximate per 100 g,
// using generic prepared/raw food values. Recipes and serving sizes vary.
const foods = new Map([
  [924,['Guacamole',150,2,8,13]], [928,['Ice cream',207,3.5,24,11]],
  [929,['Ice pop',79,0,20,0]], [930,['French bread',272,11,52,2.4]],
  [931,['Bagel',250,10,49,1.5]], [932,['Pretzel',380,10,80,3]],
  [933,['Cheeseburger',270,14,26,13]], [934,['Hot dog in bun',290,10,25,17]],
  [935,['Mashed potato',113,2,17,4]], [936,['Cabbage',25,1.3,5.8,0.1]],
  [937,['Broccoli',34,2.8,6.6,0.4]], [938,['Cauliflower',25,1.9,5,0.3]],
  [939,['Zucchini',17,1.2,3.1,0.3]], [940,['Spaghetti squash',31,0.6,6.9,0.6]],
  [941,['Acorn squash',40,0.8,10,0.1]], [942,['Butternut squash',45,1,12,0.1]],
  [943,['Cucumber',15,0.7,3.6,0.1]], [944,['Artichoke',47,3.3,11,0.2]],
  [945,['Bell pepper',26,1,6,0.2]], [947,['Mushroom',22,3.1,3.3,0.3]],
  [948,['Green apple',58,0.4,14,0.2]], [949,['Strawberry',32,0.7,7.7,0.3]],
  [950,['Orange',47,0.9,12,0.1]], [951,['Lemon',29,1.1,9.3,0.3]],
  [952,['Fig',74,0.8,19,0.3]], [953,['Pineapple',50,0.5,13,0.1]],
  [954,['Banana',89,1.1,23,0.3]], [955,['Jackfruit',95,1.7,23,0.6]],
  [956,['Custard apple',101,1.7,25,0.6]], [957,['Pomegranate',83,1.7,19,1.2]],
  [962,['Meatloaf',200,17,8,11]], [963,['Pizza',266,11,33,10]],
  [965,['Burrito',206,7,30,7]], [967,['Espresso',9,0.1,1.7,0.2]]
]);

export function suggestedFood(scores) {
  let index = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[index]) index = i;
  if (scores[index] < 0.18 || !foods.has(index)) return null;
  const [name,kcal,protein,carbs,fat] = foods.get(index);
  return {name,kcal,protein,carbs,fat,portions:1};
}

// BLS marks some amounts as traces or below the detection limit. Keep them
// unknown in the diary while preserving measured zeros.
export function blsFood([sourceId,name,,kcal,protein,carbs,fat,kJ,fiber,saturatedFat,saltGrams]) {
  const numeric = v=>Number.isFinite(v) ? v : null;
  return {
    name:name.slice(0,100), sourceId, source:'BLS 4.0', gramsPerServing:100, portions:1,
    kcal:numeric(kcal), protein:numeric(protein), carbs:numeric(carbs), fat:numeric(fat),
    kJ, fiber:numeric(fiber), saturatedFat:numeric(saturatedFat), saltGrams:numeric(saltGrams),
    carbDefinition:'available',
  };
}

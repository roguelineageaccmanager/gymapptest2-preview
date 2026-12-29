import { ymd, parseYmd, isYmd, addDays } from '../core/dates.js';

export const macroKeys = ['kcal', 'protein', 'carbs', 'fat'];
export const qualityKeys = ['fiber','saturatedFat','saltGrams','addedSugar'];
const optionalKeys = [...qualityKeys,'sodiumGrams'];
const isAmount = value => Number.isFinite(value) && value >= 0;

// Nutrition labels list either salt or sodium. Use one measure, in grams,
// even when a barcode product provides both.
export function qualityAmount(row, key) {
  const value = row?.[key];
  if ((key === 'saturatedFat' && isAmount(row?.fat) && value > row.fat) ||
      (key === 'addedSugar' && isAmount(row?.carbs) && value > row.carbs)) return null;
  if (key === 'saltGrams' && value == null && isAmount(row?.sodiumGrams)) {
    return row.sodiumGrams * 2.5;
  }
  return isAmount(value) ? value : null;
}
const mealNames = ['Breakfast','Lunch','Dinner','Snacks'];

export function favoriteKey(row) {
  return row.gtin ? 'barcode:' + row.gtin : row.sourceId ? 'source:' + row.sourceId :
    'name:' + String(row.name).normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function validateDiary(rows) {
  if (!Array.isArray(rows) || rows.length > 100000) throw Error('Invalid food diary.');
  const ids = new Set();
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id) ||
        typeof row.name !== 'string' || !row.name.trim() || row.name.length > 100 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !mealNames.includes(row.meal) ||
        !Number.isFinite(row.portions) || row.portions <= 0 ||
        [row.gramsPerServing,row.mlPerServing].some(b=>b!=null && (!Number.isFinite(b)||b<=0)) ||
        (row.gramsPerServing && row.mlPerServing) ||
        macroKeys.some(key => row[key] != null && (!Number.isFinite(row[key]) || row[key] < 0))) {
      throw Error('The diary contains an invalid or duplicate entry.');
    }
    ids.add(row.id);
  }
  return rows;
}

const originalColumns = ['owner','id','date','meal','name','portions','gramsPerServing','mlPerServing',...macroKeys];
const csvKeys = [...originalColumns, ...optionalKeys];
export function diaryCSV(rows, owner='') {
  const keys = csvKeys;
  function quote(value) {
    let text = String(value ?? '');
    if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  }
  return [keys, ...rows.map(row => keys.map(k => k==='owner'?owner:
    optionalKeys.includes(k) && !isAmount(row[k]) ? null : row[k]))].map(cols => cols.map(quote).join(',')).join('\r\n');
}

// Accept the app's quoted, account-bound export. Doubled quotes and embedded
// newlines belong to the same cell. Reject malformed files before any write.
export function readDiaryCSV(text, owner) {
  const records = [];
  let row=[], i=0;
  while (i<text.length) {
    if(text[i++]!=='"')throw Error('Choose a Gym Tracker food CSV.');
    let cell='', closed=false;
    while(i<text.length){
      const ch=text[i++];
      if(ch!=='"'){cell+=ch;continue;}
      if(text[i]==='"'){cell+='"';i++;continue;}
      closed=true;break;
    }
    if(!closed)throw Error('Incomplete CSV field.');
    row.push(cell);
    if(text[i]===','){i++;continue;}
    if(i<text.length && text[i]!=='\r' && text[i]!=='\n')throw Error('Invalid CSV separator.');
    records.push(row);row=[];
    if(text[i]==='\r')i++;
    if(text[i]==='\n')i++;
  }
  const header=records.shift();
  const keys=[csvKeys,originalColumns].find(cols=>header?.length===cols.length && cols.every((col,i)=>col===header[i]));
  if(!keys)throw Error('Unrecognized food CSV columns.');
  return validateDiary(records.map(cells=>{
    if(cells.length!==keys.length||cells[0]!==owner)throw Error('Choose a complete export from this account.');
    const record=Object.fromEntries(keys.map((key,index)=>[key,cells[index]]));
    delete record.owner;
    record.name=record.name.replace(/^'(?=\s*[=+@-]|[\r\n\t])/,'');
    for(const key of ['portions','gramsPerServing','mlPerServing',...macroKeys]){
      record[key]=record[key]===''?null:Number(record[key]);
    }
    for (const key of optionalKeys) {
      if (!record[key]?.trim()) delete record[key];
      else {
        record[key]=Number(record[key]);
        if (!isAmount(record[key])) throw Error('Invalid nutrient amount.');
      }
    }
    return record;
  }));
}

export function recipeFood(name, ingredients, yieldGrams, servings) {
  if (!ingredients.length || !(servings > 0) || (yieldGrams != null && !(yieldGrams > 0))) throw Error('Check the recipe yield.');
  const basis = yieldGrams == null ? 1 / servings : 100 / yieldGrams;
  const food = {name, portions:1, ...(yieldGrams == null ? {} : {gramsPerServing:100})};
  for (const key of macroKeys) {
    food[key] = ingredients.some(row => row[key] == null) ? null :
      basis * ingredients.reduce((sum,row) => sum + row[key] * row.portions,0);
  }
  for (const key of qualityKeys) {
    const total = nutrientSum(ingredients, key);
    if (total != null) food[key] = basis * total;
  }
  return food;
}

export function normalizeGTIN(value) {
  const code = String(value).trim();
  if (![8,12,13,14].includes(code.length) || !/^\d+$/.test(code)) return null;
  const sum = [...code].reverse().reduce((n,c,i) => n + Number(c) * (i % 2 ? 3 : 1),0);
  return sum % 10 === 0 ? code : null;
}

function measureAmount(value, unit) {
  const units = {g:['g',1],kg:['g',1000],ml:['ml',1],cl:['ml',10],dl:['ml',100],l:['ml',1000]};
  const measure = units[String(unit ?? '').trim().toLowerCase()];
  const amount = Number(String(value ?? '').replace(',','.')) * measure?.[1];
  return Number.isFinite(amount) && amount > 0 && amount <= 100000 ? {unit:measure[0],amount} : null;
}

// The API's normalized pack quantity is preferred. The label also tells us
// the size of one item in a multipack, or the size when normalization is absent.
export function productAmount(product = {}) {
  const raw = String(product.quantity || '').trim().match(/^(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|dl|l)\s*[e℮]?$/i);
  const item = raw && measureAmount(raw[2],raw[3]);
  const count = Number(raw?.[1]) || 1;
  const pack = measureAmount(product.product_quantity,product.product_quantity_unit)
    || (item && measureAmount(item.amount*count,item.unit));
  const serving = measureAmount(product.serving_quantity,product.serving_quantity_unit);
  const drained = measureAmount(product.drained_weight,product.drained_weight_unit);
  const declaredBasis = product.nutrition_data_per || '';
  const unit = /100\s*ml/i.test(declaredBasis) ? 'ml' : /100\s+g\b/i.test(declaredBasis) ? 'g' : (pack || serving)?.unit || 'g';
  return {
    ...(unit === 'ml' ? {mlPerServing:100} : {gramsPerServing:100}),
    ...(pack?.unit === unit ? {packAmount:pack.amount} : {}),
    ...(item?.unit === unit && count > 1 ? {itemAmount:item.amount} : {}),
    ...(serving?.unit === unit ? {servingAmount:serving.amount} : {}),
    ...(drained?.unit === unit ? {drainedAmount:drained.amount} : {}),
    portions:(item?.unit === unit && count > 1 ? item.amount
      : pack?.unit === unit ? pack.amount : serving?.unit === unit ? serving.amount : 100)/100,
  };
}

export function labelProduct(product, code) {
  const label = product.nutriments || {};
  const name = product.product_name_de || product.product_name || product.product_name_en;
  const kcalFromKj = Number.isFinite(label['energy-kj_100g']) && label['energy-kj_100g'] > 0 ? label['energy-kj_100g'] / 4.184 : null;
  if (!name || !Number.isFinite(label['energy-kcal_100g']) && kcalFromKj == null) throw Error('Incomplete product. Enter its label values.');
  const size = productAmount(product);
  const perMl = Boolean(size.mlPerServing);
  const food = {name:name.slice(0,100), sourceId:'off:'+code, source:'Open Food Facts', updated:product.last_modified_t,
    ...size};
  for (const [k, field] of [['kcal','energy-kcal'],['protein','proteins'],['carbs','carbohydrates'],['fat','fat']]) {
    const value = label[field+'_100g'];
    food[k] = Number.isFinite(value) && value >= 0 ? value : null;
  }
  // Community data is sometimes wrong (e.g. kcal halved). The kJ figure and the
  // macros are independent checks: when kcal disagrees with kJ by more than 12 %
  // and the macros side with kJ, use kJ.
  if (kcalFromKj != null) {
    const macros = [food.fat, food.carbs, food.protein].every(Number.isFinite) ? food.fat * 9 + food.carbs * 4 + food.protein * 4 : null;
    const off = (a, b) => Math.abs(a - b) > Math.max(5, b * 0.12);
    if (food.kcal == null || off(food.kcal, kcalFromKj) && (macros == null || !off(macros, kcalFromKj) || Math.abs(macros - kcalFromKj) < Math.abs(macros - food.kcal))) {
      if (food.kcal != null) food.kcalCorrected = food.kcal;
      food.kcal = Math.round(kcalFromKj);
    }
  }
  food.gtin=code;
  food.brand=String(product.brands || '').slice(0,120);
  food.markets=(Array.isArray(product.countries_tags)?product.countries_tags:[]).filter(s=>typeof s==='string').slice(0,20);
  food.carbDefinition='as declared';
  food.basis=perMl?'100 ml':'100 g';
  for(const [key,field] of [['kJ','energy-kj'],['fiber','fiber'],['sugar','sugars'],['saltGrams','salt'],['sodiumGrams','sodium'],
    ['saturatedFat','saturated-fat'],['addedSugar','added-sugars']]){
    const value=label[field+'_100g'];
    if(Number.isFinite(value)&&value>=0)food[key]=value;
  }
  return food;
}

// Goals by day: a past day keeps the goal it had then, so a bulk that raises the
// goal does not rewrite how earlier days compare. `history` maps the date a goal
// started to that goal; '0000-00-00' holds the goal from before history began.
const isGoalSet = goals => goals && typeof goals === 'object' && !Array.isArray(goals);
export const goalKeys = [...macroKeys,'trainingCarbs','restCarbs'];

// Keep older v2 backups readable, including the baseline before the first change.
export function validateGoalBackup(goals, history = {}) {
  const valid = value => isGoalSet(value) && Object.entries(value).every(([key,target]) =>
    goalKeys.includes(key) && Number.isFinite(target) && target > 0 && target <= 10000);
  if (!valid(goals) || !isGoalSet(history) || Object.entries(history).some(([date,value]) =>
    !(date === '0000-00-00' || (isYmd(date) && ymd(parseYmd(date)) === date)) || !valid(value))) {
    throw Error('Invalid goals.');
  }
}

// Missing days are unknown. A food with no macro information still contributes calories.
export function diaryWeek(entries, end) {
  const days = Array.from({length:7},(_,i)=>({
    date:ymd(addDays(parseYmd(end),i-6)), count:0, kcal:0, complete:true
  }));
  const byDate = new Map(days.map(day=>[day.date,day]));
  for (const row of entries) {
    const day = byDate.get(row.date);
    if (!day) continue;
    day.count++;
    if (row.kcal == null) day.complete = false;
    else day.kcal += row.kcal * row.portions;
  }
  const logged = days.filter(day=>day.count);
  const known = logged.filter(day=>day.complete);
  return {days, logged:logged.length, known:known.length,
    average:known.length ? Math.round(known.reduce((sum,day)=>sum+day.kcal,0)/known.length) : null};
}

export function goalsOn(history, current, date, today) {
  if (date >= today || !isGoalSet(history)) return current || {};
  const start = Object.keys(history).filter(day => day <= date).sort().at(-1);
  return start && isGoalSet(history[start]) ? history[start] : current || {};
}
export function recordGoalChange(history, previous, next, today) {
  const out = isGoalSet(history) ? { ...history } : {};
  if (!Object.keys(out).some(day => day < today)) out['0000-00-00'] = previous || {};
  out[today] = next;
  return out;
}

const scoreMacros = ['protein', 'carbs', 'fat'];

// Use the same energy weights as the label check. A separate calorie entry
// may be absent or rounded, so each mix uses its own macro-derived total.
function macroShares({protein, carbs, fat}) {
  const total = protein * 4 + carbs * 4 + fat * 9;
  if (!Number.isFinite(total) || total <= 0) return null;
  return {protein:protein * 4 / total, carbs:carbs * 4 / total, fat:fat * 9 / total};
}

/** Overlap of one meal's macro mix with the selected day's personal targets. */
function macroMatch(rows, goals) {
  const target = scoreMacros.every(k => Number.isFinite(goals?.[k]) && goals[k] > 0)
    ? macroShares(goals) : null;
  if (!Array.isArray(rows) || !rows.length) return {score:null, reason:'empty', actual:null, target};

  const grams = {protein:0, carbs:0, fat:0};
  for (const row of rows) {
    const portions = row?.portions ?? 1;
    if (!Number.isFinite(portions) || portions <= 0 ||
        !scoreMacros.every(k => Number.isFinite(row?.[k]) && row[k] >= 0)) {
      return {score:null, reason:target ? 'missing' : 'goals', actual:null, target};
    }
    for (const k of scoreMacros) grams[k] += row[k] * portions;
  }
  const actual = macroShares(grams);
  if (!target) return {score:null, reason:'goals', actual, target};
  if (!actual) {
    const reason = scoreMacros.every(k => grams[k] === 0) ? 'zero' : 'missing';
    return {score:null, reason, actual, target};
  }
  const overlap = scoreMacros.reduce((sum,k) => sum + Math.min(actual[k], target[k]), 0);
  return {score:100 * overlap, reason:null, actual, target};
}

// FDA label Daily Values per 2,000 kcal, expressed in grams. Convert the
// 2.3 g sodium reference to salt to match the editor and BLS. The scoring
// curve and weights below are app choices, not a validated health rating.
const referenceGrams = {fiber:28, saturatedFat:20, saltGrams:2.3 * 2.5, addedSugar:50};

function nutrientSum(rows, key) {
  let total = 0;
  for (const row of rows) {
    const value = qualityAmount(row, key), portions = row?.portions ?? 1;
    if (value == null || !Number.isFinite(portions) || portions <= 0) return null;
    total += value * portions;
  }
  return Number.isFinite(total) ? total : null;
}

export function mealScore(rows, goals) {
  const mix = macroMatch(rows, goals);
  const macroScore = mix.score == null ? null : Math.round(mix.score);
  const fallback = {...mix, score:macroScore};
  if (mix.reason === 'empty') return fallback;
  const energy = nutrientSum(rows, 'kcal');
  if (!(energy > 0)) return fallback;

  // Only compare a nutrient when every ingredient reports it. Missing
  // values never become zero, and total sugars never stand in for added.
  const metrics = qualityKeys.flatMap(key => {
    const grams = nutrientSum(rows, key);
    if (grams == null) return [];
    const reference = referenceGrams[key] * (energy / 2000);
    if (!(reference > 0)) return [];
    const ratio = grams / reference;
    const credit = key === 'fiber' ? ratio : 2 - ratio;
    return [{key, grams, reference, credit:Math.min(1, Math.max(0, credit))}];
  });
  if (!metrics.length) return fallback;

  const mean = metrics.reduce((sum, item) => sum + item.credit, 0) / metrics.length;
  // Each known factor contributes 12.5%. Without a macro comparison,
  // require fiber and at least two other factors for a standalone estimate.
  const standalone = metrics.length >= 3 && metrics.some(m => m.key === 'fiber');
  const weight = macroScore != null ? metrics.length / 8 : standalone ? 1 : 0;
  const score = weight ? Math.round((mix.score ?? 0) * (1 - weight) + 100 * mean * weight) : null;
  return {...mix, score, macroScore, quality:{metrics, weight, score:Math.round(mean * 100)}};
}

// These are display checkpoints for a user's own target. Small differences
// around the target remain in range even when viewing a finished day.
export function calorieStatus(kcal, goal, date, now = new Date()) {
  if (!(goal > 0) || !Number.isFinite(kcal) || date > ymd(now)) return '';
  const tolerance = Math.max(75, goal * .05);
  if (kcal > goal + tolerance) return 'over';
  if (kcal >= goal * .9) return 'near';
  const minute = now.getHours() * 60 + now.getMinutes();
  const checkpoints = [[0,0],[660,.25],[900,.55],[1200,.85],[1320,1]];
  let expected = 1;
  if (date === ymd(now) && minute < 1320) {
    const next = checkpoints.findIndex(([time]) => minute < time);
    const [start, before] = checkpoints[next - 1], [end, after] = checkpoints[next];
    expected = before + (after - before) * (minute - start) / (end - start);
  }
  return (date < ymd(now) || minute >= 660) && kcal < goal * expected - tolerance ? 'behind' : '';
}

export const CALORIE_STATUS_TEXT = {
  over:'Above goal range', near:'Near calorie goal', behind:'Below expected progress',
};

const mealWindows = [[11,14,'Breakfast'], [14,18,'Lunch'], [20,23,'Dinner']];
export function dueMealReminder(entries, now = new Date()) {
  const hour = now.getHours();
  const window = mealWindows.find(([start,end]) => hour >= start && hour < end);
  if (!window) return '';
  const meal = window[2];
  return entries.some(row => row.date === ymd(now) && row.meal === meal) ? '' : meal;
}

import {EXERCISE_LOAD_DATA} from './exercise-load-data.js';
import {exerciseLoad} from './exercise-loads.js';
import {locationById} from './locations.js';
import {loadValues, toKg} from './load-values.js';

const valid = n => Number.isFinite(n) && n >= 0 && n <= 10000 && n === Math.round(n*100)/100;
const positive = n => valid(n) && n > 0;
const list = (a, max=200) => Array.isArray(a)
  ? [...new Set(a.filter(positive))].sort((a,b) => a-b).slice(0,max) : [];
const record = x => x && typeof x === 'object' && !Array.isArray(x);
const barKinds = new Set(['barbell','smith','ez-bar']);
const stackKinds = new Set(['stack','cable','assistance']);
export const COMMON_PLATES = [0.5, 1, 1.25, 2.5, 5, 10, 15, 20, 25];

export function cleanPlates(values) {
  return list(values,Infinity).filter(w => w >= 0.1 && w <= 100).slice(0,32);
}

function cleanStock(data) {
  const clean = {};
  if (Array.isArray(data.plates)) clean.plates = list(data.plates,32);
  if (data.counts !== undefined) {
    // Invalid or absent counts on a counted inventory never mean unlimited.
    clean.counts = Object.fromEntries(Object.entries(record(data.counts) ? data.counts : {})
      .filter(([size,n]) => positive(Number(size)) && Number.isSafeInteger(n) && n >= 0)
      .slice(0,32).map(([size,n]) => [String(Number(size)),n]));
  }
  return clean;
}

function addStackOptions(profile, data) {
  if (!profile.stack?.length && !profile.increment) return;
  const addons = list(data.addons,32);
  if (addons.length) profile.addons = addons;
}

function cleanOverride(data) {
  if (!record(data)) return {};
  const out = cleanStock(data);
  if (valid(data.bar)) out.bar = data.bar;
  if (positive(data.max)) out.max = data.max;
  if (Array.isArray(data.rack)) out.rack = list(data.rack);
  if (Array.isArray(data.stack)) out.stack = list(data.stack);
  else if (positive(data.start) && positive(data.increment)) {
    out.start = data.start;
    out.increment = data.increment;
  }
  addStackOptions(out,data);
  return out;
}

// Older Plan settings are always kg. Keep profiles accepted under the original
// catalogue equipment even when a reviewed exercise now uses another rule.
// Retaining a profile does not make it eligible for suggestions.
export function cleanMachineLoads(input) {
  const profiles = [];
  for (const [id,data] of Object.entries(input || {}).slice(0,200)) {
    if (!EXERCISE_LOAD_DATA.has(id) || !record(data)) continue;
    const {kind,equipment} = exerciseLoad({name:id});
    const {bar,stack,start,increment,max,rack} = data;
    let next;
    if (barKinds.has(kind) || equipment === 'barbell' || equipment === 'smith machine') {
      if (valid(bar) && bar <= 1000) next = {bar};
    } else if (stackKinds.has(kind) || kind === 'manual' || equipment === 'machine' || equipment === 'cable') {
      const weights = list(stack,150).filter(w => w <= 1000);
      if (weights.length) next = {stack:weights};
      else if (positive(start) && start <= 1000 && positive(increment) && increment <= 1000) next = {start,increment};
      if (next) addStackOptions(next,data);
    } else if (['dumbbell','kettlebell'].includes(kind)) {
      const weights = list(rack);
      if (weights.length) next = {rack:weights};
    }
    if (next) profiles.push([id, positive(max) ? {...next,max} : next]);
  }
  return Object.fromEntries(profiles);
}

function validKey(key) {
  if (EXERCISE_LOAD_DATA.has(key)) return true;
  if (!key.startsWith('[') || key.length > 300) return false;
  try {
    const [name,unilateral,attachment,grip] = JSON.parse(key);
    if (!EXERCISE_LOAD_DATA.has(name) || typeof unilateral !== 'boolean') return false;
    const rule = exerciseLoad({name,unilateral,attachment,grip});
    return rule.complete && rule.key === key;
  } catch { return false; }
}

// Native inventories are scoped to a gym and have their OWN unit. Overrides
// accept either a canonical ID or the exact exerciseLoad(...).key.
export function cleanLoadEquipment(input) {
  const gyms = [];
  for (const [gym,data] of Object.entries(input || {})) {
    if ((gym !== 'other' && !locationById(gym)) || !record(data) ||
        (data.unit !== undefined && !['kg','lb'].includes(data.unit))) continue;
    const profile = {unit:data.unit || 'kg',...cleanStock(data)};
    for (const key of ['bar','ezBar']) if (valid(data[key])) profile[key] = data[key];
    for (const key of ['dumbbellRack','kettlebellRack']) if (Array.isArray(data[key])) profile[key] = list(data[key]);
    // The catalogue has more than 200 configurable lifts before setup keys.
    // validKey already bounds these to known IDs and compatible setups.
    if (record(data.overrides)) profile.overrides = Object.fromEntries(Object.entries(data.overrides)
      .filter(([key]) => validKey(key)).map(([key,data]) => [key,cleanOverride(data)])
      .filter(([,data]) => Object.keys(data).length));
    gyms.push([gym,profile]);
  }
  return Object.fromEntries(gyms);
}

// A gym's marked plates and counts travel together. Older size lists are
// always in kg, even if the gym's bar or the workout display is in lb.
export function gymPlateInventory(settings, locationId = settings.locationId) {
  const gym = locationId || 'other';
  const site = settings.loadEquipment?.[gym];
  if (Array.isArray(site?.plates)) {
    return {plates:site.plates, counts:site.counts, unit:site.unit || 'kg', fromEquipment:true};
  }
  const active = gym === (settings.locationId || 'other') ? settings.gymPlates : undefined;
  return {plates:active ?? settings.plateInventories?.[gym], unit:'kg', fromEquipment:false};
}

// A step is a starting suggestion for an unconfigured stack. It never
// describes a plate-loaded machine, even if the lift has a similar name.
function defaultStackStep({kind,id}, unit) {
  const kg = kind === 'stack' && /(?:^| )leg press$/.test(id) ? 10
    : /lat pulldown$/.test(id) ? 5
    : kind === 'cable' || /lateral raises?$/.test(id) ? 2.5 : 5;
  return unit === 'lb' ? kg * 2 : kg;
}

export function equipmentSpec(rule, settings = {}) {
  const {kind,key,id} = rule;
  const gym = settings.locationId || 'other';
  const site = settings.loadEquipment?.[gym] || {};
  const native = site.unit || 'kg';
  // Old kg profiles were global. Once a gym has its own inventory, clearing
  // a local override must not silently restore another gym's bar or pins.
  const legacy = settings.loadEquipment?.[gym] ? {} : settings.machineLoads?.[id] || {};
  const common = site.overrides?.[id];
  const specific = site.overrides?.[key];
  // A newly configured pin sequence replaces the prior stack as a whole.
  const profile = specific ?? common ?? legacy;
  const unit = specific || common ? native : 'kg';
  // Ordinary bodyweight movements have no implied loading implement.
  // Exact added load remains available. Weighted pulls and dips use 'added'.
  if (kind === 'bodyweight' && !profile.rack && !profile.plates)
    return {type:'rack',unit:native};
  if (stackKinds.has(kind) || kind === 'manual' && (profile.stack || profile.increment)) {
    if (stackKinds.has(kind) && !profile.stack && !profile.increment && rule.complete) {
      const markings = site.unit || (!settings.machineLoads && settings.weightUnit === 'lb' ? 'lb' : 'kg');
      const step = defaultStackStep(rule,markings);
      return {type:'stack',unit:markings,start:step,increment:step,suggested:true,max:profile.max};
    }
    return {type:'stack',unit,stack:profile.stack,start:profile.start,increment:profile.increment,
      max:profile.max,addons:profile.addons};
  }
  if (kind === 'dumbbell' || kind === 'kettlebell' || kind === 'manual' || profile.rack) {
    const stock = kind === 'dumbbell' ? site.dumbbellRack : kind === 'kettlebell' ? site.kettlebellRack : undefined;
    return {type:'rack',unit:profile.rack ? unit : native,rack:profile.rack ?? stock,max:profile.max};
  }
  const override = specific?.plates ? specific : common?.plates ? common : null;
  const {plates, counts, unit:plateUnit} = override ? {...override,unit:native} : gymPlateInventory(settings);
  const maxKg = profile.max == null ? undefined : toKg(profile.max,unit);
  if (rule.singlePlate) {
    const n = rule.horns;
    // Two handheld plates are logged as a combined total and must both exist.
    const rack = (plates || []).filter(w => !counts || counts[w] >= n).map(w => +(n*w).toFixed(2));
    return {type:'rack',unit:plateUnit,rack,maxKg};
  }
  const spec = {type:'plates',unit:plateUnit,plates,counts,sides:rule.horns || 1,maxKg};
  if (!barKinds.has(kind)) return spec;
  const configured = specific?.bar ?? common?.bar;
  const regular = kind === 'barbell' && rule.horns === 2 && !rule.issue && !rule.specialBar;
  const shared = regular ? site.bar : kind === 'ez-bar' ? site.ezBar : undefined;
  const bar = configured ?? legacy.bar ?? shared;
  const barUnit = configured == null && legacy.bar != null ? 'kg' : native;
  return {...spec,type:'bar',bar,barUnit};
}

// Reuse the gym's normal machine settings, including an existing setup-specific
// start, maximum and add-ons. Explicit lists of pins always take precedence.
export function withStackStep(settings, rule, step) {
  const spec = equipmentSpec(rule,settings);
  if (!positive(step) || !rule.complete || spec.type !== 'stack' || !spec.increment ||
      spec.stack || step === spec.increment) return settings;
  const gym = settings.locationId || 'other';
  const site = settings.loadEquipment?.[gym] || {unit:spec.unit,overrides:settings.machineLoads};
  const key = site.overrides?.[rule.key] ? rule.key : rule.id;
  const start = spec.start === spec.increment ? step : spec.start;
  if (spec.max && start > spec.max) return settings;
  const profile = {...site.overrides?.[key],start,increment:step};
  const overrides = {...site.overrides,[key]:profile};
  return {...settings,loadEquipment:{...settings.loadEquipment,[gym]:{...site,overrides}}};
}

// Support a kg override on a bar loaded with lb plates without rounding the
// empty bar to a different physical weight. Details describe the native stock.
export function equipmentValues(spec, ceilingKg, workingKg) {
  if (spec.maxKg !== undefined) ceilingKg = Math.min(ceilingKg,spec.maxKg);
  if (spec.type !== 'bar' || !spec.barUnit || spec.barUnit === spec.unit)
    return loadValues(spec,ceilingKg,workingKg);
  const kg = toKg(spec.bar,spec.barUnit);
  if (!(kg >= 0 && kg <= ceilingKg)) return [];
  const plates = loadValues({...spec,type:'plates'},+(ceilingKg-kg).toFixed(10),workingKg-kg);
  return [...(kg > 0 ? [{kg,detail:'bar only'}] : []),
    ...plates.map(p => ({...p,kg:+(kg+p.kg).toFixed(10),detail:p.detail+' + bar'}))];
}

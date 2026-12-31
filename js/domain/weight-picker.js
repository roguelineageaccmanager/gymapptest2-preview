// Single calculation for the weight wheel and automatic warm-up rows.
// Context inputs, existing preferences and output .kg/.w always use stored kg.
import {exerciseLoad} from './exercise-loads.js';
import {equipmentSpec, equipmentValues} from './load-equipment.js';
import {fromKg, toKg} from './load-values.js';
import {comparableRows, recordedSetup} from './set-setup.js';

const positive = value => Number.isFinite(Number(value)) && Number(value) > 0;
const present = value => value !== '' && value != null && Number.isFinite(Number(value)) && Number(value) >= 0;
const precision = 0.00000051;
const same = (a,b) => Math.abs(a-b) <= precision;
const display = (kg,unit) => +fromKg(kg,unit).toFixed(5);

// Only explicitly programmed, automatic straight-bar rounds can use estimates.
// The equipment picker, gym inventory and specialty bars stay exact-only.
function planningSpec(rule,settings,context) {
  const spec = equipmentSpec(rule,settings);
  if (!context.programmed || settings.autoWarmup === false || !rule.canWarmup ||
      rule.kind !== 'barbell' || rule.specialBar || rule.issue || rule.horns !== 2 ||
      spec.type !== 'bar' || spec.plates?.length === 0 || (spec.bar != null && spec.plates)) return spec;
  const gym = settings.loadEquipment?.[settings.locationId || 'other'];
  const unit = spec.plates ? spec.unit : gym?.unit || (spec.bar != null ? spec.barUnit : settings.weightUnit) || 'kg';
  const barUnit = spec.bar != null ? spec.barUnit : gym?.unit || unit;
  const bar = spec.bar ?? (barUnit === 'lb' ? 45 : 20);
  // These are loading increments for an estimated total, never plate instructions.
  return {...spec,unit,barUnit,bar,estimated:true,unknownPlates:!spec.plates,
    plates:spec.plates ?? (unit === 'lb' ? [2.5,5,10,25,35,45] : [2.5,5,10,15,20,25])};
}

// logs.cleanSet stores a 12-character decimal. Convert only on a user action,
// never while displaying an existing entry or toggling the display unit.
export function entryKilograms(value, unit='kg') {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d*\.?\d+$/.test(value.trim())) return null;
  const kg = toKg(Number(value),unit);
  if (!Number.isFinite(kg) || kg < 0) return null;
  const stored = unit === 'lb' ? +kg.toFixed(6) : kg;
  return String(stored).length <= 12 && !(stored === 0 && kg > 0) ? stored : null;
}

function reference(exercise, rule, settings, context) {
  if (context.workingKg != null) return positive(context.workingKg)
    ? {workingKg:Number(context.workingKg),source:'working'} : {};
  const side = context.side || exercise.side;
  const base = {...exercise,unilateral:rule.unilateral,grip:rule.grip,attachment:rule.attachment,side};
  for (const [index,row] of (context.workingRows || []).entries()) {
    if (!row || !present(row.w)) continue;
    if (side && (row.setup?.side || (index%2 ? 'R':'L')) !== side) continue;
    const saved = recordedSetup(base,row);
    if (exerciseLoad({...base,...saved}).key !== rule.key) continue;
    return positive(row.w) ? {workingKg:Number(row.w),source:'working'} : {};
  }
  const first = loadHistoryRows(base,settings,context,rule).find(row => row.done);
  return positive(first?.w) ? {workingKg:Number(first.w),source:'history'} : {};
}

// Keep completed logs intact. New work and automatic rounds must use the
// same date, setup, side, gym and inventory when consulting a previous set.
export function loadHistoryRows(exercise, settings, context, rule = exerciseLoad(exercise)) {
  if (!context.logs || !rule.complete) return [];
  const base = {...exercise,unilateral:rule.unilateral,grip:rule.grip,
    attachment:rule.attachment,side:context.side || exercise.side};
  const history = Object.fromEntries(Object.entries(context.logs)
    .filter(([date]) => !context.date || date <= context.date)
    .map(([date,sessions]) => [date,sessions.filter(s =>
      (s.locationId == null || s.locationId === (settings.locationId || '')) &&
      (context.excludeSessionId == null || s.id !== context.excludeSessionId))]));
  const rows = comparableRows(history,base);
  // Display-only history preserves the original load even after a rack change.
  if (!rows.length || context.displayOnly) return rows;
  const spec = planningSpec(rule,settings,context);
  // A default wheel is not evidence that an earlier manual load was unavailable.
  if (spec.unknownPlates || spec.suggested) return rows;
  const configured = spec.rack || spec.stack || spec.plates || spec.increment || spec.bar != null;
  const top = rows.reduce((max,row)=>positive(row.w) ? Math.max(max,Number(row.w)) : max,0);
  const values = rule.canEnterWeight && configured ? equipmentValues(spec,top+precision) : [];
  return rows.map(row=>{
    if (!present(row.w)) return row;
    if (rule.canEnterWeight && (!configured || (rule.convention === 'added-only' && Number(row.w) === 0)
        || values.some(v=>same(v.kg,Number(row.w))))) return row;
    return {...row,w:''};
  });
}

export function warmupFraction(rule) {
  if (rule.compound && /(?:^| )leg press$/.test(rule.id)) return 0.75;
  return rule.compound ? (rule.kind === 'cable' ? 0.6 : 0.7) : rule.kind === 'cable' ? 0.5 : 0.6;
}

function closest(options, target, lighterTie) {
  let best;
  for (const item of options) {
    if (!best || Math.abs(target-item.kg) < Math.abs(target-best.kg) - precision ||
        (same(Math.abs(target-item.kg),Math.abs(target-best.kg)) && (lighterTie ? item.kg < best.kg : item.kg > best.kg))) best = item;
  }
  return best;
}

// The manual picker can still show stock before a working set is entered.
export function warmupOptions(values, workingKg, excludeKg=[]) {
  return values.filter(item => item.kg > 0 && (!positive(workingKg) || item.kg < workingKg-precision) &&
    !excludeKg.some(used => present(used) && same(item.kg,Number(used))));
}

// Fractions are requested warm-up rounds. Never add filler weights when
// several targets collapse to the same pin. Left and right run separately.
export function warmupChoices(values, workingKg, fractions, preference={}, excludeKg=[]) {
  if (!positive(workingKg)) return [];
  const lighter = warmupOptions(values,workingKg,excludeKg);
  if (!lighter.length) return [];
  // Prefer convenient loading steps. Manual entry and saved preferences
  // still have access to every achievable weight.
  const steps = lighter.filter(item=>item.warmupStep);
  const candidates = steps.length ? steps : lighter;
  const requests = fractions.filter(n => n > 0 && n < 1).sort((a,b) => a-b).slice(-12);
  const rounds = new Map();
  for (const [i,fraction] of requests.entries()) {
    const saved = i === requests.length-1 && Number.isFinite(preference?.w)
      && (preference.from == null || same(preference.from,workingKg))
      && lighter.find(item => same(item.kg,preference.w));
    // At the three-quarter target take the lighter option on a tie, e.g.
    // an 80 kg warm-up for 120 kg on a stack with 20 kg steps.
    const choice = saved || closest(candidates,workingKg*fraction,fraction === 0.75);
    rounds.set(choice.kg,choice);
  }
  return [...rounds.values()].sort((a,b)=>a.kg-b.kg);
}

// A programmed count is different from a list of independent percentages.
// Choose the last load first and reserve enough lighter steps for earlier
// rounds. A finished or manually entered round bounds its neighbors.
export function programmedWarmups({values,workingKg,rule}, slots) {
  const rounds = Array(slots.length).fill(null);
  if (!positive(workingKg)) return rounds;
  const lighter = warmupOptions(values,workingKg);
  const steps = lighter.filter(v=>v.warmupStep);
  // A bare bar is also a valid first stage when only one lighter pair fits.
  const candidates = steps.length ? lighter.filter(v=>v.warmupStep ||
    (steps.length < slots.length && v.detail==='bar only')) : lighter;
  const final = warmupFraction(rule);
  let start = 0, lower = 0;
  for (let end=0;end<=slots.length;end++) {
    if (end < slots.length && !positive(slots[end])) continue;
    const upper = Number(slots[end] || workingKg);
    let options = candidates.filter(v=>v.kg > lower+precision && v.kg < upper-precision);
    const count = Math.min(end-start,options.length);
    for (let i=count-1;i>=0;i--) {
      const fraction = final * (start+i+2) / (slots.length+1);
      const pick = closest(options.slice(i),workingKg*fraction,same(fraction,0.75));
      rounds[start+i] = pick;
      options = options.slice(0,options.indexOf(pick));
    }
    start = end+1;
    lower = upper;
  }
  return rounds;
}

function ceiling(spec, context, workingKg, unit) {
  const high = Math.max(workingKg || 0, present(context.currentKg) ? Number(context.currentKg) : 0);
  // This is a search window only. Exact entry is independent of it.
  // A stored lb total can round just below its native plate combination.
  if (positive(context.ceilingKg)) return Math.max(high,Number(context.ceilingKg),(workingKg || 0)+precision);
  const extra = spec.type === 'stack' && Array.isArray(spec.addons)
    ? Math.max(0,...spec.addons.filter(Number.isFinite)) : 0;
  const explicit = spec.stack || spec.rack;
  if (explicit?.length) return Math.max(high,toKg(+(Math.max(...explicit)+extra).toFixed(2),spec.unit));
  if (spec.type === 'stack' && positive(spec.max)) return Math.max(high,toKg(spec.max,spec.unit));
  if (spec.type === 'stack' && positive(spec.start) && positive(spec.increment))
    return Math.max(toKg(+(spec.start+spec.increment*39+extra).toFixed(2),spec.unit),high+toKg(spec.increment*10,spec.unit));
  const base = spec.type === 'bar' ? toKg(spec.bar,spec.barUnit || spec.unit) || 0 : 0;
  if (spec.counts && spec.plates?.length) {
    const total = spec.plates.reduce((sum,size) =>
      sum + size * spec.sides * Math.floor((spec.counts[size] || 0) / spec.sides),0);
    return Math.max(high,base+toKg(total,spec.unit)+precision);
  }
  const first = spec.plates?.length ? toKg(Math.min(...spec.plates)*spec.sides,spec.unit) : 0;
  return Math.max(toKg(100,unit),high+toKg(40,unit),base+first);
}

// Compare the unrounded target to physical pins. Rounding a converted pound
// load to hundredths of a kg before this lookup can skip a whole pin.
export function progressionLoad(exercise, settings, hint) {
  const target = hint.last + hint.step;
  return weightPickerOptions(exercise,settings,{workingKg:target}).values
    .find(item=>item.kg >= target-precision)?.value ?? null;
}

export function weightPickerOptions(exercise, settings={}, context={}) {
  const rule = exerciseLoad(exercise,{historical:!!context.historical});
  const unit = settings.weightUnit === 'lb' ? 'lb' : 'kg';
  let label = rule.label.replace('kg',unit);
  const currentKg = present(context.currentKg) ? Number(context.currentKg) : null;
  const empty = {rule,unit,label,values:[],warmups:[],currentKg,selectedIndex:-1,
    exactAllowed:rule.canEnterWeight,workingKg:null,source:null};
  if (!rule.canEnterWeight) return {...empty,reason:'no-weight'};
  if (!rule.complete || rule.legacyTotalLoad) return {...empty,reason:context.historical ? 'historical' : 'select-setup'};
  const {workingKg,source} = reference(exercise,rule,settings,context);
  const spec = planningSpec(rule,settings,context);
  if (spec.addons?.length) label = unit+' including add-on'+(rule.unilateral ? ' / side' : '');
  const limit = ceiling(spec,context,workingKg,unit);
  const stock = equipmentValues(spec,limit,workingKg);
  if (rule.convention === 'added-only') stock.unshift({kg:0,detail:'Bodyweight only'});
  const values = stock.map(item => ({...item,value:display(item.kg,unit)}));
  const warmups = rule.canWarmup && settings.autoWarmup !== false
    ? warmupChoices(values,workingKg,context.fractions ?? [warmupFraction(rule)],context.preference,context.excludeKg)
    : [];
  const selectedIndex = currentKg == null ? -1 : values.findIndex(v=>same(v.kg,currentKg));
  return {...empty,label,values,warmups,selectedIndex,stockUnit:spec.unit,ceilingKg:limit,
    ...(spec.estimated ? {estimated:true} : {}),
    workingKg:workingKg ?? null,source:source ?? null,
    reason:values.length ? null : 'exact-only'};
}

import { CATALOG } from './catalog.js';
import { exerciseId } from './exercises.js';
import { measurement } from './measurement.js';
import { bodyLoadMode } from './exercise-logging.js';

const equipmentByLift = new Map(CATALOG.map(item=>[exerciseId(item.name),item.equipment]));
const CATALOG_UNI = new Map(CATALOG.map(item=>[exerciseId(item.name),!!item.unilateral]));
const supported = new Set(['cable','machine','plate-loaded machine','smith machine','barbell','dumbbell','kettlebells']);

export function warmupProfile(exercise) {
  const equipment = equipmentByLift.get(exerciseId(exercise.name));
  if (measurement(exercise) === 'seconds' || bodyLoadMode(exercise.name) || !supported.has(equipment)) return null;
  const compound = /press|squat|deadlift|pulldown|bench|row|lunge/i.test(exercise.name) && !/pressdown|pushdown|curl|fly|raise|extension|kickback/i.test(exercise.name);
  // One short starting suggestion. A lighter cable accessory needs less load
  // than the first compound lift. Never translate stack kg across machines.
  const fraction = compound ? (equipment === 'cable' ? 0.6 : 0.7) : equipment === 'cable' ? 0.5 : 0.6;
  const unilateral = exercise.unilateral ?? CATALOG_UNI.get(exerciseId(exercise.name));
  return {equipment,compound,fraction,reps:compound ? 3 : 5,name:exercise.name,unilateral:!!unilateral};
}
export function warmupWeight(load,fraction,step) {
  if (!(load > 0) || !Number.isFinite(Number(load))) return '';
  const increment = step > 0 ? step : 0.1;
  const rounded = Math.round(load*fraction/increment)*increment;
  const maxBelow = (Math.ceil(load/increment)-1)*increment;
  const weight = Math.min(maxBelow,Math.max(increment,rounded));
  return weight > 0 ? +weight.toFixed(2) : '';
}

// Warm-ups the gym can actually load, below the first working set.
// - Plate-loaded machines: one or two common plates (20, 10, 5 kg) per loaded
//   side. A two-sided machine (leg press, chest press) logged as a total loads
//   both sides evenly; a one-arm/one-leg version loads the working side.
// - Smith machines: use plate arithmetic only if the bar's starting load is known.
//   Counterbalanced machines can have very different starting loads.
// - Cable stacks: 2.5 kg steps up to 20 kg, then 5 kg steps.
// Never the working weight or heavier; nothing at all when no lighter load fits.
const PLATES = [20, 10, 5];
export const COMMON_PLATES = [0.5, 1, 1.25, 2.5, 5, 10, 15, 20, 25];
export function cleanPlates(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter(value => Number.isFinite(value) && value >= 0.1 &&
    value <= 100 && value === Math.round(value * 100) / 100))].sort((a,b) => a-b).slice(0,32);
}
export function cleanMachineLoads(input) {
  const valid = value => Number.isFinite(value) && value>=0 && value<=1000 && value===Math.round(value*100)/100;
  const profiles = [];
  for (const [id, data] of Object.entries(input).slice(0,200)) {
    const equipment = equipmentByLift.get(id);
    if (!data || typeof data !== 'object') continue;
    if (equipment==='smith machine' || equipment==='barbell') {
      if (valid(data.bar)) profiles.push([id,{bar:data.bar}]);
    } else if (equipment==='machine' || equipment==='cable') {
      const stack = Array.isArray(data.stack) ? [...new Set(data.stack.filter(w=>valid(w)&&w>0))].sort((a,b)=>a-b).slice(0,150) : [];
      if (stack.length) profiles.push([id,{stack}]);
      else if (valid(data.start) && data.start>0 && valid(data.increment) && data.increment>0)
        profiles.push([id,{start:data.start,increment:data.increment}]);
    }
  }
  return Object.fromEntries(profiles);
}
const ONE_HORN = /t[ -]bar|belt squat|leg extension|leg curl|preacher|pullover|crunch|triceps dip|lateral raise|rear delt/i;

/** Per-side plate loads using at most `max` plates, lightest first. */
function plateLoads(max = 2) {
  const out = new Map([[0, []]]);
  const add = (plates) => { const sum = plates.reduce((a, b) => a + b, 0); if (!out.has(sum) || out.get(sum).length > plates.length) out.set(sum, plates); };
  for (const a of PLATES) { add([a]); for (const b of PLATES) if (b <= a) add([a, b]); }
  // Heavy sleds need more than two plates: 20s plus at most one smaller plate.
  if (max > 2) for (let n = 2; n <= 8; n++) for (const extra of [0, 10, 5]) add([...Array(n).fill(20), ...(extra ? [extra] : [])]);
  return [...out].sort((a, b) => a[0] - b[0]);
}
const platesText = plates => {
  const twenties = plates.filter(p => p === 20).length, rest = plates.filter(p => p !== 20);
  return [...(twenties > 2 ? [twenties + '×20'] : Array(twenties).fill(20)), ...rest].join('+');
};
// One or two plates per side first; more only when that would be far too light.
function platePick(toTotal, target, working) {
  const pick = max => nearest(plateLoads(max).map(([side, plates]) => ({ total: toTotal(side), side, plates })), target, working);
  const simple = pick(2);
  return simple && simple.total >= working * 0.5 ? simple : pick(3) || simple;
}

// Each size can be reused. Work in hundredths of a kilo to keep decimal
// plate sizes exact. Store the lightest plate count for each reachable load.
function customPlatePick(plates, sides, bar, target, working) {
  const limit = Math.min(100000, Math.ceil((working-bar)*100/sides-1e-8)-1);
  if (limit < 0) return null;
  const counts = new Int32Array(limit+1).fill(-1);
  const last = new Int16Array(limit+1);
  const sizes = plates.map(p => Math.round(p*100)).reverse();
  counts[0] = 0;
  let best = -1;
  let gap = Infinity;
  for (let weight=0; weight<=limit; weight++) {
    if (counts[weight] < 0) continue;
    const total = bar + weight*sides/100;
    const delta = Math.abs(target-total);
    if (total > 0 && (delta < gap-1e-9 || (Math.abs(delta-gap)<1e-9 &&
        (counts[weight] < counts[best] || (counts[weight] === counts[best] && weight > best))))) {
      best=weight;
      gap=delta;
    }
    for (const size of sizes) {
      const next = weight+size;
      if (next<=limit && (counts[next]<0 || counts[next]>counts[weight]+1)) {
        counts[next]=counts[weight]+1;
        last[next]=size;
      }
    }
  }
  if (best < 0) return null;
  const used = new Map();
  for (let weight=best; weight>0; weight-=last[weight]) {
    const size = last[weight]/100;
    used.set(size,(used.get(size)||0)+1);
  }
  return {w:+(bar+best*sides/100).toFixed(2), detail:[...used].sort((a,b)=>b[0]-a[0])
    .map(([size,count]) => count>1 ? count+'×'+size : String(size)).join('+')};
}

/** Picks the candidate nearest the target and below the working load: ties go heavier. */
function nearest(candidates, target, working) {
  let best = null;
  for (const item of candidates) {
    if (!(item.total > 0) || item.total >= working - 1e-9) continue;
    const gap = Math.abs(item.total - target);
    if (!best || gap < best.gap - 1e-9 || (Math.abs(gap - best.gap) < 1e-9 && item.total > best.total)) best = { ...item, gap };
  }
  return best;
}

/** Weight stacks: 2.5 kg steps up to 20 kg, then 5 kg steps (or the gym's own stack). */
function stackPick(working, fraction, stack) {
  const target = working * fraction;
  const lower = Math.max(25, Math.floor(target / 5) * 5);
  const weights = stack?.length ? stack : [2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, lower, lower + 5];
  const pick = nearest(weights.filter(Number.isFinite).map(total => ({total})), target, working);
  return { w: pick?.total ?? '', detail: '' };
}

function stackWeights(working, fraction, setup) {
  if (setup.stack?.length) return setup.stack;
  const {start,increment} = setup;
  if (!(start>0 && increment>0)) return undefined;
  const index = Math.max(0,Math.floor((working*fraction-start)/increment));
  return [start,start+index*increment,start+(index+1)*increment].map(w=>+w.toFixed(2));
}

/**
 * The suggested warm-up for one working load: { w, detail } where `w` uses the
 * same convention as the logged set (total, or the working side) and `detail`
 * says how to load it. Empty `w` means: no lighter load fits, so no suggestion.
 */
export function warmupPlan(load, profile, step, setup = {}) {
  const exercise = profile || {};
  const working = Number(load);
  if (!profile || !(working > 0) || !Number.isFinite(working)) return { w: '', detail: '' };
  const fraction = profile.fraction ?? (profile.compound ? 0.7 : 0.6);
  const plates = cleanPlates(setup.plates);
  if (plates.length && ['smith machine','barbell','plate-loaded machine'].includes(profile.equipment)) {
    const machine = profile.equipment === 'plate-loaded machine';
    const standardBar = profile.equipment === 'barbell' &&
      !/\bez\b|curl|skull|preacher|landmine|meadows row|safety bar|t-bar|trap bar/i.test(exercise.name || '');
    const bar = machine ? 0 : Number.isFinite(setup.bar) && setup.bar >= 0 ? setup.bar : standardBar ? 20 : null;
    if (bar === null) return {w:'',detail:''};
    const sides = machine && (exercise.unilateral || ONE_HORN.test(exercise.name || '')) ? 1 : 2;
    const pick = customPlatePick(plates,sides,bar,working*fraction,working);
    if (!pick) return {w:'',detail:''};
    const suffix = sides === 2 ? '/side' : '';
    return {...pick, detail:pick.detail ? pick.detail+suffix+(machine ? '' : ' + bar') : 'bar only'};
  }
  if (profile.equipment === 'cable' || profile.equipment === 'machine')
    return stackPick(working, fraction, stackWeights(working,fraction,setup));
  if (profile.equipment === 'smith machine') {
    if (!Number.isFinite(setup.bar) || setup.bar < 0) return {w:warmupWeight(working, fraction, step || 2.5),detail:''};
    const bar = setup.bar;
    const total = working; // one-side Smith moves still load the whole bar
    const pick = platePick(side => bar + side * 2, total * fraction, total);
    if (!pick) return { w: '', detail: '' };
    return { w: pick.total, detail: pick.plates.length ? platesText(pick.plates) + '/side + bar' : 'bar only' };
  }
  if (profile.equipment === 'plate-loaded machine') {
    const sides = exercise.unilateral || ONE_HORN.test(exercise.name || '') ? 1 : 2;
    const pick = platePick(side => side * sides, working * fraction, working);
    if (!pick) return { w: '', detail: '' };
    return { w: pick.total, detail: platesText(pick.plates) + (sides === 2 && !exercise.unilateral ? '/side' : '') };
  }
  if (profile.equipment === 'barbell' && Number.isFinite(setup.bar) && setup.bar >= 0) {
    const pick = platePick(side => setup.bar + side*2,working*fraction,working);
    if (!pick) return {w:'',detail:''};
    return {w:pick.total,detail:pick.plates.length ? platesText(pick.plates)+'/side + bar' : 'bar only'};
  }
  if (profile.equipment === 'barbell' && working > 20 && !/\bez\b|curl|skull|preacher|landmine|meadows row|safety bar|t-bar|trap bar/i.test(exercise.name || '')) {
    const pick = platePick(side => 20 + side * 2, working * fraction, working);
    if (pick) return { w: pick.total, detail: pick.plates.length ? platesText(pick.plates) + '/side + bar' : 'bar only' };
  }
  // Dumbbells, kettlebells and odd bars: the nearest common 2.5 kg step below.
  return { w: warmupWeight(working, fraction, step > 0 ? step : 2.5), detail: '' };
}

/** Treat saved warm-up weights as suggestions, never as overrides of a lighter session. */
export function preferredWarmup(load, profile, step, preference = {}, setup = {}) {
  const working = Number(load);
  const saved = preference.w;
  if (Number.isFinite(saved) && saved >= 0 && saved < working) return {w:saved, detail:''};
  return warmupPlan(load,profile,step,setup);
}

/** Just the weight, for callers that do not show how to load it. */
export function setupWarmupWeight(load, profile, step) {
  return warmupPlan(load, profile, step).w;
}

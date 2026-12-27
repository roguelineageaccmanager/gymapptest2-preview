// Equipment is described in its native unit. Convert each complete load once
// so e.g. two 45 lb plates stay a pair when the display switches to kg.
const KG_PER_LB = 0.45359237;
export function toKg(value, unit = 'kg') {
  if (!Number.isFinite(value)) return NaN;
  if (unit === 'lb') return +(value * KG_PER_LB).toFixed(10);
  return unit === 'kg' ? value : NaN;
}
export function fromKg(kg, unit = 'kg') {
  if (!Number.isFinite(kg)) return NaN;
  if (unit === 'lb') return +(kg / KG_PER_LB).toFixed(10);
  return unit === 'kg' ? kg : NaN;
}

// Guard the work done on one request. These are search bounds, never claims
// about a machine's capacity or limits on a manually entered weight.
const MAX_PER_SIDE_KG = 1000;
const MAX_PLATE_SIZES = 32;
const MAX_STACK_VALUES = 250000;

function hundredths(value) {
  if (!Number.isFinite(value) || value < 0) return NaN;
  const ticks = Math.round(value * 100);
  return Number.isSafeInteger(ticks) && Math.abs(value * 100 - ticks) < 1e-8 ? ticks : NaN;
}

function weights(values, top) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(hundredths).filter(n => n > 0 && n <= top))].sort((a,b) => a-b);
}

function gcd(a, b) {
  while (b) [a,b] = [b, a % b];
  return a;
}

// Record the fewest plates for every reachable per-side load. Each size
// gets one row, so reconstructing a combination can never reuse a limited
// plate from a later row. Split finite stock into binary groups (1, 2, 4,
// remainder) and visit sums backwards to use each group at most once.
function combinations(stock, limit) {
  const best = new Uint32Array(limit + 1).fill(limit + 1);
  best[0] = 0;
  let bound = 0;
  for (const item of stock) {
    const {size, count} = item;
    const take = new Uint32Array(limit + 1);
    item.take = take;
    function add(sum, amount) {
      const previous = sum - amount * size;
      const total = best[previous] + amount;
      if (total <= best[sum]) {
        best[sum] = total;
        take[sum] = take[previous] + amount;
      }
    }
    if (count >= Math.floor(limit / size)) {
      bound = limit;
      for (let sum = size; sum <= limit; sum++) add(sum, 1);
    } else {
      let left = count;
      for (let group = 1; left > 0; group *= 2) {
        const amount = Math.min(group, left);
        bound = Math.min(limit, bound + amount * size);
        for (let sum = bound; sum >= amount * size; sum--) add(sum, amount);
        left -= amount;
      }
    }
  }
  return best;
}

const plateLabel = (weight, count) => count === 1 ? String(weight) : count + '×' + weight;

function plateLoads(spec, top, add, workTicks) {
  const hasBar = spec.type === 'bar';
  const base = hasBar ? hundredths(spec.bar) : 0;
  const sides = spec.sides ?? (hasBar ? 2 : 1);
  if (!(base <= top) || (sides !== 1 && sides !== 2)) return;
  if (base > 0) add(base, 'bar only');
  const perSide = Math.min(Math.floor((top - base) / sides), Math.floor(fromKg(MAX_PER_SIDE_KG, spec.unit) * 100));
  const stock = [];
  for (const ticks of weights(spec.plates, perSide)) {
    const weight = ticks / 100;
    // A size-only inventory means reusable stock, as in gymPlates. When
    // counts exist they are actual plates across all loaded sides.
    let count = Infinity;
    if (spec.counts !== undefined) {
      if (!spec.counts || !Object.hasOwn(spec.counts,weight) || !Number.isSafeInteger(spec.counts[weight])) continue;
      count = Math.floor(spec.counts[weight] / sides);
    }
    if (count > 0) stock.push({weight, size:ticks, count});
  }
  if (!stock.length || stock.length > MAX_PLATE_SIZES) return;
  // Only multiples of the common divisor can be reached. For a typical
  // 1.25 kg gym this reduces 100,000 search positions to just 800.
  const scale = stock.map(item => item.size).reduce(gcd);
  for (const item of stock) item.size /= scale;
  const capacity = stock.reduce((sum, item) => sum + item.size * item.count, 0);
  const limit = Math.min(Math.floor(perSide / scale), capacity);
  const best = combinations(stock, limit);
  const suffix = (sides === 2 ? '/side' : '') + (hasBar ? ' + bar' : '');

  function recipe(sum) {
    // Break minimum-plate ties with a single size when possible. For
    // example, three 20s are simpler than two 25s and a 10.
    const n = best[sum];
    const uniform = stock.find(item => item.size * n === sum && item.count >= n);
    if (uniform) return [{weight:uniform.weight, size:uniform.size, count:n}];
    let remaining = sum;
    const parts = [];
    for (let i = stock.length - 1; i >= 0 && remaining; i--) {
      const {weight, size, take} = stock[i];
      const count = take[remaining];
      if (!count) continue;
      parts.push({weight, size, count});
      remaining -= count * size;
    }
    return parts;
  }

  // Walk the actual working load from the inside out. Keep the matching
  // plate detail even if the same warm-up weight has other decompositions.
  const steps = new Map();
  const work = (workTicks - base) / (scale * sides);
  const knownWork = work > 0 && Number.isInteger(work) && best[work] <= limit;
  if (knownWork) {
    let loaded = 0;
    const parts = [];
    for (const {weight,size,count} of recipe(work)) {
      for (let i = 1; i <= count; i++) {
        loaded += size;
        if (loaded < work) steps.set(loaded, [...parts,plateLabel(weight,i)].join('+'));
      }
      parts.push(plateLabel(weight,count));
    }
  }
  for (let sum = 1; sum <= limit; sum++) {
    if (best[sum] > limit) continue;
    const step = steps.get(sum);
    const detail = step ?? recipe(sum).map(({weight,count})=>plateLabel(weight,count)).join('+');
    // A single working plate per side cannot be built in stages. Prefer
    // swapping one smaller plate to stacking several temporary ones.
    const single = knownWork && best[work] === 1 && sum < work && best[sum] === 1;
    add(base + sum * scale * sides, detail + suffix, !!step || single);
  }
}

function stackLoads(spec, top, add) {
  const pins = weights(spec.stack,top);
  if (spec.stack === undefined) {
    const start = hundredths(spec.start), step = hundredths(spec.increment);
    if (!(start > 0 && step > 0)) return;
    for (let i = 0; i < MAX_STACK_VALUES && start + i * step <= top; i++) pins.push(start + i * step);
  }
  const addons = weights(spec.addons,top).slice(0,32);
  if (!addons.length) {
    for (const pin of pins) add(pin);
    return;
  }
  // Only extend original pins. A bare pin wins ties, followed by the
  // smallest single add-on. All arithmetic uses native hundredths.
  const totals = new Map();
  for (const extra of [0,...addons]) {
    for (const pin of pins) {
      const total = pin + extra;
      if (total > top || totals.size >= MAX_STACK_VALUES) break;
      if (!totals.has(total)) totals.set(total,extra);
    }
  }
  for (const total of [...totals.keys()].sort((a,b)=>a-b)) {
    const extra = totals.get(total);
    add(total,extra ? (total-extra)/100 + ' + ' + extra/100 : '');
  }
}

/**
 * Ascending distinct positive values available at or below ceilingKg.
 * All other inputs, including max and plate sizes in the loading detail,
 * use spec.unit (kg by default). Stacks can list exact pins or start/increment.
 * A missing inventory offers no choices except a known empty bar.
 */
export function loadValues(spec, ceilingKg, workingKg) {
  if (!spec || !Number.isFinite(ceilingKg) || ceilingKg <= 0) return [];
  const {type, unit = 'kg', max} = spec;
  if (max !== undefined && (!Number.isFinite(max) || max <= 0)) return [];
  const ceiling = Math.min(fromKg(ceilingKg, unit), max ?? Infinity);
  const top = Math.floor(ceiling * 100 + 1e-8);
  if (!(top > 0)) return [];
  const result = [];
  function add(ticks, detail = '', warmupStep = false) {
    const kg = toKg(ticks / 100, unit);
    if (kg <= ceilingKg && (max === undefined || ticks / 100 <= max))
      result.push(warmupStep ? {kg,detail,warmupStep} : {kg,detail});
  }
  if (type === 'bar' || type === 'plates') {
    // Stored lb entries are rounded to six decimal places in kg. Do not
    // infer a plate layout for an exact entry outside the saved inventory.
    const ticks = Math.round(fromKg(workingKg,unit)*100);
    const exact = ticks <= top && Math.abs(toKg(ticks/100,unit)-workingKg) <= 0.00000051;
    plateLoads(spec, top, add, exact ? ticks : 0);
  } else if (type === 'rack') {
    for (const ticks of weights(spec.rack, top)) add(ticks);
  } else if (type === 'stack') {
    stackLoads(spec,top,add);
  }
  return result;
}

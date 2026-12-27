import {exerciseLoad} from './exercise-loads.js';
import {warmupChoices, warmupFraction, weightPickerOptions} from './weight-picker.js';
import {equipmentValues} from './load-equipment.js';

export {COMMON_PLATES, cleanMachineLoads, cleanPlates} from './load-equipment.js';

const empty = () => ({w:'',detail:''});

export function warmupProfile(exercise) {
  const rule = exerciseLoad(exercise);
  if (!rule.canWarmup) return null;
  return {equipment:rule.equipment,compound:rule.compound,fraction:warmupFraction(rule),
    reps:rule.compound ? 3 : 5,name:exercise.name,unilateral:rule.unilateral,
    attachment:rule.attachment,grip:rule.grip,target:exercise.target};
}

// Compatibility for callers that supply a plain profile instead of a named
// catalogue entry. Only explicit equipment is eligible. A keyboard rounding
// step cannot tell us a Smith bar's mass or a machine's pin spacing.
function unnamedValues(profile,setup,working) {
  const type = {'cable':'stack','machine':'stack','smith machine':'bar','barbell':'bar',
    'e-z curl bar':'bar','plate-loaded machine':'plates','kettlebells':'rack','dumbbell':'rack'}[profile.equipment];
  const sides = type === 'plates' && profile.unilateral ? 1 : setup.sides;
  if (!type || type === 'plates' && !sides) return [];
  return equipmentValues({...setup,type,sides},working+0.00000051,working);
}

export function preferredWarmup(load, profile, _step, preference = {}, setup = {}) {
  const working = Number(load);
  if (!profile || !Number.isFinite(working) || working <= 0) return empty();
  const fraction = profile.fraction ?? (profile.compound ? 0.7 : 0.6);
  let choice;
  if (profile.name) {
    const rule = exerciseLoad(profile);
    const settings = setup.settings ?? {loadEquipment:{other:{unit:setup.unit || 'kg',
      overrides:{[rule.id]:setup}}}};
    const plan = weightPickerOptions(profile,settings,{workingKg:working,ceilingKg:working,
      fractions:[fraction],preference,excludeKg:setup.excludeKg});
    choice = plan.warmups[0];
  } else {
    const values = unnamedValues(profile,setup,working);
    choice = warmupChoices(values,working,[fraction],preference,setup.excludeKg)[0];
  }
  return choice ? {w:choice.kg,detail:choice.detail} : empty();
}

export function warmupPlan(load,profile,step,setup = {}) {
  return preferredWarmup(load,profile,step,{},setup);
}

export function setupWarmupWeight(load,profile,step,setup) {
  return warmupPlan(load,profile,step,setup).w;
}

// A standalone, explicitly supplied uniform progression, not a gym default.
export function warmupWeight(load,fraction,step) {
  return warmupPlan(load,{equipment:'machine',fraction},step,{start:step,increment:step}).w;
}

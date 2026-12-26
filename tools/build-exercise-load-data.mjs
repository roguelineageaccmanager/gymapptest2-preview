// Run node tools/build-exercise-load-data.mjs [--check] after catalogue edits.
// Ship the explicit, reviewed IDs only. Runtime never guesses based on words
// in a new name. Reconcile aliases against their canonical exercise first.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { CATALOG, usesWeightStack } from '../js/domain/catalog.js';
import { exerciseId, exerciseName } from '../js/domain/exercises.js';
import { bodyLoadMode } from '../js/domain/exercise-logging.js';
import { isTimedCardioExercise } from '../js/domain/measurement.js';

const overrides = new Map();
function assign(kind, text, extra = {}) {
  for (const id of text.trim().split(/\s*\|\s*|\n\s*/)) {
    assert(!overrides.has(id), 'Duplicate override ' + id);
    overrides.set(id, {kind, ...extra});
  }
}

// A fixed end, a safety bar and a Smith carriage do not imply a known mass.
// For a fixed end the saved bar value defines what the lifter includes.
assign('barbell', 'trap bar deadlift|axle deadlift|safety bar squat|lying cambered barbell row',
  {specialBar:true});
assign('barbell','preacher curl',
  {specialBar:true, issue:'The guide uses an EZ bar but the catalogue lists a barbell. Confirm the bar.'});
assign('barbell', `
  t bar row|meadows row|landmine squat|single arm landmine row|landmine press
  landmine rotation|landmine linear jammer|single arm linear jammer
`, {horns:1, specialBar:true, issue:'One loaded end. Confirm whether the logged total includes the bar.'});
assign('smith','jm press', {issue:'Reviewed Smith variant. The imported description also mentions a free bar.'});
assign('manual','kettlebell thruster', {issue:'Two bells in guide. Existing logging has no paired-bell flag. Confirm one bell or total.'});
assign('plates','weighted sissy squat', {horns:1,singlePlate:true,issue:'Guide holds one plate at the chest. The catalogue equipment is barbell.'});
assign('plates','svend press|lu raise|plate pinch|standing olympic plate hand squeeze', {horns:2,singlePlate:true});
assign('plates',`
  plate front raise|car drivers|lying face down plate neck resistance
  lying face up plate neck resistance|plate twist|reverse plate curls
`, {horns:1,singlePlate:true});

// Single pegs from the in-app guides and the original plate policy.
// Paired levers are logged together. Working-side variants are separate IDs.
assign('plate-machine',`
  lying t bar row|t bar row kelso shrug|plate loaded belt squat|plate loaded leg extension
  plate loaded seated leg curl|plate loaded lying leg curl|plate loaded seated calf raise
  plate loaded preacher curl|plate loaded pullover|plate loaded abdominal crunch
`, {horns:1});
assign('plate-machine',`
  v squat machine|narrow stance leg press|wide stance leg press|machine high row
  plate loaded row|iso lateral row machine|leg press calf raise|plate loaded chest press
  leverage deadlift|plate loaded decline chest press|plate loaded incline chest press
  plate loaded shoulder press|leverage shrug|narrow stance hack squats|plate loaded low row
  plate loaded wide row|wide row machine kelso shrug|linear leg press|plate loaded pulldown
  plate loaded leg press|plate loaded hack squat|plate loaded pendulum squat|plate loaded hip thrust
  plate loaded standing calf raise|plate loaded triceps dip|plate loaded lateral raise|plate loaded rear delt fly
`, {horns:2});
assign('manual','single leg plate loaded leg press|single leg leg press calf raise|single leg plate loaded standing calf raise',
  {issue:'Confirm whether the working leg drives an independent arm or a sled with paired pegs.'});
assign('manual','plate loaded standing abductor|viking press',
  {issue:'Added plates are logged as a total. Confirm the number of loaded pegs.'});

// Only promote a generic machine outside usesWeightStack when a guide or
// alias identifies weight selection or the specific selectorized station.
assign('stack',`
  machine biceps curl|machine triceps extension|seated triceps dip machine
  lying machine squat|chest press jm press|single arm machine chest press
`);
assign('manual',`
  hack squat|leg curl|standing leg curl|reverse hyperextension|single arm machine row
  standing calf raise|seated calf raise|machine decline chest press|machine crunch
  kneeling machine leg curl|four way neck machine|calf machine shoulder shrug
  calf press machine|single leg calf press machine|single leg standing calf raise
  single leg seated calf raise|donkey calf raise|pendulum squat|belt squat
`, {issue:'Confirm stack or plate loading on the actual station.'});
assign('manual',`
  heels elevated goblet squat|single leg romanian deadlift|seated tibialis raise
  y raise|overhead triceps extension|wood chop|turkish get up
`, {issue:'No unique implement in this record. Confirm the equipment and load basis.'});
assign('manual','farmer carry|suitcase carry|single arm farmer carry|crucifix',
  {issue:'Implements vary. Confirm whether the logged load is per hand or combined.'});

// A known implement mass without a known rack or increment uses exact entry.
assign('manual',`
  sandbag walking lunge|atlas stone trainer|atlas stones|car deadlift|chain handle extension
  chain press|circus bell|conan's wheel|keg load|log lift|otis up|power stairs|frame carry
  frame deadlift|sandbag load|sledgehammer swings|tire flip|yoke walk|wrist roller
`);
assign('plates',`
  sled push|sled drag|sled sprint|backward drag|bear crawl sled drags|forward drag with press
  sled drag harness|sled overhead backward walk|sled overhead triceps extension
  sled reverse flye|sled row|seated head harness neck resistance|weighted squat
`, {horns:1});
assign('bodyweight',`
  bulgarian split squat|walking lunge|reverse lunge|step up|sissy squat|front foot elevated split squat
  rear foot elevated split squat|single leg box step up|lateral lunge|curtsy lunge|cossack squat
  reverse nordic curl|back extension|inverted row|trx row|single leg hip thrust|frog pump
  clamshell|single leg calf raise|tibialis raise|ab wheel rollout|decline sit up|v up|bird dog
  bicycle crunch|hanging knee raise|captain’s chair knee raise|dragon flag|45 degree back extension
  floor glute ham raise|gironda sternum chins|hyperextensions (back extensions)|suspension inverted row
  kipping muscle up|london bridges|mixed grip chin|muscle up|platform hamstring slides
  rocky pull ups/pulldowns|rope climb|side to side chins|single leg high box squat
  suspended fallout|suspended reverse crunch|suspension row|suspended split squat
  glute ham raise|ghd sit up|barbell rollout|barbell ab rollout on knees|barbell rollout from bench
  single arm dead hang
`);
assign('none',`
  jump rope|burpee|battle ropes|box jump|jumping jack|high knees|burpee broad jump|bear crawl
  burpee box jump over|balance board|prone manual hamstring
`);
// Distance can go in the set note, never in the weight column. "Wind
// Sprints" in this library is a hanging knee drill, not a running event.
assign('distance','standing long jump|side standing long jump|side hop sprint|alternate leg diagonal bound');

function base(entry, id) {
  if (overrides.has(id)) return overrides.get(id);
  if (isTimedCardioExercise(entry.name)) return {kind:'timed'};
  if (entry.kind === 'stretching') return {kind:'none'};
  const body = bodyLoadMode(entry.name);
  if (body === 'full') return {kind:'added'};
  if (body === 'assisted') return {kind:'assistance'};
  if (entry.equipment === 'bands' || body === 'band') return {kind:'band'};
  if (body === 'context' || entry.equipment === 'exercise ball') return {kind:'bodyweight'};
  if (usesWeightStack(entry)) return {kind:'stack'};
  if (entry.equipment === 'plate-loaded machine' && entry.unilateral) return {kind:'plate-machine', horns:1};
  if (entry.equipment === 'other' && entry.kind === 'plyometrics') return {kind:'none'};
  const kind = new Map([
    ['barbell','barbell'], ['smith machine','smith'], ['e-z curl bar','ez-bar'],
    ['dumbbell','dumbbell'], ['kettlebells','kettlebell'], ['cable','cable'], ['medicine ball','manual'],
  ]).get(entry.equipment);
  assert(kind, 'Review load before publishing ' + id);
  return {kind};
}

const compoundEligible = new Set(['barbell','smith','ez-bar','dumbbell','kettlebell','stack','cable','plate-machine']);
const data = new Map();
for (const entry of CATALOG) {
  if (exerciseName(entry.name) !== entry.name) continue;
  const id = exerciseId(entry.name);
  assert(!data.has(id), 'Duplicate exercise ' + id);
  const rule = {...base(entry,id)};
  if (compoundEligible.has(rule.kind)) {
    // Preserve the existing warm-up split. No target load is stored here.
    rule.compound = /press|squat|deadlift|pulldown|bench|row|lunge/i.test(entry.name) &&
      !/pressdown|pushdown|curl|fly|raise|extension|kickback/i.test(entry.name);
  }
  data.set(id,rule);
}
assert.deepEqual(new Set(data.keys()), new Set(CATALOG.map(entry => exerciseId(entry.name))));
for (const id of overrides.keys()) assert(data.has(id), 'Stale ID ' + id);

const file = new URL('../js/domain/exercise-load-data.js', import.meta.url);
const output = [
  '// Generated by tools/build-exercise-load-data.mjs. Edit its reviewed assignments and regenerate.',
  '// IDs are canonical. Manual means exact entry until equipment details are supplied.',
  'export const EXERCISE_LOAD_DATA = new Map([',
  ...[...data.keys()].sort().map(id => '  [' + JSON.stringify(id) + ',' + JSON.stringify(data.get(id)) + '],'),
  ']);', '',
].join('\n');
if (process.argv.includes('--check')) assert(readFileSync(file, 'utf8').replaceAll('\r\n','\n') === output, 'Regenerate exercise-load-data.js');
else writeFileSync(file,output);
console.log(data.size + ' canonical load rules, ' + [...data.values()].filter(r=>r.issue).length + ' with review notes.');

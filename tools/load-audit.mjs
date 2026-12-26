// Regenerate from the same resolver used for live entries. Run with --check in CI.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {CATALOG} from '../js/domain/catalog.js';
import {exerciseId, exerciseName} from '../js/domain/exercises.js';
import {isSelectableGuideExercise} from '../js/domain/exercise-guide-data.js';
import {exerciseLoad} from '../js/domain/exercise-loads.js';
import {EXERCISE_LOAD_DATA} from '../js/domain/exercise-load-data.js';
import {dumbbellLoad, withLoggingSides} from '../js/domain/exercise-logging.js';
import {defaultTarget, measurement} from '../js/domain/measurement.js';
import {SIDE_VARIANTS} from '../js/domain/side-variants.js';
import {
  attachmentArms, attachmentFor, attachmentLabel, attachmentOptions, GRIPS, gripFor, gripLabel,
  setupAttachments, loggingPositions, setupShortcut,
} from '../js/domain/attachments.js';

const entries = CATALOG.filter(e => exerciseName(e.name) === e.name);
const ids = new Set(entries.map(e => exerciseId(e.name)));
assert.equal(ids.size,entries.length,'Duplicate canonical ID');
assert.deepEqual(ids,new Set(CATALOG.map(e => exerciseId(e.name))),'Unresolved catalogue alias');
assert.deepEqual(new Set(EXERCISE_LOAD_DATA.keys()),ids,'Exercise load data must cover the catalogue exactly');
const sideNames = new Map(SIDE_VARIANTS.map(([base,side]) => [exerciseId(base),side]));
const hardware = (name,side) => setupAttachments(name,side).filter(a => a !== 'none' && a !== 'liftingstraps');
const applicable = list => list.length ? list : [''];

// A free grip is meaningful only on a station or a bar that offers it.
// Do not combine positions from one handle with another, or emit a blank
// choice before a required attachment, grip, or foot placement.
function* menu(name,side) {
  for (const attachment of applicable(hardware(name,side))) {
    for (const grip of applicable(loggingPositions(name,attachment,side))) {
      yield {attachment,grip};
    }
  }
}

const rows = [];
const seen = new Set(), reported = new Set(), current = new Set(), issues = new Map();
const counts = {};
function add(entry, input, scope, reason) {
  const historical = scope === 'history';
  const rule = exerciseLoad({name:entry.name, ...input}, {historical});
  const {name,id,key,attachment,grip,unilateral} = rule;
  assert.equal(id,exerciseId(entry.name));
  assert.equal(rule.equipment,entry.equipment,id);
  assert.equal(unilateral,input.unilateral,id);
  if (input.attachment) assert.equal(attachment,input.attachment,id);
  if (input.grip) assert.equal(grip,input.grip,id);
  const identity = JSON.stringify([key,rule.measurement]);
  assert.deepEqual(JSON.parse(key),[id,unilateral,attachment,grip]);
  assert(!seen.has(identity),'Duplicate setup '+identity);
  seen.add(identity);
  reported.add(id);
  if (!historical) {
    assert(rule.complete,'Incomplete setup '+identity);
    assert(!rule.legacyTotalLoad,identity);
    if (hardware(name,unilateral).length) assert(attachment,identity);
    if (loggingPositions(name,attachment,unilateral).length) assert(grip,identity);
    const arms = attachmentArms(name,attachment);
    if (arms) assert.equal(arms === 'one',unilateral,identity);
    current.add(id);
  } else assert(!rule.canWarmup,identity);
  assert(rule.kind && rule.convention && (!rule.canEnterWeight || rule.label), identity);
  if (rule.issue) {
    if (!issues.has(rule.issue)) issues.set(rule.issue,new Set());
    issues.get(rule.issue).add(id);
  }
  const shortcut = setupShortcut(name);
  const position = grip && (gripLabel(rule) || GRIPS[grip]);
  const kit = attachment && attachmentLabel(rule);
  assert(!attachment || kit, identity);
  assert(!grip || position, identity);
  counts[reason] = (counts[reason] || 0) + 1;
  const dumbbell = rule.kind === 'dumbbell' && !rule.legacyTotalLoad ? dumbbellLoad(name) : '';
  rows.push([id,name,scope,reason,shortcut ? exerciseId(shortcut.name) : '',rule.equipment,
    attachment,kit,grip,position,unilateral,rule.measurement,rule.kind,rule.convention,rule.label,
    dumbbell,rule.horns || '',rule.singlePlate,rule.specialBar,rule.legacyTotalLoad,
    rule.canEnterWeight,rule.canWarmup,rule.issue]);
}

for (const entry of entries) {
  const {name} = entry;
  const selectable = isSelectableGuideExercise(entry);
  const unilateral = !!withLoggingSides({...entry,sets:1}).unilateral;
  const target = entry.defaultTarget || defaultTarget(name);
  const base = {unilateral,target};
  const choices = [...menu(name,unilateral)];
  const shortcut = setupShortcut(name);
  for (const setup of choices) {
    const input = {...base,...setup};
    add(entry,input,selectable ? 'current' : 'history',
      !selectable ? 'retired ID' : shortcut ? 'named preset' : 'catalogue');
    if (measurement({name,target}) === 'seconds') {
      add(entry,{...input,target:'8 reps'},'history','recorded reps');
    }
    // Existing rows retain their recorded layout even if new sessions now
    // pair sides. Some unpaired dumbbell rows represent the combined kg.
    if (unilateral && (!entry.unilateral || entry.legacyUnpaired || entry.legacyTotalLoad)) {
      add(entry,{...input,unilateral:false},'history',entry.legacyTotalLoad ? 'old combined weight' : 'old unpaired rows');
    }
  }

  // Older plans can keep the base ID and record the single-side flag. Use
  // only the reviewed partner's compatible hardware, never infer by name.
  const partner = sideNames.get(exerciseId(name));
  const sideHardware = new Set();
  if (partner && !unilateral) {
    // The routine editor still saves one-arm Cable Curl under its base ID.
    const curl = exerciseId(name) === 'cable curl';
    for (const setup of menu(partner,true)) {
      if (setup.attachment && !attachmentFor(name,setup.attachment)) continue;
      sideHardware.add(setup.attachment);
      add(entry,{...base,...setup,unilateral:true},curl ? 'current' : 'history','side flag on base ID');
    }
  }

  // Older stations accepted positions that are no longer in the menu.
  // Limit a cable position to the same hardware that offers positions now.
  const supports = hardware(name,unilateral);
  const anchors = applicable(supports).filter(a => !a || loggingPositions(name,a,unilateral).length);
  for (const attachment of anchors) {
    const positions = loggingPositions(name,attachment,unilateral);
    for (const grip of Object.keys(GRIPS)) {
      if (grip === 'default' || !gripFor(name,grip) || positions.includes(grip)) continue;
      add(entry,{...base,attachment,grip},'history','retired position');
    }
  }

  // Saved cable hardware comes from the earlier compatibility vocabulary.
  // Record older one-arm versions only where the reviewed partner accepts
  // the same attachment. Do not mix retired handles with unrelated grips.
  if (entry.equipment === 'cable') {
    for (const attachment of attachmentOptions(name)) {
      if (attachment === 'none' || attachment === 'liftingstraps' || supports.includes(attachment)) continue;
      const arms = attachmentArms(name,attachment);
      if (!unilateral && partner && !sideHardware.has(attachment) && arms === 'one' &&
          attachmentOptions(partner).includes(attachment)) {
        add(entry,{...base,attachment,unilateral:true},'history','earlier one-arm hardware');
      }
      if (arms && (arms === 'one') !== unilateral) continue;
      add(entry,{...base,attachment},'history','earlier cable hardware');
    }
  }
}

assert.deepEqual(reported,ids);
assert.deepEqual(current,new Set(entries.filter(isSelectableGuideExercise).map(e => exerciseId(e.name))));
const currentRows = rows.filter(r => r[2] === 'current').length;
const flagged = new Set([...issues.values()].flatMap(group => [...group]));
const quote = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
const headings = ['exercise id','exercise','scope','source','preset base id','equipment','attachment id',
  'attachment','position id','position','per-side rows','measurement','load kind','logging convention',
  'input label','dumbbell handling','loading points','one plate per point','special bar',
  'legacy combined weight','weight field','warm-up eligible','review'];
const csv = [headings,...rows].map(row => row.map(quote).join(',')).join('\n') + '\n';
const list = set => [...set].sort().map(id => '\x60'+id+'\x60').join(', ');
const notes = [
  '# Exercise load coverage and exceptions',
  '',
  'Run `node tools/load-audit.mjs` to rebuild [the coverage table](EXERCISE_LOADS.csv) and this report. Use `--check` to verify both without writing.',
  '',
  '| Coverage | Count |',
  '|---|---:|',
  ...Object.entries({'Catalogue rows':CATALOG.length,'Canonical exercise IDs':ids.size,'Selectable IDs':current.size,'Retired IDs':ids.size-current.size,
    'Current setups':currentRows,'Historical variants':rows.length-currentRows,'IDs requiring review':flagged.size})
    .map(([label,n]) => '| '+label+' | '+n+' |'),
  '',
  '## Reading the table',
  '',
  '- Current rows include every compatible menu combination. A blank attachment or position means no separate selection applies. Named presets keep the original ID and identify their base movement. One-arm Cable Curl can still save the base ID and a side flag.',
  '- Historical rows document compatible earlier input formats, hardware and positions. They cover supported data formats only. Their presence does not imply a logged session or a recommended setup. Grip aids do not change the recorded load.',
  '- Per-side rows describe the set layout. The logging convention tells you whether a number means the combined bar load, one dumbbell, one side of a machine, assistance or another quantity.',
  '- For example, enter 12 kg for each side of a press with two 12 kg dumbbells. Record one shared 12 kg dumbbell once for a goblet squat. Old combined-weight records stay in their original units.',
  '- Weight labels use the stored kg convention. Changing display units must preserve that value. A bodyweight pull-up records only added load. An assisted pull-up records assistance. Neither needs a guessed weigh-in.',
  '- Record distance in the set note. For drills, count completed reps or trips. For timed cardio, log seconds and add distance to the note.',
  '- Warm-up eligibility still requires a usable working load and a lighter achievable option. A blank loading-point count gives no instruction to divide plates between sides.',
  '',
  '## IDs requiring review',
  '',
  ...[...issues].sort((a,b) => b[1].size-a[1].size).map(([issue,group]) => '- '+issue+' ('+group.size+') — '+list(group)),
  ...(!issues.size ? ['No unresolved catalogue entries.'] : []),
  '',
].join('\n');
for (const [file, value] of [['docs/EXERCISE_LOADS.csv',csv],['docs/LOAD_EXCEPTIONS.md',notes]]) {
  if (process.argv.includes('--check')) {
    if (readFileSync(file,'utf8').replaceAll('\r\n','\n') !== value) throw new Error('Outdated report '+file);
  } else writeFileSync(file,value);
}
console.log(JSON.stringify({ids:ids.size,selectable:current.size,currentRows,historicalRows:rows.length-currentRows,
  rows:rows.length,flagged:flagged.size,counts},null,2));

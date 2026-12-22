// Run from the repository root with node tools/rank-audit.mjs.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { CATALOG } from '../js/domain/catalog.js';
import { rankModel } from '../js/domain/rank-models.js';
import { exerciseId, exerciseName } from '../js/domain/exercises.js';
import { attachmentLabel, gripLabel, rankPositions, setupAttachments, setupPositions, setupShortcut } from '../js/domain/attachments.js';
import { isSelectableGuideExercise } from '../js/domain/exercise-guide-data.js';
import { rankSetup } from '../js/domain/rank-setups.js';
import { rankSetupKey, movement } from '../js/domain/ranks.js';

function writeCsv(file, data) {
  const quote = value => '"' + String(value).replaceAll('"','""') + '"';
  writeFileSync(file, data.map(row => row.map(quote).join(',')).join('\n') + '\n');
}

// Keep the original raw movement audit, before any setup or per-side conversion.
const rows = new Map(CATALOG.map(entry => [exerciseId(entry.name), {entry,model:rankModel(entry.name)}]));
const counts = {};
const csv = [['exercise','muscle','mode','reference','load multiplier','input unit','paired sides','rule or reason','calibration','source']];
for (const {entry,model:m} of rows.values()) {
  const reason=m.reason || m.rule;counts[reason]=(counts[reason]||0)+1;
  csv.push([entry.name,m.muscle,m.mode,m.reference ?? '',m.multiplier,m.unit,m.unilateral,reason,m.calibration||'unrated',m.source||'']);
}

// Audit current catalogue side flags rather than the unpaired fallback for old logs.
// Preserve unspecified choices. Named presets may resolve them to the same setup as
// an explicit choice, e.g. Rope Triceps Pushdown and its only rope option.
function* choices({name, unilateral}) {
  const hardware = setupAttachments(name, unilateral).filter(a => a !== 'none' && a !== 'liftingstraps');
  const preset = setupShortcut(name);
  if (!hardware.includes(preset?.attachment)) hardware.unshift('');
  for (const attachment of hardware) {
    const positions = rankPositions(name, attachment, unilateral);
    const logged = setupPositions(name, attachment, unilateral);
    for (const grip of ['', ...positions]) {
      yield {attachment, grip, optionalArm: !!grip && !logged.includes(grip)};
    }
  }
}

const setups = [['exercise id','exercise','selectable exercise','optional one-arm grip','attachment','attachment label',
  'grip','grip label','unilateral','benchmark kg','input unit','load multiplier','mode','rule or reason',
  'calibration','movement source','setup source','adjustment','benchmark factor','status']];
const identities = new Set(), keys = new Set(), statuses = {}, explicit = {}, availableStatuses = {};
let selectable = 0, optionalArmGrips = 0;
for (const entry of CATALOG) {
  const {name} = entry;
  if (exerciseName(name) !== name) continue;
  const id = exerciseId(name), unilateral = !!entry.unilateral;
  const available = isSelectableGuideExercise(entry);
  if (available) selectable++;
  identities.add(id);
  for (const {attachment, grip, optionalArm} of choices({name, unilateral})) {
    const input = {name, unilateral, attachment, grip};
    const setup = rankSetup(input);
    const key = rankSetupKey(input);
    assert(!keys.has(key), 'Repeated rank setup ' + key);
    keys.add(key);
    if (attachment) assert.equal(setup.attachment, attachment, key);
    if (grip) assert.equal(setup.grip, grip, key);
    const m = movement(name, {}, unilateral, {attachment, grip});
    const adjustment = m.setupAdjustment;
    const status = !m.reference ? 'unrated' : adjustment ? (adjustment.proxy ? 'estimated proxy' : 'direct comparison')
      : setup.grip || setup.attachment ? 'neutral fallback' : 'base movement';
    const resolved = {name, unilateral, ...setup};
    const hardware = setup.attachment ? attachmentLabel(resolved) : '';
    const position = gripLabel(resolved) || gripLabel({...resolved, name:setupShortcut(name)?.name || name});
    assert(!setup.attachment || hardware, key);
    assert(!setup.grip || position, key);
    assert(!m.reference || Number.isFinite(m.fixedReferenceKg) && m.fixedReferenceKg > 0, key);
    assert(!adjustment || adjustment.source && Number.isFinite(adjustment.factor) && adjustment.factor > 0, key);
    statuses[status] = (statuses[status] || 0) + 1;
    if (available) availableStatuses[status] = (availableStatuses[status] || 0) + 1;
    if (available && (setup.grip || setup.attachment)) explicit[status] = (explicit[status] || 0) + 1;
    if (optionalArm) optionalArmGrips++;
    setups.push([id, name, available, optionalArm, setup.attachment, hardware, setup.grip, position,
      unilateral, m.fixedReferenceKg ?? '', m.unit, m.multiplier, m.mode, m.reason || m.rule,
      m.calibration || 'unrated', m.source || '', adjustment?.source || '', adjustment?.label || '',
      m.reference ? +(adjustment?.factor ?? 1).toFixed(8) : '', status]);
  }
}
assert.deepEqual(identities, new Set(rows.keys()));
writeCsv('docs/RANK_MODELS.csv', csv);
writeCsv('docs/RANK_SETUPS.csv', setups);
console.log(JSON.stringify({identities:rows.size,ranked:[...rows.values()].filter(x=>x.model.reference).length,
  policies:counts, selectable, setups:keys.size, statuses, onSelectableExercises:availableStatuses,
  explicitOnSelectableExercises:explicit, optionalArmGrips}, null, 2));

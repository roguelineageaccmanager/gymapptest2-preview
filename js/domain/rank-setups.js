// Setup affects the benchmark only. Never change logged kg, volume or e1RM.
// See docs/RANK_CALIBRATION.md for samples, ratios and transfer limitations.
import { attachmentFor, gripFor, setupShortcut } from './attachments.js';
import { exerciseId } from './exercises.js';
import { RANK_BENCHMARKS, REVERSE_PULLDOWN, ROPE_PUSHDOWN } from './rank-benchmarks.js';

// Use only an actual recorded value or a fact encoded in a named preset.
// An older width-only grip stays distinct from a width + orientation.
export function rankSetup({name, attachment, grip}) {
  const preset = setupShortcut(name);
  if (!attachment || attachment === 'none') attachment = preset?.attachment ?? attachment;
  // An absent choice is not evidence that the suggested attachment was used.
  const hardware = attachmentFor(name, attachment || '');
  // Named variants can have fewer valid positions than the base exercise.
  // A stale cable-bar grip cannot override a fixed attachment.
  const station = exerciseId(preset?.name ?? name);
  const incompatible = hardware && hardware !== 'none' && hardware !== 'liftingstraps' &&
    ((station === 'lat pulldown' && hardware !== 'latbar') ||
     (station === 'seated cable row' && hardware !== 'bar'));
  let position = gripFor(name, grip);
  if ((!position || position === 'default') && (!preset?.attachment || preset.attachment === hardware || hardware === 'liftingstraps')) {
    position = preset?.grip;
  }
  return {
    attachment: hardware && hardware !== 'none' ? hardware : '',
    grip: !incompatible && position && position !== 'default' ? position : '',
  };
}

const rowStudy = 'https://jhk.termedia.pl/pdf-209550-132332?filename=High-Density-Surface-Elec.pdf#page=6';
const pullStudy = 'https://pubmed.ncbi.nlm.nih.gov/24662157/';
const benchStudy = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7862765/';
const rows = new Set(['plate loaded row','plate loaded wide row','iso lateral row machine',
  'machine low row','plate loaded low row','lying t bar row','t bar row']);
const pullDowns = new Set(['lat pulldown','wide grip lat pulldown','underhand lat pulldown',
  'close grip lat pulldown','close grip front lat pulldown','neutral grip lat pulldown','v bar pulldown']);
const pushDowns = new Set(['triceps pushdown','single arm tricep pushdowns','rope triceps pushdown',
  'straight bar triceps pushdown','v bar triceps pushdown']);
const widths = new Map([
  ['neutralhandle','close'], ['vbar','close'], ['ergocloseneutral','close'], ['ergocloseunder','close'],
  ['mediumhandle','medium'], ['ergomediumneutral','medium'], ['ergomediumover','medium'], ['ergomediumunder','medium'],
  ['widehandle','wide'], ['ergowideover','wide'], ['ergowideneutral','wide'],
]);
const gripWidths = new Map([
  ['wide','wide'], ['wideNeutral','wide'], ['wideOverhand','wide'],
  ['close','close'], ['closeNeutral','close'], ['closeOverhand','close'],
]);

function adjustment(id, {grip, attachment}) {
  const station = id.replace(/^single arm /, '');
  // A fixed handle determines width. Don't count width again from a stale
  // grip field. Straight bars and ropes do not prescribe a spacing.
  if (rows.has(station) || id === 'seated cable row') {
    const cable = id === 'seated cable row';
    const width = cable ? widths.get(attachment) : station === 'plate loaded wide row' ? 'wide' : gripWidths.get(grip);
    if (width === 'close' || width === 'wide') {
      // Center the two 8RM loads around the existing unspecified benchmark.
      const factor = (width === 'close' ? 50.2 : 41.4) / ((50.2 + 41.4) / 2);
      return {factor, label:width === 'close' ? 'Close row' : 'Wide row', source:rowStudy,
        proxy: !cable || !['neutralhandle','vbar'].includes(attachment)};
    }
  }
  if (pullDowns.has(id)) {
    // Some old logs put an aid in the attachment field. A recorded hand
    // position still applies. Never score the straps themselves.
    const bar = attachment === 'latbar' || attachment === 'liftingstraps' || !attachment;
    if (bar && grip === 'underhand') {
      return {factor:REVERSE_PULLDOWN.reference / RANK_BENCHMARKS.get('lat pulldown').reference,
        label:'Underhand pulldown', source:REVERSE_PULLDOWN.source, proxy:true};
    }
    const width = widths.get(attachment) || (bar ? gripWidths.get(grip) : null)
      || (bar && id.startsWith('close grip') ? 'close' : null);
    if (width === 'wide' || width === 'close') {
      return {factor:(width === 'wide' ? 77.3 : 80.3) / 80,
        label:width === 'wide' ? 'Wide pulldown' : 'Close pulldown', source:pullStudy,
        proxy: !(grip === 'wide' && attachment === 'latbar') && attachment !== 'ergowideover'};
    }
  }
  if (pushDowns.has(id) && ['rope','shortrope','longrope','singlerope'].includes(attachment)) {
    return {factor:ROPE_PUSHDOWN.reference / RANK_BENCHMARKS.get('triceps pushdown').reference,
      label:'Rope pushdown', source:ROPE_PUSHDOWN.source, proxy:true};
  }
  if (id === 'close grip bench press' || id === 'smith machine close grip bench press') {
    return {factor:103.7 / 108.9, label:'Close bench press', source:benchStudy, proxy:id.startsWith('smith')};
  }
  if (id === 'wide grip barbell bench press') {
    return {factor:109.8 / 108.9, label:'Wide bench press', source:benchStudy, proxy:false};
  }
}

export function setupBenchmark(model, name, setup) {
  if (!model.fixedReferenceKg) return model;
  const position = rankSetup({name, attachment:setup?.attachment, grip:setup?.grip});
  const setupAdjustment = adjustment(exerciseId(name), position);
  if (!setupAdjustment) return model;
  const {factor} = setupAdjustment;
  return {...model, setupAdjustment, calibration:'estimated',
    reference: +(model.reference * factor).toFixed(8),
    fixedReferenceKg: +(model.fixedReferenceKg * factor).toFixed(4)};
}

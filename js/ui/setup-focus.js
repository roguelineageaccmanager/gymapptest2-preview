import { html } from '../core/dom.js';
import { BODY_GEOMETRY } from './body-geometry.js';
import { bodyGroups, halfBody, musclePaths } from './body-map.js';
import { BODY_REGION_GROUPS, liftBodyRegion } from '../domain/body-regions.js';
import { attachmentLabel, gripLabel, setupAttachments, loggingPositions } from '../domain/attachments.js';
import { guideCatalogEntry, guideMuscleLabel } from '../domain/exercise-guide-data.js';

const labels = new Map([...BODY_REGION_GROUPS, ['rear','Rear delts'], ['front','Front delts'], ['other','Neck']]);
const cues = {
  handle:'A single grip lets your wrist turn freely.',
  softhandle:'The flexible loop lets your wrist turn freely.',
  handles:'Each hand can follow its own path.',
  bar:'A straight bar keeps both hands in line.',
  ezbar:'The bends give your wrists a slight angle.',
  latbar:'The long bar gives you room to vary your grip.',
  ergowideover:'Angled ends guide a wide, palms-down grip.',
  vbar:'The angled grips keep your hands close together.',
  neutralhandle:'Palms face in, with your elbows near your sides.',
  mediumhandle:'Palms face in with more space between your hands.',
  widehandle:'Palms face in with room for a wider elbow path.',
  rope:'The ends can move apart as you finish the rep.',
  longrope:'Extra length gives each hand more room to move.',
  singlerope:'One flexible end lets your hand rotate.',
  cuff:'The cuff takes the load off your grip.',
  ankle:'The cable pulls at your ankle instead of your hands.',
  hipbelt:'The belt places the load around your hips.',
  headharness:'The harness connects your head to the cable.',
  neutral:'Palms face each other throughout the rep.',
  overhand:'Take the bar or handles with palms facing away.',
  underhand:'Turn your palms toward you, elbows near your sides.',
  semiUnderhand:'Angle your palms slightly toward you.',
  angled:'Follow the slant of the handles with your wrists.',
  close:'Narrow spacing keeps your elbows closer to your sides.',
  wide:'Wider spacing gives your elbows more room to move out.',
  wideNeutral:'Palms face in with a wider elbow path.',
  closeNeutral:'Palms face in with elbows close to your sides.',
  wideOverhand:'Palms down with a wider elbow path.',
  closeOverhand:'Palms down with elbows near your sides.',
  feetStandard:'Start around shoulder width, mid-platform.',
  feetWide:'Space your feet farther apart, knees tracking over toes.',
  feetNarrow:'Bring your feet closer together, heels planted.',
  feetHigh:'Higher feet can allow more bend at the hips.',
  feetLow:'Lower feet can allow more knee bend. Keep heels down.',
};

function recommendations(name,hardware,positions) {
  const prefer = (choices, ...ids) => ids.find(id => choices.includes(id)) || choices[0];
  const startingPosition = prefer(positions, 'feetStandard', /dip/i.test(name) && guideCatalogEntry(name)?.cat === 'chest' ? 'wide' : 'closeNeutral', 'neutral', 'overhand');
  const startingKit = /seated cable row/i.test(name) ? prefer(hardware,'neutralhandle')
    : /lat pulldown/i.test(name) ? prefer(hardware,'latbar')
    : /face pull|triceps pushdown/i.test(name) ? prefer(hardware,'rope') : hardware[0];
  return {startingPosition,startingKit};
}

export function suggestedSetup({name,unilateral,attachment,grip}, available) {
  const hardware = available ?? setupAttachments(name,unilateral).filter(id => id !== 'none');
  const kit = hardware.includes(attachment) ? attachment : recommendations(name,hardware,[]).startingKit;
  const positions = loggingPositions(name,kit,unilateral);
  return {attachment:kit, grip:positions.includes(grip) ? grip : recommendations(name,hardware,positions).startingPosition};
}

// Relative emphasis only. A change of wrist orientation alone need not change the map.
export function setupFocus({name, attachment, grip, unilateral}, available, hardwareOnly = false) {
  const entry = guideCatalogEntry(name);
  if (!entry) return null;
  const hardware = available ?? setupAttachments(name,unilateral).filter(id => id !== 'none');
  const kit = hardware.includes(attachment) ? attachment : undefined;
  const positions = hardwareOnly ? [] : loggingPositions(name,kit,unilateral);
  if (!hardware.length && !positions.length) return null;
  const position = positions.includes(grip) ? grip : undefined;
  const {startingPosition,startingKit} = recommendations(name,hardware,positions);
  const pick = position || startingPosition || kit || startingKit;
  const suggested = !position && (positions.length > 0 || !kit);
  const title = positions.length ? gripLabel({name,grip:pick})
    : ['handle','softhandle'].includes(pick) && hardware.includes('softhandle') && hardware.includes('handle') ? 'D-handle / Soft handle'
    : attachmentLabel({name,unilateral},pick);
  const region = muscle => muscle === 'back' ? liftBodyRegion({name,muscle}) : muscle;
  let main = entry.primaryMuscles.map(region);
  let assist = entry.secondaryMuscles.map(region);
  let cue = cues[pick];
  if (/leg press/i.test(name)) {
    main = pick === 'feetHigh' ? ['quads','hips'] : ['quads'];
    assist = pick === 'feetWide' ? ['hips','adductors'] : ['hips'];
  } else if (/hip adduction/i.test(name)) {
    main = ['adductors'];
    assist = [];
  } else if (/face pull|rear.delt|reverse pec|row to neck/i.test(name)) {
    main = ['rear'];
    assist = ['midback','traps'];
  } else if (/upright.*row/i.test(name)) {
    main = ['shoulders','traps'];
    assist = ['biceps'];
  } else if (/shrug/i.test(name)) {
    main = ['traps'];
    assist = /kelso/i.test(name) ? ['midback'] : [];
  } else if (/\brows?\b/i.test(name)) {
    const wide = /^wide/.test(pick) || /wide row/i.test(name);
    const close = /^close|^neutralhandle$|^underhand$/.test(pick) || /single.arm|one.arm/i.test(name);
    main = wide ? ['midback','traps'] : close ? ['lats'] : ['midback','lats'];
    assist = wide ? ['rear','lats','biceps'] : ['midback','biceps','rear'];
    if (pick === 'overhand') cue = 'Palms down, with your wrists in line with your forearms.';
  } else if (/pulldown|pull.up|pullover|vertical traction|incline pushdown/i.test(name)) {
    main = ['lats'];
    assist = /straight.arm|pullover|incline pushdown/i.test(name) ? [] : ['biceps','midback'];
  } else if (/chest press|shoulder press|viking press/i.test(name)) {
    assist = /chest/i.test(name) ? ['front','triceps'] : ['triceps'];
  } else if (/\bdip\b/i.test(name)) {
    main = [pick === 'close' ? 'triceps' : 'chest'];
    assist = [pick === 'close' ? 'chest' : 'triceps','front'];
  }
  if (pick === 'overhand' && /press/i.test(name)) cue = 'Palms face forward, wrists aligned with your forearms.';
  return {main, assist:[...new Set(assist)].filter(id => !main.includes(id)), title, suggested, cue, pick};
}

export function figure(side, {main,assist}) {
  return html`<svg viewBox="-65 -15 1130 2090" aria-hidden="true">
    <path d="${halfBody}"/><path d="${halfBody}" transform="translate(1000 0) scale(-1 1)"/>
    ${BODY_GEOMETRY[side].filter(part => part.muscle !== 'head').map(part => {
      const id = bodyGroups[part.muscle];
      const matches = groups => groups.includes(id) ||
        (groups.includes('back') && ['traps','midback','lats'].includes(id)) || (id === 'shoulders' && groups.includes(side === 'front' ? 'front' : 'rear'));
      return html`<g class="${matches(main) ? 'focus-main' : matches(assist) ? 'focus-assist' : ''}">${musclePaths(side,part)}</g>`;
    })}
  </svg>`;
}

// A recorded lift may not include a grip. Never assign the setup picker's
// suggested position to past sets or to a guide showing the standard version.
export function exerciseTargets(exercise) {
  const entry = exercise?.name && guideCatalogEntry(exercise.name);
  if (!entry) return '';
  const selected = (exercise.grip || exercise.attachment) && setupFocus(exercise);
  const focus = selected && !selected.suggested ? selected : {
    main: entry.primaryMuscles,
    assist: entry.secondaryMuscles.filter(group => !entry.primaryMuscles.includes(group)),
  };
  const names = groups => [...new Set(groups)].map(id => labels.get(id) || guideMuscleLabel(id)).join(', ');
  const showMap = !focus.main.some(id => id === 'other' || id === 'conditioning');
  return html`<section class="setup-focus exercise-targets" aria-label="Muscles worked">
    <dl>
      <div><dt class="focus-main">Primary</dt><dd>${names(focus.main)}</dd></div>
      ${focus.assist.length ? html`<div><dt class="focus-assist">Secondary</dt><dd>${names(focus.assist)}</dd></div>` : ''}
    </dl>
    ${showMap ? html`<div class="focus-map" aria-hidden="true">${figure('front',focus)}${figure('back',focus)}</div>` : ''}
  </section>`;
}

export function focusPanel(exercise, available, hardwareOnly, {showTitle=false}={}) {
  const focus = setupFocus(exercise,available,hardwareOnly);
  if (!focus) return '';
  const names = groups => groups.map(id => labels.get(id)).join(' · ');
  return html`<div class="setup-focus">
    ${focus.main.includes('other') ? '' : html`<div class="focus-map">${figure('front',focus)}${figure('back',focus)}</div>`}
    <div class="focus-copy" aria-live="polite">
      ${focus.suggested || showTitle ? html`<strong>${focus.suggested ? 'Suggested · ' : ''}${focus.title}</strong>` : ''}
      <span class="focus-main">${names(focus.main)}</span>
      ${focus.assist.length ? html`<span class="focus-assist">${names(focus.assist)}</span>` : ''}
    </div></div>`;
}

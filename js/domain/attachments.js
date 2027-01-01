import { CATALOG } from './catalog.js';
import { exerciseId, normalizedExerciseName } from './exercises.js';

// Setup metadata. LP rules for supported setups live in rank-setups.js.
export const ATTACHMENTS={none:'None',handle:'D-handle',rotatinghandle:'Rotating D-handle',handles:'Handles',rope:'Rope',bar:'Straight bar',ezbar:'EZ bar',vbar:'Close-grip V-bar',cuff:'Wrist cuff',ankle:'Ankle cuff',forearmcuff:'Forearm cuff',upperarmcuff:'Upper-arm cuff',shortrope:'Short rope',longrope:'Long rope',latbar:'Wide lat bar',angledlatbar:'Angled lat bar',parallelbar:'Multi-grip parallel bar',neutralhandle:'Close-grip neutral handle',mediumhandle:'Medium neutral handle',widehandle:'Wide neutral handle',strap:'Cable strap',liftingstraps:'Lifting straps',
 ergocloseneutral:'Ergo close, neutral',ergocloseunder:'Ergo close, underhand',ergomediumneutral:'Ergo medium, neutral',ergomediumover:'Ergo medium, overhand',ergomediumunder:'Ergo medium, underhand',ergowideneutral:'Ergo wide, neutral',ergowideover:'Ergo wide, overhand',
 straightlatbar:'Long straight bar',shortlatbar:'Short lat bar',archedlatbar:'Arched lat bar',neutrallatbar:'Inner-handle lat bar',swivelbar:'Swivel-handle bar',wideezbar:'Wide EZ bar',archedpressdownbar:'Arched pushdown bar',angledrowhandle:'Angled row handle',
 softhandle:'Soft handle',softhandles:'Soft handles',thickhandle:'Thick handle',ballgrips:'Ball grips',tworopes:'Two ropes',singlerope:'Single rope',abstraps:'Ab straps',towel:'Towel',thighcuff:'Thigh cuff',footstrap:'Foot strap',choppole:'Long rotation bar',hipbelt:'Hip belt',headharness:'Head harness'};

// Picker shortcuts for the same equipment and movement. Keep legacy IDs readable.
const setupShortcuts = new Map([
  ['plate loaded wide row', {name:'Plate-Loaded Row', grip:'wide'}],
  ['rope triceps pushdown', {name:'Triceps Pushdown', attachment:'rope'}],
  ['straight bar triceps pushdown', {name:'Triceps Pushdown', attachment:'bar'}],
  ['v bar triceps pushdown', {name:'Triceps Pushdown', attachment:'vbar'}],
  ['wide grip lat pulldown', {name:'Lat Pulldown', attachment:'latbar', grip:'wide'}],
  ['underhand lat pulldown', {name:'Lat Pulldown', attachment:'latbar', grip:'underhand'}],
  ['v bar pulldown', {name:'Lat Pulldown', attachment:'vbar'}],
]);
export const setupShortcut = name => setupShortcuts.get(exerciseId(name));
export const setupExerciseId = name => exerciseId(setupShortcut(name)?.name ?? name);

// Catalogue movements whose names don't match the common cable families.
const cableSetups = new Map([
 ['meow curls', ['bar','ezbar']],
 ['behind the back cable wrist curl', ['bar','ezbar']],
 ['single arm cross body overhead cable extension', ['handle','rotatinghandle','cuff']],
 ['cable y raise', ['handles','forearmcuff']],
 ['lean away cable lateral raise', ['handle','rotatinghandle','cuff','forearmcuff']],
 ['cable wrist extension', ['handle','bar','ezbar']],
 ['cable wrist flexion', ['handle','bar','ezbar']],
 ['seated two-arm palms-up low-pulley wrist curl', ['bar','ezbar']],
 ['lying close-grip bar curl on high pulley', ['bar','ezbar']],
 ['single-leg cable rdl', ['handle','bar','rope','liftingstraps']],
 ['cable deadlifts', ['bar','neutralhandle','liftingstraps']],
 ['cable shrug', ['bar','handles','liftingstraps']],
 ['cable pull-through', ['rope','longrope','shortrope']],
 ['single-arm overhead cable extension', ['handle','rotatinghandle','cuff','rope','shortrope']],
 ['single-arm cable kickback', ['handle','rotatinghandle','cuff','strap']],
 ['cable crossover', ['handles','cuff']],
 ['low cable crossover', ['handles','cuff']],
 ['cable iron cross', ['handles','cuff']],
 ['cable external rotation', ['handle','rotatinghandle','cuff']],
 ['cable internal rotation', ['handle','rotatinghandle','cuff']],
 ['bent over low-pulley side lateral', ['handle','rotatinghandle','cuff','forearmcuff']],
 ['one-arm high-pulley cable side bends', ['handle','strap']],
 ['pallof press', ['handle','rope']],
 ['pallof press with rotation', ['handle','rope']],
 ['cable judo flip', ['handle','rope']],
 ['cable russian twists', ['handle','rope']],
 ['standing cable lift', ['handle','rope']],
].map(([name, options]) => [exerciseId(name), options]));
const cableExercises = new Set(CATALOG.filter(entry=>entry.equipment==='cable').map(entry=>exerciseId(entry.name)));
const defaultAttachments = new Map(CATALOG.filter(entry => entry.defaultAttachment)
  .map(entry => [exerciseId(entry.name), entry.defaultAttachment]));
for (const name of ['Belt Squat','Plate-Loaded Belt Squat']) defaultAttachments.set(exerciseId(name),'hipbelt');
defaultAttachments.set('seated head harness neck resistance','headharness');
// How many hands an attachment means. One-hand attachments (a single D-handle,
// wrist/forearm/upper-arm cuff, cable strap) make a one-arm exercise; bars, double
// handles and lat/neutral bars need both hands. Movements that use two cables at
// once (flyes, crossovers, raises) or hold one attachment with both hands (Pallof,
// chops, crunches, pull-throughs) don't change with the attachment.
const ONE_HAND=new Set(['handle','rotatinghandle','cuff','strap','forearmcuff','upperarmcuff','softhandle','thickhandle','singlerope']);
const TWO_HAND=new Set(['handles','bar','ezbar','vbar','latbar','angledlatbar','parallelbar','neutralhandle','mediumhandle','widehandle',
 'ergocloseneutral','ergocloseunder','ergomediumneutral','ergomediumover','ergomediumunder','ergowideneutral','ergowideover','straightlatbar','shortlatbar','archedlatbar','neutrallatbar','swivelbar','wideezbar','archedpressdownbar','angledrowhandle','softhandles','ballgrips']);
// Aliases can describe a single-side demonstration of a bilateral station.
// Do not turn the whole station into a single-arm exercise when resolving one.
const unilateralIds=new Set(CATALOG.filter(entry=>entry.unilateral).map(entry=>normalizedExerciseName(entry.name)));
const singleArm=name=>!/\b(?:single|one)[- ]leg\b/i.test(name) &&
 (unilateralIds.has(normalizedExerciseName(name))||unilateralIds.has(exerciseId(name))||
  /\b(?:single|one)[- ]?arm\b|shotgun row/i.test(name));
const twoCables=name=>/crossover|iron cross|\bfly|flye|lateral raise|rear.delt|side lateral|y.raise/i.test(name);
const bothHandsOnOne=name=>/pallof|judo flip|russian twist|cable lift|wood ?chop|crunch|side bend|pull.through|deadlift|shrug|\brdl\b/i.test(name);
const legMovement=name=>/kickback|hip|abduct|adduct|\bleg\b|glute/i.test(name);

/** 'one' (one arm), 'two' (both arms) or null when the attachment doesn't decide it. */
export function attachmentArms(name,value){
 if(bothHandsOnOne(name) || /cable front raise|cable (external|internal) rotation|shotgun row/i.test(name))return null;
 if(TWO_HAND.has(value))return 'two';
 if(ONE_HAND.has(value)&&!twoCables(name))return 'one';
 return null;
}

// Extra versions of attachments an exercise already takes. Only adds choices: attachmentFor() drops a saved
// attachment that is no longer offered, so removing one here would erase it from existing plans and history.
const narrowExtras=new Set(['angledrowhandle','ergocloseneutral','ergocloseunder','tworopes','towel']);
const wideExtras=new Set(['straightlatbar','archedlatbar','ergowideneutral','ergowideover','neutrallatbar']);
const oneCableOnly=new Set(['wideezbar','tworopes','abstraps']);
function extraAttachments(name,options){
 const has=value=>options.includes(value),one=/\b(?:single|one)[- ]?arm\b|shotgun/i.test(name),extra=[];
 if(/reverse crunch/i.test(name))return extra;
 if(has('latbar'))extra.push('ergocloseneutral','ergocloseunder','ergomediumneutral','ergomediumover','ergomediumunder','ergowideneutral','ergowideover','straightlatbar','shortlatbar','archedlatbar','neutrallatbar','swivelbar','angledrowhandle','softhandles','ballgrips','towel');
 if(has('ezbar'))extra.push('wideezbar');
 if(/pushdown/i.test(name)&&has('vbar'))extra.push('archedpressdownbar');
 if(has('rope')&&/pushdown|extension|curl|face pull|straight.arm|pulldown|row/i.test(name))extra.push(one?'singlerope':'tworopes');
 if(has('handle')&&(one||/fly|raise/i.test(name)||exerciseId(name)==='cable curl'))extra.push('softhandle','thickhandle');
 if(has('rope')&&/crunch/i.test(name))extra.push('abstraps');
 return extra.filter(value=>!(/wide.grip/i.test(name)&&narrowExtras.has(value))&&!(/close.grip/i.test(name)&&wideExtras.has(value))
  &&!(/cable chest press|bayesian|balance trainer|alternating cable/i.test(name)&&oneCableOnly.has(value))
  &&!(one&&value==='towel'));
}

// Older plans may contain pairings that conflict with a station or a grip width.
function storedOptions(name){
 let options=baseAttachmentOptions(name);
 const extra=extraAttachments(name,options);
 if(extra.length){const end=options.indexOf('liftingstraps');options=end<0?[...options,...extra]:[...options.slice(0,end),...extra,...options.slice(end)];}
 if(!legMovement(name))options=options.filter(value=>value!=='ankle');
 if(singleArm(name))options=options.filter(value=>!TWO_HAND.has(value));
 return options;
}

const sharedCable = new Set(['bar','ezbar','wideezbar','vbar','rope','shortrope','longrope','tworopes','abstraps']);
const closeGrips = new Set(['vbar','neutralhandle','angledrowhandle','ergocloseneutral','ergocloseunder','rope','shortrope','longrope','tworopes','towel','bar','handle','strap']);
const wideGrips = new Set(['latbar','angledlatbar','straightlatbar','archedlatbar','widehandle','ergowideneutral','ergowideover','parallelbar','neutrallatbar']);
export function attachmentOptions(name){
 const id=exerciseId(name);
 if(id==='belt squat'||id==='plate loaded belt squat')return ['none','hipbelt'];
 if(id==='seated head harness neck resistance')return ['none','headharness'];
 if(id==='cable reverse crunch')return ['none','ankle'];
 const choices=storedOptions(name);
 if(['cable wood chop','standing cable wood chop','standing cable lift'].includes(id))choices.push('choppole');
 if(choices.includes('ankle') && /abduct|adduct|kickback/.test(id))choices.push('thighcuff','footstrap');
 return choices.filter(key=>{
   if(/cable chest press|bayesian|balance trainer|alternating cable/.test(id)&&sharedCable.has(key))return false;
   if(/wide grip/.test(id)&&closeGrips.has(key))return false;
   if(/close grip/.test(id)&&wideGrips.has(key))return false;
   return true;
 });
}

function baseAttachmentOptions(name){
 const n=exerciseId(name);
 const setup=cableSetups.get(n);
 if(setup)return ['none',...setup];
 const grip=/\brows?\b|deadlift|\brdl\b|shrug|pull[ -]?up|chin[ -]?up|pulldown|rack pull/.test(n);
 const withGrip=options=>grip?[...options,'liftingstraps']:options;
 if(!/cable|pulldown|pushdown|rope (?:hammer|crunch)|face pull/.test(n)||/machine|plate.loaded|barbell|dumbbell/.test(n))return cableExercises.has(exerciseId(name))?['none','handle','handles','bar','rope','cuff','ankle']:grip?['none','liftingstraps']:[];
 if(/rope/.test(n))return withGrip(['none','rope','shortrope','longrope']);
 if(/v.bar/.test(n))return withGrip(['none','vbar']);
 if(/straight.bar/.test(n))return withGrip(['none','bar']);
 if(/hip (?:abduct|adduct)|glute kickback|single.leg cable kickback/.test(n))return ['none','ankle'];
 if(/lateral raise|rear delt fly|front raise|cable fly/.test(n))return ['none','handle','rotatinghandle','cuff','forearmcuff','upperarmcuff','strap'];
 if(/single.arm.*(?:tricep|pushdown)/.test(n))return ['none','handle','rotatinghandle','cuff','strap','rope','shortrope','longrope'];
 if(/single.arm.*curl/.test(n))return ['none','handle','rotatinghandle','handles','cuff','strap','rope','shortrope','longrope','bar','ezbar','vbar'];
 if(/straight.arm.*pulldown/.test(n))return withGrip(['none','handle','rotatinghandle','handles','cuff','strap','rope','shortrope','longrope','bar','vbar','latbar','angledlatbar','parallelbar','neutralhandle','mediumhandle','widehandle']);
 if(/curl|tricep|pushdown|crunch|face pull/.test(n))return ['none','handle','handles',...(/curl|tricep|pushdown/.test(n)?['cuff']:[]),'strap','rope','shortrope','longrope','bar','ezbar','vbar'];
 if(/row|pulldown|fly|press|wood chop|woodchop|pullover/.test(n))return withGrip(['none','handle','handles',...(/row|pulldown|fly/.test(n)?['cuff']:[]),'strap','rope','shortrope','longrope','bar','vbar',...(/row|pulldown/.test(n)?['latbar','angledlatbar','parallelbar','neutralhandle','mediumhandle','widehandle']:[])]);
 return cableExercises.has(exerciseId(name))?['none','handle','handles','bar','rope','cuff','ankle']:[];
}
export function attachmentFor(name, value = defaultAttachments.get(exerciseId(name))) {
 return typeof value === 'string' && (attachmentOptions(name).includes(value) || storedOptions(name).includes(value)) ? value : undefined;
}
const pairedKit = {handle:'2 D-handles',softhandle:'2 soft handles',cuff:'2 wrist cuffs'};
export function attachmentLabel(exercise, value=exercise.attachment) {
 const id=attachmentFor(exercise.name,value);
 const pair=exercise.name==='Alternating Cable Shoulder Press' ||
   (twoCables(exercise.name) && !exercise.unilateral && !singleArm(exercise.name) &&
    exerciseId(exercise.name)!=='bent over low pulley side lateral');
 return (pair && pairedKit[id]) || ATTACHMENTS[id] || '';
}

// A retired attachment can still be used by a saved workout or repeat.
// Only new selections have to come from today's short list.
export function needsAttachment(exercise) {
 const selected=attachmentFor(exercise.name,exercise.attachment);
 return (!selected || selected==='none' || selected==='liftingstraps') &&
   setupAttachments(exercise.name,exercise.unilateral).length > 0;
}

export function needsNewAttachment(exercise) {
 const options=setupAttachments(exercise.name,exercise.unilateral);
 if(!options.some(value=>value!=='none' && value!=='liftingstraps')) return false;
 const selected=attachmentFor(exercise.name,exercise.attachment);
 return !selected || selected==='none' || !options.includes(selected);
}

export function attachmentHint(exercise,value){
 const arms=attachmentArms(exercise.name,value);
 if(arms==='one'&&!exercise.unilateral)return 'One arm at a time: switches to the one-arm version';
 if(arms==='two'&&exercise.unilateral)return 'Both hands: switches to the two-arm version';
 if(value==='liftingstraps')return 'Grip aid wrapped around the handle or bar';
 if(value==='strap')return 'Strap connected directly to the cable';
 if(!/cuff/.test(value))return '';
 return exercise.unilateral?'One cuff on the working arm':'One cuff per working arm';
}

export const GRIPS = {
  default: 'Default',
  feetStandard:'Standard', feetNarrow:'Narrow', feetWide:'Wide', feetHigh:'High', feetLow:'Low',
  high: 'High handles',
  low: 'Low handles',
  neutral: 'Neutral',
  overhand: 'Overhand',
  angled: 'Angled overhand',
  semiUnderhand: 'Angled underhand',
  close: 'Close',
  wide: 'Wide',
  wideNeutral: 'Wide neutral',
  underhand: 'Underhand',
  closeNeutral: 'Close neutral',
  closeOverhand: 'Close overhand',
  wideOverhand: 'Wide overhand',
  parallel: 'Parallel handles',
};

// Existing artwork and historical IDs. Keep this independent of new setup choices.
const gripsByExercise = new Map([
  ['lying t bar row', ['high', 'low', 'neutral', 'overhand', 'angled', 'wide']],
  ['t bar row kelso shrug', ['high', 'low', 'neutral', 'wide']],
  ['plate loaded wide row', ['wide', 'wideNeutral', 'overhand', 'angled']],
  ['t bar row', ['neutral', 'overhand', 'wide', 'underhand']],
  ['plate loaded row', ['neutral', 'overhand', 'wide', 'wideNeutral']],
  ['lat pulldown', ['neutral', 'overhand', 'wide', 'underhand']],
  ['plate loaded low row', ['low', 'neutral', 'overhand', 'closeNeutral', 'underhand']],
  ['wide row machine kelso shrug', ['wide', 'wideNeutral', 'overhand']],
  ['plate loaded pulldown', ['neutral', 'overhand', 'underhand', 'wide', 'parallel']],
  ['plate loaded chest press', ['neutral', 'overhand', 'angled']],
  ['machine incline chest press', ['neutral', 'overhand', 'angled']],
  ['plate loaded incline chest press', ['neutral', 'overhand', 'angled']],
  ['plate loaded triceps dip', ['neutral', 'overhand']],
  ['iso lateral row machine', ['neutral', 'wideNeutral', 'overhand']],
]);
export function gripOptions(name) {
  const options = gripsByExercise.get(exerciseId(name).replace(/^single arm /, ''));
  return options ? ['default', ...options] : [];
}
// Only offer positions on the relevant station. A fixed cable attachment
// already determines grip width. Saved IDs continue to work across upgrades.
const gripMenus = new Map();
function gripsFor(names, positions) {
  const values = Object.freeze(positions.split(' '));
  for (const name of names.split('|')) gripMenus.set(exerciseId(name), values);
}

// One choice describes one physical hand position. On stations with two
// widths AND two orientations, neither axis alone identifies the handle.
gripsFor('Machine Low Row|Plate-Loaded Low Row|T-Bar Row|Lying T-Bar Row|T-Bar Row Kelso Shrug', 'close wide');
gripsFor('Machine High Row', 'neutral overhand semiUnderhand');
gripsFor('Plate-Loaded Row|Iso-Lateral Row Machine', 'closeNeutral wideNeutral closeOverhand wideOverhand');
gripsFor('Plate-Loaded Wide Row|Wide Row Machine Kelso Shrug', 'wideNeutral wideOverhand');
gripsFor('Rear Delt Row Machine|Reverse Pec Deck', 'neutral overhand');
gripsFor('Chest Press Machine|Machine Decline Chest Press', 'neutral overhand');
gripsFor('Machine Incline Chest Press', 'neutral overhand angled');
gripsFor('Plate-Loaded Chest Press|Plate-Loaded Incline Chest Press', 'neutral overhand angled');
gripsFor('Plate-Loaded Decline Chest Press', 'neutral overhand');
gripsFor('Machine Shoulder Press', 'neutral overhand');
gripsFor('Plate-Loaded Shoulder Press', 'neutral overhand angled');
gripsFor('Viking Press', 'neutral overhand angled');
gripsFor('Vertical Traction Machine', 'neutral angled');
gripsFor('Machine Lat Pulldown', 'neutral overhand');
gripsFor('Plate-Loaded Pulldown', 'neutral overhand underhand');
gripsFor('Seated Triceps Dip Machine|Plate-Loaded Triceps Dip|Assisted Dip|Assisted Triceps Dip', 'close wide');
gripsFor('Lat Pulldown', 'overhand wide underhand');
gripsFor('Seated Cable Row', 'overhand underhand');

// Foot placements use the same mutually exclusive position slot in saved sets.
gripsFor('Leg Press|Plate-Loaded Leg Press|Linear Leg Press', 'feetStandard feetNarrow feetWide feetHigh feetLow');
export const positionTitle = name => gripMenus.get(exerciseId(name))?.includes('feetStandard') ? 'Foot placement' : 'Grip';

const gripHardware = new Map([['lat pulldown','latbar'], ['seated cable row','bar']]);
// Pull-up versions now describe the whole movement. Keep the former positions
// and their illustrations for saved plans and history under both original IDs.
const retiredGripMenus = new Map(['assisted pull up','assisted pull ups'].map(id =>
  [id, Object.freeze(['neutral','overhand','underhand'])]));
// Preserve recorded positions even when a narrower menu replaces them.
// Never guess hand orientation from the width in an existing workout.
const previousPositions = new Map([
  ...retiredGripMenus,
  ['machine low row', ['neutral','overhand','underhand']],
  ['machine high row', ['close','wide']],
  ['plate loaded row', ['close','angled']],
  ['iso lateral row machine', ['close','wide']],
  ['wide row machine kelso shrug', ['angled']],
  ['rear delt row machine', ['wide']],
  ['lying t bar row', ['underhand']],
  ['plate loaded decline chest press', ['angled']],
]);

const independentRows = new Set(['plate loaded row','plate loaded low row','iso lateral row machine','machine low row','machine high row']);
export function gripFor(name, value) {
  const id = exerciseId(name);
  // An independent lever row retains its handle when a saved set is
  // converted to the corresponding one-arm exercise for scoring.
  const station = id.replace(/^single arm /, '');
  if (station !== id && independentRows.has(station)) {
    return gripFor(station, value);
  }
  if (gripMenus.get(id)?.includes(value) || previousPositions.get(id)?.includes(value)) return value;
  return gripOptions(name).includes(value) ? value : undefined;
}

export const gripLabel = exercise => {
  const grip = gripFor(exercise.name, exercise.grip);
  if (grip === 'wide' && exerciseId(exercise.name) === 'lat pulldown') return 'Wide overhand';
  return grip && grip !== 'default' ? GRIPS[grip] : '';
};
export const setupGripLabel = exercise => retiredGripMenus.has(exerciseId(exercise.name)) ? '' : gripLabel(exercise);

// Menu policy is narrower than the saved-data and artwork vocabulary above.
// Each group lists the most useful hardware first. New movements opt in explicitly.
const equipmentMenus = new Map();
function offer(ids, names) {
  for (const name of names.split('|')) equipmentMenus.set(exerciseId(name), ids.split(' '));
}
offer('latbar neutralhandle ergowideover mediumhandle widehandle vbar', 'Lat Pulldown');
offer('latbar ergowideover', 'Wide-Grip Lat Pulldown|Wide-Grip Pulldown Behind The Neck');
offer('latbar', 'Underhand Lat Pulldown');
offer('handles', 'Full Range-Of-Motion Lat Pulldown');
offer('neutralhandle mediumhandle widehandle', 'Neutral-Grip Lat Pulldown');
offer('neutralhandle vbar', 'Close-Grip Lat Pulldown|Close-Grip Front Lat Pulldown');
offer('vbar','V-Bar Pulldown|V-Bar Triceps Pushdown');
offer('neutralhandle mediumhandle widehandle bar rope', 'Seated Cable Row');
offer('neutralhandle bar', 'Elevated Cable Rows');
offer('bar rope', 'Upright Cable Row|Cable Rear-Delt Row|Low Pulley Row To Neck|Cable Pullover|Straight-arm Pulldown');
offer('handles rope', 'Kneeling High Pulley Row');
offer('handle softhandle', 'Single-Arm Lat Pulldown|Single-Arm Kneeling Lat Pulldown|Single-Arm Cable Row|Single-Arm Seated Cable Row|Kneeling Single-Arm High Pulley Row|Shotgun Row|Single-Arm Cable Curl|Single-Arm Bayesian Cable Curl|Single-Arm Reverse-Grip Pushdown|One-Arm High-Pulley Cable Side Bends|Single-Arm Cable Wood Chop');
offer('handle softhandle cuff', 'Cable Fly|Single-Arm Cable Fly|Low-to-High Cable Fly|High-to-Low Cable Fly|Single-Arm Low-to-High Cable Fly|Single-Arm High-to-Low Cable Fly|Cable Rear Delt Fly|Single-Arm Cable Rear Delt Fly|Chest-Supported Single-Arm Cable Rear Delt Fly|Flat Bench Cable Flyes|Incline Cable Flye|Decline Bench Cable Fly|Seated Cable Fly|Cable Lateral Raise|Single-Arm Cable Lateral Raises|Cable Seated Lateral Raise|Lean-Away Cable Lateral Raise|Behind-the-Back Single-Arm Cable Lateral Raise|Seated Single-Arm Cable Lateral Raise|Cable Front Raise');
offer('handle cuff', 'Cable External Rotation|Cable Internal Rotation|Bent Over Low-Pulley Side Lateral|Single-Arm Cross-Body Overhead Cable Extension|Single-Arm Cable Kickback');
offer('handle softhandle singlerope', 'Single-Arm Straight-Arm Pulldown|Single-Arm Face Pull');
offer('handle softhandle singlerope cuff', 'Single-Arm Overhead Cable Extension|Single-Arm Tricep Pushdowns|Cross-Body Single-Arm Cable Triceps Pushdown');
offer('handles', 'Cable Crossover|Low Cable Crossover|Cable Iron Cross|Cable Y-Raise|Cable Chest Press|Standing Cable Chest Press|Incline Cable Chest Press|Cable Shoulder Press|Seated Cable Shoulder Press|High Cable Curls|Overhead Cable Curl');
offer('handle', 'Alternating Cable Shoulder Press|Pallof Press|Pallof Press With Rotation|Cable Wood Chop|Standing Cable Wood Chop|Standing Cable Lift|Cable Russian Twists|Single-Leg Cable RDL');
offer('rope longrope', 'Face Pull|Cable Face Pull|Cable Pull-Through|Cable Crunch|Cable Seated Crunch|Kneeling Cable Crunch With Alternating Oblique Twists');
offer('rope', 'Rope Hammer Curl|Rope Crunch|Standing Cable Rope Crunch|Rope Triceps Pushdown|Rope Overhead Cable Triceps Extension|Rope Straight-Arm Pulldown');
offer('rope bar vbar', 'Triceps Pushdown|Cable Incline Pushdown');
offer('rope ezbar bar', 'Cable Overhead Triceps Extension|Cable Lying Triceps Extension|Cable Incline Triceps Extension|Kneeling Cable Triceps Extension|Low Cable Triceps Extension');
offer('bar ezbar', 'Cable Curl|Reverse Cable Bicep Curls|Meow Curls|Cable Preacher Curl|Reverse-Grip Triceps Pushdown|Behind-the-Back Cable Wrist Curl|Seated Two-Arm Palms-Up Low-Pulley Wrist Curl');
offer('bar', 'Cable Wrist Flexion|Cable Wrist Extension');
offer('bar', 'Straight-Bar Triceps Pushdown|Cable Deadlifts|Cable Shrug');
offer('ankle', 'Cable Glute Kickback|Single-Leg Cable Kickback|Cable Hip Abduction|Cable Hip Adduction|Cable Reverse Crunch');
offer('hipbelt', 'Belt Squat|Plate-Loaded Belt Squat');
offer('headharness', 'Seated Head Harness Neck Resistance');
offer('handles', 'Bayesian Cable Curl');

const menuIds = new Set([...equipmentMenus.values()].flat());
// Older plans can keep the base name plus a side flag. These one-arm
// versions have titles that cannot be found by prefixing the base name.
const oneArmMenu = new Map([
  ['cable lateral raise', 'single arm cable lateral raises'],
  ['triceps pushdown', 'single arm tricep pushdowns'],
  ['cable overhead triceps extension', 'single arm overhead cable extension'],
]);
export const isMenuAttachment = id => menuIds.has(id);
export function setupAttachments(name, unilateral) {
  const id = exerciseId(name);
  const side = unilateral && (oneArmMenu.get(id) || 'single arm ' + id);
  const key = side && equipmentMenus.has(side) ? side : id;
  const items = equipmentMenus.get(key);
  if (!items) return [];
  const choices = key === id ? items : items.filter(value => attachmentFor(name,value));
  return choices.length ? ['none', ...choices] : [];
}

export function setupGrips(name, attachment, unilateral) {
  return positionTitle(name) === 'Grip' ? setupPositions(name,attachment,unilateral) : [];
}
export function setupPositions(name, attachment, unilateral) {
  if (unilateral || singleArm(name)) return [];
  const id = exerciseId(name);
  if (gripHardware.has(id) && gripHardware.get(id) !== attachment) return [];
  return gripMenus.get(id) || [];
}

export function artworkPositions(name, attachment, unilateral) {
  return retiredGripMenus.get(exerciseId(name)) || setupPositions(name, attachment, unilateral);
}

// An independent lever keeps the station's handles when used one arm at a time.
export function loggingPositions(name, attachment, unilateral) {
  const station = exerciseId(name).replace(/^single arm /, '');
  return (unilateral || singleArm(name)) && independentRows.has(station)
    ? setupPositions(station, attachment, false) : setupPositions(name, attachment, unilateral);
}

// The visible starting position for a new plan entry or session. History and
// existing draft rows must keep the placement they actually recorded.
export function withPlannedPlacement(exercise) {
  return !exercise.grip && loggingPositions(exercise.name,exercise.attachment,exercise.unilateral).includes('feetStandard')
    ? {...exercise,grip:'feetStandard'} : exercise;
}

export function needsGrip(exercise) {
  const choices = loggingPositions(exercise.name, exercise.attachment, exercise.unilateral);
  return choices.length > 0 && !choices.includes(exercise.grip);
}

export const needsSetup = exercise => needsNewAttachment(exercise) || needsGrip(exercise);

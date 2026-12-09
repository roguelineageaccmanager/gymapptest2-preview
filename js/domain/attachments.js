import { CATALOG } from './catalog.js';
import { exerciseId } from './exercises.js';

// Setup metadata, not a new exercise identity or strength multiplier.
export const ATTACHMENTS={none:'None',handle:'D-handle',handles:'Handles',rope:'Rope',bar:'Straight bar',ezbar:'EZ bar',vbar:'Close-grip V-bar',cuff:'Wrist cuff',ankle:'Ankle cuff',forearmcuff:'Forearm cuff',upperarmcuff:'Upper-arm cuff',shortrope:'Short rope',longrope:'Long rope',latbar:'Wide lat bar',neutralhandle:'Close-grip neutral handle',mediumhandle:'Medium neutral handle',widehandle:'Wide neutral handle',strap:'Cable strap',liftingstraps:'Lifting straps'};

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
 ['single arm cross body overhead cable extension', ['handle','cuff']],
 ['cable y raise', ['handles','forearmcuff']],
 ['lean away cable lateral raise', ['handle','cuff','forearmcuff']],
 ['cable wrist extension', ['handle','bar','ezbar']],
 ['cable wrist flexion', ['handle','bar','ezbar']],
 ['seated two-arm palms-up low-pulley wrist curl', ['bar','ezbar']],
 ['lying close-grip bar curl on high pulley', ['bar','ezbar']],
 ['single-leg cable rdl', ['handle','bar','rope','liftingstraps']],
 ['cable deadlifts', ['bar','neutralhandle','liftingstraps']],
 ['cable shrug', ['bar','handles','liftingstraps']],
 ['cable pull-through', ['rope','longrope','shortrope']],
 ['single-arm overhead cable extension', ['handle','cuff','rope','shortrope']],
 ['single-arm cable kickback', ['handle','cuff','strap']],
 ['cable crossover', ['handles','cuff']],
 ['low cable crossover', ['handles','cuff']],
 ['cable iron cross', ['handles','cuff']],
 ['cable external rotation', ['handle','cuff']],
 ['cable internal rotation', ['handle','cuff']],
 ['bent over low-pulley side lateral', ['handle','cuff','forearmcuff']],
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
// How many hands an attachment means. One-hand attachments (a single D-handle,
// wrist/forearm/upper-arm cuff, cable strap) make a one-arm exercise; bars, double
// handles and lat/neutral bars need both hands. Movements that use two cables at
// once (flyes, crossovers, raises) or hold one attachment with both hands (Pallof,
// chops, crunches, pull-throughs) don't change with the attachment.
const ONE_HAND=new Set(['handle','cuff','strap','forearmcuff','upperarmcuff']);
const TWO_HAND=new Set(['handles','bar','ezbar','vbar','latbar','neutralhandle','mediumhandle','widehandle']);
const unilateralIds=new Set(CATALOG.filter(entry=>entry.unilateral).map(entry=>exerciseId(entry.name)));
const singleArm=name=>!/\b(?:single|one)[- ]leg\b/i.test(name) &&
 (unilateralIds.has(exerciseId(name))||/\b(?:single|one)[- ]?arm\b|shotgun row/i.test(name));
const twoCables=name=>/crossover|iron cross|\bfly|flye|lateral raise|rear.delt|side lateral|y.raise/i.test(name);
const bothHandsOnOne=name=>/pallof|judo flip|russian twist|cable lift|wood ?chop|crunch|side bend|pull.through|deadlift|shrug|\brdl\b/i.test(name);
const legMovement=name=>/kickback|hip|abduct|adduct|\bleg\b|glute/i.test(name);

/** 'one' (one arm), 'two' (both arms) or null when the attachment doesn't decide it. */
export function attachmentArms(name,value){
 if(bothHandsOnOne(name))return null;
 if(TWO_HAND.has(value))return 'two';
 if(ONE_HAND.has(value)&&!twoCables(name))return 'one';
 return null;
}

export function attachmentOptions(name){
 let options=baseAttachmentOptions(name);
 if(!legMovement(name))options=options.filter(value=>value!=='ankle');
 if(singleArm(name))options=options.filter(value=>!TWO_HAND.has(value));
 return options;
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
 if(/lateral raise|rear delt fly|front raise|cable fly/.test(n))return ['none','handle','cuff','forearmcuff','upperarmcuff','strap'];
 if(/single.arm.*(?:tricep|pushdown)/.test(n))return ['none','handle','cuff','strap','rope','shortrope','longrope'];
 if(/single.arm.*curl/.test(n))return ['none','handle','handles','cuff','strap','rope','shortrope','longrope','bar','ezbar','vbar'];
 if(/straight.arm.*pulldown/.test(n))return withGrip(['none','handle','handles','cuff','strap','rope','shortrope','longrope','bar','vbar','latbar','neutralhandle','mediumhandle','widehandle']);
 if(/curl|tricep|pushdown|crunch|face pull/.test(n))return ['none','handle','handles',...(/curl|tricep|pushdown/.test(n)?['cuff']:[]),'strap','rope','shortrope','longrope','bar','ezbar','vbar'];
 if(/row|pulldown|fly|press|wood chop|woodchop|pullover/.test(n))return withGrip(['none','handle','handles',...(/row|pulldown|fly/.test(n)?['cuff']:[]),'strap','rope','shortrope','longrope','bar','vbar',...(/row|pulldown/.test(n)?['latbar','neutralhandle','mediumhandle','widehandle']:[])]);
 return cableExercises.has(exerciseId(name))?['none','handle','handles','bar','rope','cuff','ankle']:[];
}
export function attachmentFor(name, value = defaultAttachments.get(exerciseId(name))) {
 return typeof value === 'string' && attachmentOptions(name).includes(value) ? value : undefined;
}
export const attachmentLabel=exercise=>ATTACHMENTS[attachmentFor(exercise.name,exercise.attachment)]||'';

export function needsAttachment(exercise) {
 const options=attachmentOptions(exercise.name);
 if(!options.some(value=>value!=='none' && value!=='liftingstraps')) return false;
 const selected=attachmentFor(exercise.name,exercise.attachment);
 return !selected || selected==='none' || selected==='liftingstraps';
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
  high: 'High handles',
  low: 'Low handles',
  neutral: 'Neutral',
  overhand: 'Overhand',
  angled: 'Angled overhand',
  wide: 'Wide',
  wideNeutral: 'Wide neutral',
  underhand: 'Underhand',
};

// Fixed-handle machine options are model-dependent. Match known equipment
// rather than offering a generic grip list for every exercise.
const gripsByExercise = new Map([
  ['lying t bar row', ['high', 'low', 'neutral', 'overhand', 'angled', 'wide']],
  ['t bar row kelso shrug', ['high', 'low', 'neutral', 'wide']],
  ['plate loaded wide row', ['wide', 'wideNeutral', 'overhand']],
  ['t bar row', ['neutral', 'overhand', 'wide', 'underhand']],
  ['plate loaded row', ['neutral', 'overhand', 'wide', 'wideNeutral']],
  ['lat pulldown', ['neutral', 'overhand', 'wide', 'underhand']],
  ['plate loaded low row', ['neutral', 'overhand']],
  ['iso lateral row machine', ['neutral', 'wideNeutral', 'overhand']],
]);
export function gripOptions(name) {
  const options = gripsByExercise.get(exerciseId(name).replace(/^single arm /, ''));
  return options ? ['default', ...options] : [];
}
export const gripFor = (name, value) => gripOptions(name).includes(value) ? value : undefined;
export const gripLabel = exercise => {
  const grip = gripFor(exercise.name, exercise.grip);
  return grip && grip !== 'default' ? GRIPS[grip] : '';
};

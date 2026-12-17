// Live review inventory. No image generation or writes to the app's stored data.
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId, exerciseDisplayName } from '../../js/domain/exercises.js';
import { isSelectableGuideExercise, getExerciseGuide } from '../../js/domain/exercise-guide-data.js';
import { attachmentArms, attachmentLabel, attachmentOptions, setupAttachments, setupShortcut, setupPositions, gripLabel, positionTitle } from '../../js/domain/attachments.js';
import { exerciseFamily } from '../../js/domain/exercise-families.js';
import { getGuideMedia, guideAttachments } from '../../js/domain/guide-media.js';
import { isTimedCardioExercise } from '../../js/domain/measurement.js';

const grips = {
  close:'Use the inside contact pair. Show the empty outer grips and keep elbows close.',
  wide:'Use the outside contact pair. Show the empty inner grips and the wider elbow path.',
  neutral:'Palms face each other on the parallel grips. The thumb side stays visible.',
  overhand:'Fingers curl over the transverse grip, backs of the hands visible. Match wrist angle to the bar.',
  underhand:'Show palms turned toward the athlete on the underside of the bar.',
  angled:'Follow the oblique handle with a partly pronated hand. Carry the slant through both frames.',
  semiUnderhand:'Use the oblique grip with palms partway toward the athlete.',
  closeNeutral:'Use inner parallel rails, palms inward and elbows tucked.',
  wideNeutral:'Use outer parallel rails, palms inward and elbows farther apart.',
  closeOverhand:'Use inside transverse rails, knuckles above the grips.',
  wideOverhand:'Use outside transverse rails, knuckles above the grips and elbows out.',
  feetStandard:'Soles centred at mid-height, about shoulder width apart.',
  feetHigh:'Raise both contacts equally, keeping the complete soles on the plate and width unchanged.',
  feetLow:'Lower both contacts equally, heels still on the plate, width unchanged.',
  feetWide:'Spread both contacts equally at mid-height, keep knees tracking toward toes.',
  feetNarrow:'Bring both contacts in equally at mid-height. Leave room between knees.',
};
const handles = {
  handle:'Moulded plastic D-handle. Top eye, open tapered sides and a straight bottom grip through the palm.',
  softhandle:'Flexible tapered webbing loop, top eye and plain cylindrical bottom grip. No extra patches.',
  handles:'One independent grip per hand. Show two continuous cables and two actual exits.',
  rope:'Central swivel, two equal braided tails and visible end stops. Hands wrap the rope above the stops.',
  longrope:'One longer two-tail rope. Keep extra slack out of the loaded line and show clearance past the torso.',
  singlerope:'One tail from a single swivel, one stop below the working hand.',
  bar:'Straight rigid tube with centred eye. Both hands straddle the cable symmetrically.',
  ezbar:'Symmetric bends and a centred swivel. Hands wrap the matched sloping sections.',
  vbar:'Rigid angled V. Palms on the sloping branches, end flanges outside the hands.',
  latbar:'Long bar, centred clip and two downturned ends. Show the unused sections on either side.',
  ergowideover:'Use the sculpted wide palm supports and show a centred cable eye.',
  neutralhandle:'Compact paired vertical grips on one short bridge with a central clip.',
  mediumhandle:'Shoulder-width bridge, two parallel grips, equal spacing from the clip.',
  widehandle:'Long bridge with outward-spaced parallel handles and central clip.',
  cuff:'Show the band around the wrist with the cable attached to the eye. Hand stays relaxed.',
  ankle:'Show the working ankle inside the cuff. The low cable exits toward its ring.',
  hipbelt:'Wrap the belt around the pelvis and show the actual load connection between the legs.',
  headharness:'Show the harness seated around the head. Keep strap and load path away from the face.',
};

// The imported guide has some empty instruction records. Give those a drawing
// direction without adding unreviewed technique advice to the exercise guide.
const motionNotes = [
  [/sissy squat|reverse nordic/i,'Show the torso and thighs moving together about the knees, keeping the appropriate foot or shin support.'],
  [/split squat|lunge/i,'Show both foot contacts and the offset stance. Contrast the upright and lowered positions with the correct front leg.'],
  [/squat/i,'Keep both feet planted, show hip and knee flexion at depth. Match the named bar, pad, stance and load location.'],
  [/leg press/i,'Keep the back on the pad and shoes flat on the platform. Show the knee and hip angle changing along the actual track.'],
  [/leg curl/i,'Keep the thigh supported. Move the ankle roller with the lower leg around the knee pivot.'],
  [/weighted dip/i,'Show straight support above the parallel bars, then bent elbows with the belt and plate clear of the legs.'],
  [/deadlift|good morning|back extension|dumbbell rdl/i,'Show the supported or loaded hip hinge from a three-quarter side view. Preserve foot position and load contact.'],
  [/lateral walk|clamshell/i,'Show resistance across both legs, then opening away from the midline while the other side stays supported.'],
  [/thrust|frog pump/i,'Show the hips moving from flexed to raised while the shoulders and feet stay supported.'],
  [/tibialis/i,'Keep the heel down and show the forefoot rising toward the shin.'],
  [/calf/i,'Keep the forefoot supported and show the heel dropping and rising.'],
  [/box step|box jump/i,'Show floor contact first, then a secure landing on the top surface. Match the number of working legs.'],
  [/row/i,'Start with a visible reach, finish pulling toward the torso. Show the elbow, load and any chest or free-hand support.'],
  [/pull-up|chin-up/i,'Keep hands fixed overhead and show the body rising toward the bar. Match the named grip and load.'],
  [/pullover/i,'Use a side angle. Move the weight in a shoulder arc from above the chest toward overhead.'],
  [/fly|rear delt|y raise/i,'Show the correct chest orientation and arm arc, with elbow bend consistent from start to finish.'],
  [/lateral raise/i,'Raise the upper arm outward from the side. Use the actual pad or hand contact at both endpoints.'],
  [/push-up/i,'Show the lowered and raised torso with planted hands and feet. Match hand spacing, risers and external load.'],
  [/push press|landmine press|clean and press/i,'Show the load moving from rack height along the named press path. Match the implement angle and leg drive.'],
  [/wrist curl/i,'Anchor forearms. Show only wrist travel and keep the palm orientation specified by the name.'],
  [/curl/i,'Show the forearm rotating about the elbow between extended and flexed positions. Show named support and wrist rotation.'],
  [/triceps extension|skull crusher/i,'Show the load moving through elbow flexion and extension with upper arms stable in the specified position.'],
  [/plank|l-sit|hollow body|dead hang/i,'Use a stable hold. Identify every floor or bar contact. For a hip lift, show the lowered and raised pelvis.'],
  [/bird dog/i,'Contrast hands and knees on the floor with an opposite arm and leg extended.'],
  [/rollout/i,'Roll the ball forward under the forearms, lengthening the body with knees grounded.'],
  [/wood chop/i,'Show the implement moving diagonally across the torso with both hands together.'],
  [/sit-up|crunch|v-up|knee raise|dragon flag/i,'Show both support points and the torso or knee path from the extended position into the named movement.'],
  [/carry|sled drag/i,'Show two distinct walking contacts. Keep the weight or tether on the correct side at a constant distance.'],
  [/shrug/i,'Keep elbows straight. Show the shoulder girdle moving independently of the hands and elbows.'],
  [/swing/i,'Show a backswing through the hips followed by the bell floating forward with arms extended.'],
  [/turkish get-up/i,'Show the floor start and standing finish with the bell vertically supported overhead on the same side.'],
  [/burpee/i,'Show the floor support and airborne or upright finish. For a broad jump, preserve horizontal travel.'],
  [/jumping jack/i,'Show feet together and arms down, then a wide stance with hands overhead.'],
  [/high knees/i,'Show alternate raised knees with opposite arm drive.'],
  [/bear crawl/i,'Show alternating diagonal contacts with knees clear of the ground.'],
];

function focusNotes(name) {
  if (/low row/i.test(name)) return 'Show both moving handpieces and the fixed brace. On one-arm reps park the unused lever and put the free hand on the fixed brace. Confirm the real rail positions before drawing width options.';
  if (/rear delt fly|reverse pec deck/i.test(name)) return 'Open the arms outward. Separate the reversed seated position, forearm roller version and standing cable version. Keep the cable exits visible.';
  if (/leg extension/i.test(name)) return 'Show complete shins and shoes. Roller travels with the active shin, knees stay at the pivot, inactive leg relaxed.';
  if (/leg press/i.test(name)) return 'Keep the soles flush and show both edges of the footplate. Distinguish the moving seat, pivot arm and linear sled.';
  if (/pulldown/i.test(name)) return 'Keep overhead outlets, moving levers or attachment visible, with the thighs supported if seated. Never add a second hand to a one-arm pull.';
  if (/treadmill/i.test(name)) return 'Side view showing belt profile and opposing limb phases. Show the actual slope, push bars or tether when required.';
  return '';
}


function optionsFor(entry) {
  const {name,unilateral} = entry;
  const shortcut = setupShortcut(name);
  const base = shortcut?.name || name;
  const setup = shortcut?.attachment ? base : name;
  const choices = setupAttachments(base,unilateral).filter(key => {
    if (key === 'none' || key === 'liftingstraps') return false;
    const arms = attachmentArms(name,key);
    return !arms || !(exerciseFamily(name)?.variants.length > 1) || (arms === 'one') === Boolean(unilateral);
  });
  const result = [];
  for (const attachment of choices.length ? choices : [undefined]) {
    const positions = setupPositions(setup,attachment,unilateral);
    for (const grip of positions.length ? positions : [undefined]) {
      if (!attachment && !grip) continue;
      const label = attachment && attachmentLabel({name:base,unilateral},attachment);
      const position = grip && gripLabel({name:setup,grip});
      const media = getGuideMedia('exercise',exerciseId(setup),attachment,grip);
      const foot = positionTitle(setup) === 'Foot placement';
      const text = [
        label && /^2 /.test(label) && 'Use two matching attachments with separate cables.',
        attachment && handles[attachment],
        grip && (setup==='Lat Pulldown' && grip==='wide' ? 'Hands on the downturned outer bar, palms forward.' : grips[grip]),
        grip && (foot ? 'Inset shows both shoes with the entire plate boundary.' : 'Inset shows both hands and all nearby rails from the same pose.'),
        attachment && !grip && 'Inset shows the clip and the loaded contact point.',
      ].filter(Boolean).join(' ');
      result.push({label:[label,position].filter(Boolean).join(' · '),attachment,grip,foot,description:text,
        verifyArt:!!attachment && !guideAttachments(exerciseId(setup)).includes(attachment) && !media?.closeup,
        paths:paths(media)});
    }
  }
  return result;
}

function paths(media) {
  if (!media) return [];
  return (media.representative ? [media.thumbnail] : [...media.images,media.thumbnail,media.closeup])
    .filter(Boolean).map(url=>'assets/guide/'+url.split('/assets/guide/').pop());
}

export function buildBriefs(references) {
  return CATALOG.filter(isSelectableGuideExercise).map(entry=>{
    const {name,equipment,unilateral} = entry;
    const guide=getExerciseGuide(name);
    const media=getGuideMedia('exercise',guide.id);
    const shortcut=setupShortcut(name);
    const base=shortcut?.name || name;
    const exact=references.filter(d=>d.exercises.includes(name) || d.exercises.includes(base));
    const alternatives={
      'single arm machine chest press':['MNFC'], 'single leg standing calf raise':['MN5P'],
      'single leg seated calf raise':['MG46'], 'narrow stance hack squats':['MG85'],
      'leg press calf raise':['MG75'], 'single leg leg press calf raise':['MG75'],
      'single leg calf press machine':['MG45'], 'chest press jm press':['MNFC'],
    };
    const fallback=alternatives[guide.id] || (equipment==='smith machine'?['MB82']:equipment==='cable'?
      (/fly|crossover|chest press|two.arm|alternating/i.test(name)&&!unilateral ? ['MB43'] : ['MQ0B']) : []);
    const machines=exact.length?exact:references.filter(d=>fallback.includes(d.code));
    const station=machines.map(d=>d.code);
    const mode=isTimedCardioExercise(name);
    const title=exerciseDisplayName(name);
    const pose = guide.steps.length ? guide.steps.join(' ') : motionNotes.find(([pattern])=>pattern.test(name))?.[1];
    const variations=optionsFor(entry);
    const needsStation=equipment.includes('machine') && !station.length;
    const text = [
      title+' · '+equipment+'.',
      equipment==='plate-loaded machine' && 'Use reference-sized plates with visible hubs and real sleeves connected to the loaded arm.',
      equipment==='machine' && !mode && 'Confirm resistance and pad layout. Enclose any weight stack.',
      equipment==='cable' && 'Trace each taut cable from the real outlet to the selected attachment. Recheck the guide against that attachment.',
      unilateral && 'Show one working side at a time. Include the resting limb, its support and both feet.',
      focusNotes(name),
      shortcut && 'Shortcut. Save as '+base+' and use the selected setup. A changed attachment overrides the shortcut name.',
      station.includes('M5800') && 'The Kinesis reference applies only with integrated handles. Use an adjustable pulley for removable accessories.',
      attachmentOptions(base).includes('liftingstraps') && 'Straps are optional. If enabled, wrap each working wrist to its actual grip.',
      needsStation && 'Reference missing. Verify the station before drawing.',
      media?.representative && 'Equipment placeholder. This mode needs its own pose check.',
      pose,
    ].filter(Boolean).join(' ');
    return {title,id:guide.id,storedName:name,savesAs:base,shortcut,equipment,station,referenceOnly:!exact.length && !!station.length,
      category:entry.cat,muscles:guide.primaryMuscles,mode,needsStation,needsPose:!pose,description:text,paths:paths(media),variations};
  }).sort((a,b)=>a.title.localeCompare(b.title));
}

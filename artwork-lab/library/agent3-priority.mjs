// Editorial scope only. This module has no effect on the app or the picker.
import assert from 'node:assert/strict'
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {assigned,validate} from './agent3-guard.mjs'
import {exerciseId} from '../../js/domain/exercises.js'
import {isSelectableGuideExercise,guideCatalogEntry} from '../../js/domain/exercise-guide-data.js'
import {searchExerciseGuide} from '../../js/domain/exercise-guide-search.js'
import {movementFor} from '../../js/domain/movement-groups.js'
import {POPULAR_EXERCISES} from '../../js/domain/exercise-aliases.js'
import {CURATED_EXERCISES} from '../../js/domain/catalog-details.js'
const sections={
 "Push": [
  "push up",
  "dips",
  "incline push up",
  "bench dip",
  "weighted dip",
  "overhead triceps extension"
 ],
 "Pull": [
  "pull up",
  "chin up",
  "inverted row",
  "band assisted pull up",
  "weighted pull up",
  "dead hang",
  "trx row"
 ],
 "Core": [
  "plank",
  "crunches",
  "sit up",
  "side plank",
  "hanging knee raise",
  "hanging leg raise",
  "ab wheel rollout",
  "reverse crunch",
  "dead bug",
  "russian twist"
 ],
 "Legs and back": [
  "glute bridge",
  "45 degree back extension",
  "single leg hip thrust",
  "single leg romanian deadlift",
  "single leg calf raise",
  "banded lateral walk",
  "heels elevated goblet squat"
 ],
 "Shoulders": [
  "band pull apart",
  "lateral raise with bands"
 ],
 "Carry and conditioning": [
  "farmer carry",
  "mountain climber",
  "burpee",
  "jump rope",
  "box jump",
  "outdoor run"
 ]
}
export const focus=new Map()
for(const [group,ids] of Object.entries(sections))for(const id of ids){
 validate(id)
 assert.ok(!focus.has(id)&&isSelectableGuideExercise(guideCatalogEntry(id)),id)
 assert.ok(searchExerciseGuide(id).includes(id),id)
 focus.set(id,group)
}
const extra=new Set(('neutral grip pull up|wide grip pull up|weighted chin up|scapular pull up|ring dip|diamond push up|close grip push up|decline push up|weighted push up|weighted crunch|weighted plank|decline sit up|bird dog|hollow body hold|v up|toes to bar|single leg glute bridge|clamshell|glute kickback|ball leg curl|back extension|tibialis raise|spanish squat|nordic hamstring curl|captain’s chair knee raise|band reverse fly|external rotation with band|hip extension with bands|shoulder press with bands|suitcase carry|battle ropes|jumping jack|high knees|outdoor cycling|muscle up|superman|stability ball rollout|reverse nordic curl|side leg raises|sissy squat|y raise').split('|'))
for(const id of extra)assert.ok(assigned.has(id)&&!focus.has(id),id)
export const blockers={
 'one arm chin up':'Towel assistance in the guide versus a free hand in the art.',
 'weighted bench dip':'Dumbbell versus plate across the lap.',
 'seated head harness neck resistance':'Base and headharness share one ID. Builder accepts only one entry per ID.',
 'band hip adductions':'Anchor side and inward versus outward travel need confirmation.',
 'captain’s chair knee raise':'Written instructions raise straight legs. Name and pictures use bent knees.',
 'weighted ball side bend':'Plate on a stability ball versus standing with an overhead ball.',
 'wind sprints':'Bar hang versus running.',
 'skating':'Roller skating versus lateral bounds.',
 'flutter kicks':'Prone on bench versus supine on floor.',
 'leg lift':'Standing support versus floor setup.',
 'seated leg tucks':'Bench versus mat support.',
 'close grip push up off of a dumbbell':'Vertical versus horizontal dumbbell.',
 'incline push up depth jump':'Box with two landing steps versus hands on bench.',
 'single leg high box squat':'Strap-supported step-up versus squat onto box.',
 'weighted squat':'Dip belt between benches versus floor setup.',
 'nordic hamstring curl':'Kneeling on a machine seat versus a floor restraint.'
}
const logged=new Set(['push up','crunches','pull up','chin up','sit up'])
const core=new Set([...read(new URL('../../js/domain/catalog.js',import.meta.url),'utf8').split('const LIST = {')[1].split('};')[0].matchAll(/"([^"]+)"/g)].map(m=>exerciseId(m[1])))
const curated=new Set(CURATED_EXERCISES.map(e=>exerciseId(e.name)))
const defaults=new Set(POPULAR_EXERCISES.map(exerciseId))
const groupById=id=>movementFor(id)?.name||assigned.get(id).name
const selectedMovement=new Set([...focus.keys()].map(groupById))
export const priorities=Array.from(assigned,([id,r])=>{
 const pick=focus.has(id),block=blockers[id]
 const tier=pick?'1 Essential':extra.has(id)?'2 Reserve':'3 Park'
 const reason=logged.has(id)?'Among Everfit’s five most logged bodyweight categories':pick?({
 'Push':'Press or triceps work with a distinct support or load',
 'Pull':'Vertical or horizontal pull with a distinct grip, load or support',
 'Core':'Trunk strength or stability with clear setup and travel',
 'Legs and back':'Lower-body exercise with distinct loading or support',
 'Shoulders':'Portable shoulder work with a visible tension line',
 'Carry and conditioning':'Basic conditioning or loaded carry'
 })[focus.get(id)]:extra.has(id)?'Useful accessory or progression outside the first set':
 selectedMovement.has(groupById(id))?'Another version of a movement already represented':
 /stretch|smr|circles|mobility/.test(id)?'Specialized flexibility, warm-up or recovery work':
 /jump|throw|pass|sprint|bound|hop|cone|toss|slam|leap/.test(id)?'Sport drill or conditioning variation':
 /atlas|yoke|keg|car deadlift|axle|frame|wheel|log lift|tire/.test(id)?'Specialist event or equipment':'Lower priority for a general gym session'
 return {tier,id,name:r.name,group:focus.get(id)||groupById(id),reason,blocker:block||'',equipment:r.equipment,
 catalog:core.has(id)?'Base':curated.has(id)?'Curated':'Additional',popularDefault:defaults.has(id),
 setups:r.setups.length,selectable:isSelectableGuideExercise(guideCatalogEntry(id))}
}).sort((a,b)=>a.tier.localeCompare(b.tier)||[...focus.keys()].indexOf(a.id)-[...focus.keys()].indexOf(b.id)||a.name.localeCompare(b.name))
assert.equal(priorities.length,392)
for(const id in blockers)assert.ok(assigned.has(id)&&!focus.has(id),id)
export function saveList(complete=new Set()){
 const file=new URL('../comparisons/library/agent3-essentials/priorities.csv',import.meta.url)
 const q=v=>'"'+String(v).replaceAll('"','""')+'"'
 const data=priorities.map(r=>({...r,delivery:complete.has(r.id)?'Included':focus.has(r.id)?'In progress':'Excluded'}))
 write(file,'\ufeff'+[Object.keys(data[0]),...data.map(Object.values)].map(row=>row.map(q).join(',')).join('\r\n')+'\r\n')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 console.log(Object.fromEntries(Object.entries(Object.groupBy(priorities,p=>p.tier)).map(([k,v])=>[k,v.length])))
 console.log({primaryCatalog:priorities.filter(p=>focus.has(p.id)&&p.catalog==='Base').length,popularDefaults:priorities.filter(p=>p.popularDefault).length,flagged:Object.keys(blockers).length})
}

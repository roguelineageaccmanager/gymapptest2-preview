import {jobs,dir,json} from './models.mjs'
import {assumptions,references} from './presses.mjs'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const original=json('originals.json'),screen=json('screen.json'),phones=json('phones/checks.json'),qa=json('geometry.json')
const app=process.env.PREVIEW_ART_TREE||path.join(dir,'../../../../preview-art-2')
const base='https://www.strengthlog.com/'
const bar='https://www.technogym.com/en-INT/product/professional-bar-2200mm_BA10.html'
const pg04='https://www.technogym.com/en-US/product/adjustable-bench_PG04.html'
const moves=['deadlift','overhead-press','barbell-row','barbell-curl','dumbbell-incline-press','dumbbell-shoulder-press']
const findings=[
 ['The torso hides the far hand. Both plates start on the floor, with the elbows straight through the pull.','A 546 mm double overhand grip is modeled. Both disc radii are 225 mm.'],
 ['The bar crosses the face in projection at the start. The model clears the head throughout the press.','The old pictures and standing aliases show an upright press. The written guide instead describes sitting on a bench in a rack. Keep the standing study separate until the movement is reconciled.'],
 ['The far arm overlaps the torso. The grip detail uses the bottom position because the elbow hides the hand at the top.','The torso angle stays fixed as the bar moves toward the abdomen. The grip is 564 mm, palms down.'],
 ['The near plate partly overlaps the shoulder at the top. The detail shows the underhand grip from the other side.','The elbows stay fixed, with both hands 480 mm apart on a straight bar.'],
 ['The bench hides the far foot and much of the far arm at the bottom. The pictured order starts at lockout, while the guide describes pressing up first.'],
 ['The backrest partly hides the far arm and leg. The dumbbells meet above the head. This ID shares its original files with Seated Dumbbell Shoulder Press.']
]
const entries=[]
await mkdir(dir+'old',{recursive:true})
const seen=new Set()
for(const j of jobs){
 const o=original[j.id],s=screen[j.key],meta=j.model?json('renders/'+j.key+'/scene.json'):null
 const old={}
 for(const [role,r] of Object.entries(o.roles))if(r){
   assert.equal(j[role],r.src)
   const file='old/'+path.basename(r.src)
   if(!seen.has(file)){
     const b=await readFile(path.join(app,r.src))
     assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256)
     await writeFile(dir+file,b)
     seen.add(file)
   }
   old[role]=file
 }
 const guideIssue=[1,4].includes(j.i)||o.flags.includes('Check guide against original art')
 const shared=o.roles.thumbnail.consumers.length>1
 const crop=o.flags.some(x=>x.startsWith('Visible pixels'))
 const status=j.focus?'Study':j.model?'Draft':'Original'
 const flags=[...o.flags,...(s?.flags||[])]
 const notes=[...findings[j.i]||[],...o.notes]
 const refs=j.focus?[base+moves[j.i]+'/',...(j.i<4?[bar]:references[j.id])]:j.model?[...(j.equipment==='barbell'?[bar]:[]),...(j.c?.sit||j.c?.angle?[pg04]:[])]:[]
 const geometry=j.i<4?'2.2 m Olympic bar, 29 mm shaft':j.i<6?'PG04 adjustable bench, '+(j.i===4?'30°':'85°'):'Frozen '+j.family+' pose'
 const item={key:j.key,exercise_id:j.id,attachment:j.attachment,position:j.position,name:j.stored_label,equipment:j.equipment,basePriority:j.base_priority,status,old,frameType:o.frameType,guideIssue,shared,crop,flags,notes,model:j.model?geometry:null,assumptions:assumptions[j.id]||findings[j.i]?.slice(1)||[],references:refs,scene:meta?'renders/'+j.key+'/scene.json':null,detail:meta?.detail.label||null,thumb:meta?.thumb,qa:qa[j.key]||null,screen:s||null,phones:phones.results.filter(x=>x.guideKey===j.key).map(p=>({width:p.width,palette:p.palette,clear:p.clear,outlines:p.outlines,guide:p.guide.file,plan:p.plan.file}))}
 if(!j.model&&notes.length===0)notes.push('Original pair retained. A new pose and contact model are still needed.')
 entries.push(item)
}
await writeFile(dir+'review-data.js','window.exercises='+JSON.stringify(entries)+';\n')
console.log(entries.length,'rows',seen.size,'local originals',entries.filter(e=>e.guideIssue).length,'guide comparisons')


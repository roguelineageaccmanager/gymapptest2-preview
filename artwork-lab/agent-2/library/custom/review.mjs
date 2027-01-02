import {queue,dir} from './draft.mjs'
import {json,hash} from './render.mjs'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {references} from './supports.mjs'
const phone=await json('phones/checks.json'),original=await json('../originals.json'),assigned=await json('../assignment.json')
const guide='https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/'+phone.head+'/js/domain/exercise-guide-data.js'
const extra={
6:'https://www.coachweb.com/core-exercises/212/how-to-do-the-dumbbell-woodchop',
9:'https://www.harvardhealth.org/exercise-and-fitness/try-this-bear-crawl',
11:'https://www.coachweb.com/exercises/lose-weight/1716/bicycle-crunches',
14:'https://www.puregym.com/exercises/plyometrics/burpees/burpee-broad-jump/',
28:'https://www.jefit.com/exercises/1314/dragon-flag',
82:'https://uk.physitrack.com/home-exercise-video/reverse-nordic-curl',
98:'https://sweat.com/exercises/side-plank-hip-lift',
103:'https://na.physitrack.com/home-exercise-video/kneeling-exercise-ball-roll-out',
108:'https://www.nuffieldhealth.com/article/how-to-kettlebell-turkish-get-up',
118:'https://us.physitrack.com/home-exercise-video/clam-shells'
}
const flagged=[2,3,4,7,8,12,17,18,19,20,23,24,33,38,39,46,57,58,59,61,73,80,83,85,107,109,111,120,122]
const names={implements:'Portable equipment',supports:'Ball and roller studies',mobility:'Mobility',floorwork:'Floor and strength'}
const records=[],inputs=[]
await mkdir(dir+'old',{recursive:true})
for(const j of queue){
 const {id,n,key}=j
 const scene='renders/'+key+'/scene.json',s=await json(scene),o=original[id],old={}
 const row=assigned.find(r=>r.exercise_id===id)
 assert.deepEqual([s.id,s.n,row.attachment,row.position,row.action],[id,n,'','','REVIEW'])
 assert(!j.steps.length?extra[n]:true)
 for(const [role,r] of Object.entries(o.roles))if(r){
   assert.equal(r.src,row[role])
   const save='old/'+path.basename(r.src),data=await readFile(dir+'../'+save)
   assert.equal(hash(data),r.sha256)
   await writeFile(dir+save,data)
   old[role]=save
 }
 const phones=phone.results.filter(p=>p.guideKey===key).map(p=>({width:p.width,palette:p.palette,clear:p.clear,outlines:p.outlines,guide:p.guide.file,plan:p.plan.file}))
 const guideIssue=o.flags.includes('Check guide against original art')||n===117
 const obscured=flagged.includes(n)
 const notes=[s.notes]
 if(n===12)notes.push('The forearm masks part of the upper arm from above. Its support is visible in the full view.')
 if(n===3)notes.push('The forearm crosses the roller in the full view. The isolated detail retains the hands and shin.')
 if([17,18,19,38,58].includes(n))notes.push('The torso partly hides the hands. The detail isolates the contact at the same angle.')
 if([73,80,83,122].includes(n))notes.push('The body hides the top of the support from above. Check the full view for placement.')
 if(guideIssue&&j.notes.length)notes.push('Earlier illustration. '+j.notes.join(' '))
 const refs=new Set([guide])
 if(s.family==='supports'&&![3,31,62].includes(n))for(const url of references(n))refs.add(url)
 if(extra[n])refs.add(extra[n])
 if([53,113].includes(n))refs.add('https://eleiko.com/en-ca/equipment/plates/weightlifting/3085440-20-eleiko-iwf-weightlifting-training-plate-20-kg')
 if(n===53)refs.add('https://www.roguefitness.com/log-bar')
 if([53,113].includes(n))notes.push('Illustration only. Each plate is 450 mm across and 50 mm thick. Saved loads are unchanged.')
 records.push({n,exercise_id:id,key,name:j.name,attachment:'',position:'',status:'Custom study',family:s.family,model:n===31?'Foot roller':names[s.family],equipment:j.equipment||'Bodyweight',frameType:o.frameType,checked:s.family==='implements'?'Two endpoints checked':'Five sampled poses checked',notes,previous:guideIssue?[]:j.notes,scene,old,stepCount:j.steps.length,guideIssue,obscured,crop:o.flags.some(v=>v.includes('touch the edge')),flags:o.flags,shared:Object.values(o.roles).some(r=>r?.consumers.length>1),fit:s.fit.map(x=>queue[x-1].name),detail:s.detail.label,detailGroups:s.detail.groups,thumb:s.thumb,phones,references:[...refs]})
 inputs.push({n,id,roles:o.roles})
}
await writeFile(dir+'originals.json',JSON.stringify(inputs,null,2))
await writeFile(dir+'review-data.js','window.exercises='+JSON.stringify(records)+';\n')
console.log(records.length,'entries',records.filter(r=>r.guideIssue).length,'guide flags',records.filter(r=>r.obscured).length,'camera notes')


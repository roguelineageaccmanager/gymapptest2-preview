// Final audit and scoped handoff. No imports of library/index or shared generators.
import {readFileSync as read, writeFileSync as write, readdirSync as ls, existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {studyCamera} from '../studies/build.mjs'
import {getExerciseGuide} from '../../js/domain/exercise-guide-data.js'
import {assigned,assignmentHash,preflight,slug,key,unique,validate} from './agent3-guard.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const sha=data=>createHash('sha256').update(data).digest('hex')
const json=f=>JSON.parse(read(join(root,f)))
const dump=(f,x)=>write(join(root,f),JSON.stringify(x,null,2)+'\n')
const base='5d4e39972eea96ed6ef9597711c43773b9befb84'
assert.equal(process.versions.node.split('.')[0],'24')
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),base)
const refs=json('references/provenance.json')
const proof=json('comparisons/library/agent3-pilot/reference.json')
assert.equal(proof.original,proof.reproduction)
assert.equal(proof.unequalChannels,0)
assert.equal(proof.sheet,proof.rgb)
assert.equal(proof.original,sha(read(join(root,'exports/overhand-start.webp'))))
const indexDir='comparisons/library/agent3-pilot/'
const exportRoot='exports/library/'
const families=ls(join(root,exportRoot)).filter(n=>n.startsWith('agent3-')).sort()
const batches=await preflight(families)
assert.equal(families.length,ls(join(root,'comparisons/library')).filter(n=>n.startsWith('agent3-')).length)
const keys=new Set(),paths=new Set(),records=[],done=new Map(),reports=[]
const reviews={
 'single arm dead hang':'The written guide calls for light foot support. A step is shown in both frames of this hold. The old artwork leaves both feet free.',
 'weighted chin up':'Belt and plate configuration comes from the shipped pair. The guide contains no written steps.',
 'v bar pullup':'The V attachment follows the guide and legacy pair. Its dimensions are illustrative. No model-specific accessory fit is asserted.',
 'neutral grip pull up':'The assigned pair establishes parallel handles. Their exact PG10 mounting is unverified. Confirm before integration.',
 'push up':'Standard width follows the stock pose. The guide gives a wide spacing cue which coincides with Wide Push-Up.',
 'dead bug':'Leg extension follows the written guide with vertical arms. Old art also moves the opposite arm.',
 'single leg glute bridge':'Use the bent knee in the guide. Legacy art raises a straight leg.',
 'plank':'A static forearm hold is shown twice. The original setup panel had the knees down.',
 'hanging leg raise':'Far shoe projects over a rack runner in the start. Sampled model clears the floor.',
 'mixed grip chin':'Wrist orientation reads most clearly in the full-size view.',
 'gironda sternum chins':'The upper body covers part of one grip at the finish.',
 'lateral raise with bands':'At 48 px the starting band is faint beside the legs, particularly on Dark.'
}
const unresolved={
 'one arm chin up':'Written guide requires a towel around the bar. Shipped art shows the free hand extended toward the upright. Confirm towel or unassisted setup.',
 'weighted bench dip':'The guide calls for a dumbbell across the lap. The shipped pair shows a plate instead. Confirm load before drawing.',
 'seated head harness neck resistance':'Base and headharness attachment must stay together. The library builder keys by ID and rejects two records. Request variant handling from Agent 1.',
 'band hip adductions':'Guide describes moving the right leg outward against a left anchor. Shipped pair and title indicate inward adduction. Confirm anchor side and direction.',
 'captain’s chair knee raise':'Title and pictures show bent knees. Written instructions specify straight legs. Confirm intended motion on forearm supports.',
 'weighted ball side bend':'Guide describes a side-lying plate and stability ball. Current pictures show a standing overhead ball. Confirm equipment and posture.'
}
function station(family,id,checkpoint){
 let models=[]
 if(family==='agent3-pg05')models=['PG05']
 if(family==='agent3-hang'||family==='agent3-rack'||id==='hanging knee raise')models=['PG10']
 if(family==='agent3-bands'&&['band reverse fly','hip flexion with band','hip extension with bands','internal rotation with band','external rotation with band'].includes(id))models=['PG10']
 if(id==='incline push up'||family==='agent3-bench')models=['PG04']
 if(family==='agent3-dips')return [{model:'PA11',source:'https://www.technogym.com/en-RO/product/leg-raise-dip_PA11.html',role:'Dip station geometry reference'}]
 return models.map(m=>{
   const {model,source,photo}=refs.find(r=>r.model===m)
   return {model,source,photo,...(m==='PG10'&&family!=='agent3-bands'?{barReference:'https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=F86AEAE5-E141-4282-8645-1EFED4C844F4#page=148'}:{}),role:id==='45 degree back extension'?'assigned station':family==='agent3-bands'?'anchoring post design':'illustrative apparatus reference'}
 })
}
for(const {family,entries,scene} of batches){
 const dir='comparisons/library/'+family+'/',prefix=exportRoot+family+'/'
 const index=json(dir+'index.json'),phone=json(dir+'phone.json'),motion=json(dir+'motion.json'),cp=json(dir+'checkpoint.json')
 assert.equal(index.family,family)
 assert.equal(cp.family,family)
 assert.ok(cp.checked)
 assert.equal(cp.assignmentHash,assignmentHash)
 if(cp.ids)assert.deepEqual(cp.ids,entries.map(e=>e.id))
 assert.equal(cp.testedStates,entries.length*18)
 assert.deepEqual(index.errors,[])
 assert.deepEqual(phone.errors,[])
 assert.equal(phone.assignmentHash,assignmentHash)
 assert.equal(motion.assignmentHash,assignmentHash)
 for(const obj of [index,phone,motion])assert.deepEqual(obj.records.map(r=>r.id),entries.map(e=>e.id))
 const source='library/'+family+'.mjs',sourceHash=sha(read(join(root,source)))
 if(cp.sourceSha256)assert.equal(cp.sourceSha256,sourceHash)
 const expected=[]
 for(const [i,r] of index.records.entries()){
    const e=entries[i],id=r.id,att=r.attachment??null,pos=r.position??null
    const row=validate(id,att,pos)
    unique(keys,key(id,att,pos))
    assert.ok(!done.has(id))
    done.set(id,family)
    assert.equal(r.base,prefix+slug(id))
    assert.equal(r.variant,slug(id))
    assert.equal(r.files.length,3)
    const cam=studyCamera(e.view,[scene(e,0),scene(e,1)])
    assert.deepEqual(r.framing,[cam.cx,cam.cy,cam.size])
    assert.deepEqual(r.view,e.view)
    const travel=motion.records[i],screens=phone.records[i]
    assert.equal(travel.samples,17)
    assert.equal(travel.contacts.length,17)
    assert.ok(travel.smallestMargin>=2)
    assert.ok(travel.framing.every((x,j)=>Math.abs(x-r.framing[j])<.00001))
    assert.equal(screens.states.length,18)
    assert.deepEqual(screens.shipped,row.setups[0].shipped)
    for(const theme of ['Light','Dark','Glass'])for(const width of [320,360,375,390,412,430]){
      assert.ok(screens.states.some(s=>s.width===width&&s.theme===theme&&s.thumb===48&&s.contained&&!s.overflow))
    }
    const files=[]
    for(const [j,role] of ['start','finish','thumb'].entries()){
      const f=r.files[j],px=j===2?160:480
      assert.equal(f.asset,r.base+'-'+role+'.webp')
      assert.equal(f.px,px)
      unique(paths,f.asset.toLowerCase())
      expected.push(f.asset.slice(prefix.length))
      const bytes=read(join(root,f.asset))
      assert.equal(sha(bytes),f.sha256)
      assert.equal(screens.sha256[j],f.sha256)
      assert.equal(bytes.toString('ascii',12,16),'VP8L')
      const {data,info}=await sharp(bytes).raw().toBuffer({resolveWithObject:true})
      assert.deepEqual([info.width,info.height,info.channels],[px,px,4])
      let edge=px,opaque=0,partial=0,clear=0
      for(let k=3;k<data.length;k+=4){
        if(!data[k]){clear++;continue}
        const p=(k-3)/4,x=p%px,y=Math.floor(p/px)
        edge=Math.min(edge,x,y,px-1-x,px-1-y)
        if(data[k]===255)opaque++;else partial++
      }
      assert.equal(edge,f.border)
      assert.ok(edge>=2&&clear>0&&opaque>0&&partial>0,'pixel check '+f.asset)
      files.push({role,path:f.asset,px,sha256:f.sha256,bytes:bytes.length,edge,opaque,partial,clear})
    }
    assert.equal(files[0].sha256===files[1].sha256,!!e.still)
    const g=getExerciseGuide(id)
    assert.equal(g.id,id)
    records.push({id,attachment:att,position:pos,name:row.name,equipment:row.equipment,stations:row.stations,family,
     source:{module:source,sha256:sourceHash,reference:{guide:'js/domain/exercise-guide-data.js',lookup:id,writtenSteps:g.steps.length,
       original:row.setups[0].shipped,technogym:station(family,id,cp)}},
     contacts:e.support,view:r.view,framing:r.framing,still:!!e.still,files,
     review:{status:reviews[id]?'inspected-with-note':'inspected',decision:'Awaiting Agent 1',note:reviews[id]??null,
      checkpoint:dir+'checkpoint.json',sheet:dir+'sheet.png',motion:dir+'motion.json',phone:dir+'phone.json',
      phoneSheet:dir+phone.sheets[Math.floor(i/6)]}})
 }
 assert.deepEqual(ls(join(root,prefix)).sort(),expected.sort())
 for(const n of ['motion.png','sheet.png',...phone.sheets])assert.ok(existsSync(join(root,dir+n)))
 const part=records.filter(r=>r.family===family)
 dump(dir+'manifest.json',{family,base,assignmentHash,records:part})
 reports.push({family,ids:part.length,files:expected.length,states:part.length*18,sampledPoses:part.length*17})
}
const queue=[],all=new Set(),mismatches=[]
for(const [id,r] of assigned){
 for(const s of r.setups){
   unique(all,key(id,s.attachment,s.position))
   try{validate(id,s.attachment,s.position)}catch(err){mismatches.push({id,reason:err.message})}
 }
 queue.push({id,name:r.name,equipment:r.equipment,setups:r.setups.map(({attachment,position})=>({attachment,position})),
   state:done.has(id)?'reviewed-candidate':unresolved[id]?'blocked':'pending',family:done.get(id)??null,reason:unresolved[id]??null})
}
assert.equal(all.size,393)
assert.equal(queue.length,392)
for(const k of keys)assert.ok(all.has(k))
assert.throws(()=>validate('pendulum squat'))
assert.throws(()=>validate('lat pulldown'))
assert.throws(()=>validate('glute bridge','bar'))
assert.throws(()=>unique(new Set(keys),[...keys][0]))
assert.throws(()=>unique(new Set(paths),[...paths][0]))
const totals={assigned:393,excluded:1,active:392,activeSetups:all.size,reviewed:records.length,remaining:392-records.length,
 blocked:queue.filter(r=>r.state==='blocked').length,files:paths.size,keys:keys.size,states:keys.size*18,sampledPoses:keys.size*17}
dump(indexDir+'handoff.json',{base,node:process.version,assignmentHash,pathsRelativeTo:'artwork-lab',totals,families:reports,records})
dump(indexDir+'queue.json',{base,assignmentHash,excluded:[{id:'pendulum squat',owner:'1'}],totals,mismatches,queue})
dump(indexDir+'tests.json',{base,node:process.version,assignmentHash,reference:proof,totals,families:reports,mismatches,
 passed:['Original assignment digest, ownership, setup keys and shipped path match','Negative tests reject excluded, foreign and wrong attachment records and duplicate keys and paths','Recomputed paired camera fit','17 samples per record and common motion framing','Six widths in each of Light, Dark and Glass with a 48 px preview','VP8L lossless format, dimensions, transparency, opaque pixels, antialias pixels and clear borders','SHA-256 agreement with renderer, phone report and actual bytes','No unmatched exports in Agent 3 folders']})
console.log(totals,mismatches)

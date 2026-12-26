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

import {mkdirSync} from 'node:fs'
import {focus,priorities,saveList,blockers} from './agent3-priority.mjs'
const indexDir='comparisons/library/agent3-essentials/'
mkdirSync(join(root,indexDir),{recursive:true})
const exportRoot='exports/library/'
const families=ls(join(root,exportRoot)).filter(n=>n.startsWith('agent3-')).sort()
const allbatches=await preflight(families),everyKey=new Set(),everyPath=new Set()
for(const {family,entries} of allbatches){
 const a=json('comparisons/library/'+family+'/index.json')
 assert.deepEqual(a.records.map(r=>r.id),entries.map(r=>r.id),family)
 const expected=[]
 for(const r of a.records){
  validate(r.id,r.attachment,r.position)
  unique(everyKey,key(r.id,r.attachment,r.position))
  assert.equal(r.files.length,3)
  for(const [j,f] of r.files.entries()){
   assert.equal(f.asset,exportRoot+family+'/'+slug(r.id)+'-'+['start','finish','thumb'][j]+'.webp')
   unique(everyPath,f.asset.toLowerCase())
   expected.push(f.asset.split('/').pop())
   assert.equal(sha(read(join(root,f.asset))),f.sha256)
  }
 }
 assert.deepEqual(ls(join(root,exportRoot,family)).sort(),expected.sort())
}
const batches=allbatches.filter(b=>b.entries.some(e=>focus.has(e.id)))
const photos=new Map(),progress=new Map(),byId=new Map()
const keys=new Set(),paths=new Set(),records=[],done=new Map(),reports=[]
const reviews={
 'single leg hip thrust':'The torso hides the far hand. Both forearms and the upper back remain on the flat bench.',
 'single leg romanian deadlift':'The shipped pair specifies a straight barbell. The nearer forearm partly overlaps the shin at the finish.',
 'burpee':'The tall jump and low plank use the same framing. The intermediate tuck is visible on the motion sheet.',
 'jump rope':'The rope is faint on Dark at 48 px. The overhead and underfoot phases follow the supplied pair.',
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
function station(family,id,checkpoint){
 let models=[]
 if(id==='box jump')return [{model:'A0001693',source:'https://www.technogym.com/en-US/product/multi-sided-plyo-box_A0001693.html',role:'padded box design'}]
 if(id==='single leg calf raise'||family==='agent3-straps')models=['PG10']
 if(family==='agent3-thrust')models=['PG04']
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
    if(!focus.has(id))continue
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

    const fn=slug(id)
    const page='groups-'+String(Math.floor([...focus.keys()].indexOf(id)/5)+1).padStart(2,'0')
    const batchDir=indexDir+family+'/'
    mkdirSync(join(root,batchDir),{recursive:true})
    records.push({id,attachment:att,position:pos,name:row.name,equipment:row.equipment,stations:row.stations,family,group:focus.get(id),
      source:{module:source,sha256:sourceHash,reference:{guide:'js/domain/exercise-guide-data.js',lookup:id,writtenSteps:g.steps.length,
        original:row.setups[0].shipped,technogym:station(family,id,cp)}},
      contacts:e.support,view:r.view,framing:r.framing,still:!!e.still,files,
      review:{status:reviews[id]?'inspected-with-note':'inspected',note:reviews[id]??null,
       checkpoint:batchDir+'checkpoint.json',sheet:indexDir+page+'.png',evidence:batchDir+'checks.json',phoneSheet:indexDir+page+'-phones.png'}})
    const file=join(root,dir,phone.sheets[Math.floor(i/6)])
    const {width:w}=await sharp(file).metadata()
    const {data,info}=await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true})
    const heads=[]
    for(let j=0;j<info.height;j++){
      const n=j*w*3
      if(data[n]===19&&data[n+1]===59&&data[n+2]===59&&(!heads.length||j-heads.at(-1)>36))heads.push(j)
    }
    assert.equal(heads.length,Math.min(6,entries.length-6*Math.floor(i/6)),file)
    const top=heads[i%6],height=(heads[i%6+1]??info.height)-top
    photos.set(id,{input:await sharp(file).extract({left:0,top,width:w,height}).png().toBuffer(),height})
    progress.set(id,await sharp(join(root,dir,'motion.png')).extract({left:0,top:i*238,width:1170,height:238}).png().toBuffer())
    byId.set(id,{id,motion:travel,phone:screens})
 }
 const part=records.filter(r=>r.family===family)
 const batchDir=indexDir+family+'/'
 dump(batchDir+'checks.json',{family,assignmentHash,base,records:part.map(r=>byId.get(r.id))})
 dump(batchDir+'checkpoint.json',{family,assignmentHash,base,source,sourceHash,checked:true,ids:part.map(r=>r.id),
   scope:'Selected exercises only',samplesPerId:17,testedStates:part.length*18,
   review:'Reviewed full pairs, travel, 48 px and Light, Dark and Glass phone proofs.',details:part.map(r=>({id:r.id,...r.review})),resume:'Completed. Recheck with agent3-check.mjs after restoring this package on the pinned lab.'})
 reports.push({family,ids:part.length,files:expected.length,states:part.length*18,sampledPoses:part.length*17})
}
const order=[...focus.keys()]
records.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))
assert.deepEqual(records.map(r=>r.id),order)
const all=new Set(),mismatches=[]
for(const [id,r] of assigned)for(const s of r.setups){
 unique(all,key(id,s.attachment,s.position))
 try{validate(id,s.attachment,s.position)}catch(err){mismatches.push({id,reason:err.message})}
}
assert.equal(all.size,393)
for(const k of everyKey)assert.ok(all.has(k))
assert.throws(()=>validate('pendulum squat'))
assert.throws(()=>validate('lat pulldown'))
assert.throws(()=>validate('glute bridge','bar'))
assert.throws(()=>unique(new Set(keys),[...keys][0]))
assert.throws(()=>unique(new Set(paths),[...paths][0]))

const totals={assigned:393,excluded:1,active:392,activeSetups:all.size,reviewed:records.length,withheld:392-records.length,
 reserve:priorities.filter(r=>r.tier.startsWith('2')).length,parked:priorities.filter(r=>r.tier.startsWith('3')).length,flags:Object.keys(blockers).length,
 files:paths.size,keys:keys.size,states:keys.size*18,sampledPoses:keys.size*17}
for(let j=0;j<records.length;j+=5){
 const group=records.slice(j,j+5),mob=[],contact=[]
 let height=0
 for(const [k,r] of group.entries()){
   const p=photos.get(r.id)
   mob.push({input:p.input,top:height,left:0})
   height+=p.height
   const title=r.name.replaceAll('&','&amp;').replaceAll('<','&lt;')
   const caption='<svg xmlns="http://www.w3.org/2000/svg" width="1170" height="40"><rect width="100%" height="100%" fill="#123836"/><text x="18" y="27" fill="#ffffff" font-family="Arial" font-weight="bold" font-size="18">'+title+'</text></svg>'
   contact.push({input:Buffer.from(caption),left:0,top:k*278},{input:progress.get(r.id),left:0,top:k*278+40})
 }
 const combine=(width,height,tiles,path)=>sharp({create:{width,height,channels:3,background:'#f7f9fa'}}).composite(tiles).png().toFile(join(root,path))
 await combine(1157,height,mob,group[0].review.phoneSheet)
 await combine(1170,278*group.length,contact,group[0].review.sheet)
}
saveList(done)
dump(indexDir+'manifest.json',{base,node:process.version,assignmentHash,pathsRelativeTo:'artwork-lab',totals,families:reports,records})
dump(indexDir+'tests.json',{base,node:process.version,assignmentHash,reference:proof,totals,families:reports,mismatches,
 preflight:{scope:'All local exports including prior drafts. Only the selected IDs are distributed.',uniqueKeys:everyKey.size,uniquePaths:everyPath.size},
 passed:['Assignment digest, ownership, setup keys and shipped path match','Negative tests reject excluded, foreign and wrong attachment records and duplicate keys and paths','Recomputed paired camera fit','17 samples per record and common motion framing','Six widths in each of Light, Dark and Glass with a 48 px preview','VP8L lossless format, dimensions, transparency, opaque pixels, antialias pixels and clear borders','SHA-256 agreement with renderer, phone report and actual bytes']})
console.log(totals,mismatches)

// Run from the repository root after rendering and visual review.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {lab,hash,guard,rows,key,digest} from './agent2-gate.mjs'
import {getExerciseGuide,guideCatalogEntry,guideInstructionSource} from '../../js/domain/exercise-guide-data.js'
import {pairs} from '../renderer/model.mjs'
import {camera} from '../cameras/fit.mjs'
import {render} from '../renderer/ink.mjs'
const read=p=>fs.readFileSync(lab+p)
const json=p=>JSON.parse(read(p))
const root='comparisons/library/',dest=root+'agent2-handoff/'
fs.mkdirSync(lab+dest,{recursive:true})
const save=(name,data)=>fs.writeFileSync(lab+dest+name,JSON.stringify(data,null,2)+'\n')
const reference=async()=>{
 const group=pairs(),cam=camera('mid',group)
 const model=group.find(x=>x.pose.grip==='overhand'&&x.pose.t===0)
 const out=await render(model,cam,1536,'ink',false).resize({width:480,kernel:sharp.kernel.lanczos3}).webp({lossless:true,effort:3}).toBuffer()
 assert.equal(hash(out),'a08577be8de6bf7ee4499a51a9c67f6672ed37f09b8afcb2422066713a390934')
 assert(out.equals(read('exports/overhand-start.webp')))
 return {asset:'exports/overhand-start.webp',sha256:hash(out),byteMatch:true}
}
const baseline=await reference()
const expected=new Set(rows.flatMap(r=>r.setups.map(s=>key({...s,id:r.id}))))
const results=[],seen=new Set(),assets=new Set(),unique=new Set(),pairsSeen=new Set(),counts={}
const models={
 PG04:'https://www.technogym.com/en-US/product/adjustable-bench_PG04.html',
 PG06:'https://www.technogym.com/en-US/product/scott-bench_PG06.html',
 PG10:'https://www.technogym.com/en-US/product/olympic-half-rack_PG10.html',
 PG14:'https://www.technogym.com/en-INT/product/flat-bench_PG14.html',
 PG23:'https://www.technogym.com/en-GB/product/olympic-decline-bench_PG23.html',
 DB:'https://www.technogym.com/en-US/product/dumbbell_A0001-UDB.html',
 KB:'https://www.technogym.com/en-INT/product/kettlebell_A000-KB.html',
 disc:'https://www.technogym.com/en-GB/product/urethane-plate_FD-UP.html',
 bar:'https://www.technogym.com/en-INT/category/barbells/'
}
function sources(i,r){
 const row=rows[i],id=row.id,guide=getExerciseGuide(id),entry=guideCatalogEntry(id)
 const ids=[{'kettlebells':'KB','dumbbell':'DB','weight plate':'disc','e-z curl bar':'bar','barbell':'bar'}[row.equipment]]
 for(const [code,which] of Object.entries({
  PG04:[6,9,17,25,40,41,166,66,67,106,111,151,152,157,169,193,196],
  PG06:[144,145,150,171,176,183,201,213],
  PG10:[57,62,133],PG23:[146],
  PG14:[13,14,18,20,42,43,44,45,47,49,50,64,65,99,100,102,103,104,110,129,130,131,132,133,167,172,195,197,200],
  disc:[188,208]
 }))if(which.includes(i))ids.push(code)
 return {catalogue:'docs/exercise-art/catalog.csv',assignmentRow:i,guide:guide.steps.length?'js/domain/exercise-guide-data.js#'+id:null,
  guideSource:guideInstructionSource(id)??(entry?.sourceId?'vendor/free-exercise-db.js#'+entry.sourceId:null),
  shippedReference:row.setups.find(s=>key({...s,id})===key(r)).shipped,
  equipmentInspiration:ids.map(x=>models[x]),additional:i===155?'https://www.roguefitness.com/sb-1-rogue-safety-squat-bar':i===147?'https://mail.catalystathletics.com/exercise/87/Push-Press/':null}
}
function notes(i,r){
 const n=[]
 if(i===128)n.push('Standing per shipped art. The legacy instructions describe a seated lift. Keep seated barbell press distinct.')
 if(i===199&&r.position)n.push('Stock shallow viewport crops the selector. Use square lab preview for review.')
 if([87,88].includes(i))n.push('Second frame shows the distinguishing transition before standing.')
 if([73,79,97].includes(i))n.push('Receiving hand can overlap the nearer leg at thumbnail scale.')
 if([53,129,130,131,132,154,160,161,162,163,164,165,192,194,209,210].includes(i))n.push('Check fine hand and wrist motion at full size.')
 if([57,62,133].includes(i))n.push('Tall frame reduces figure size in the thumbnail.')
 if(i===135)n.push('Static timed hold. Identical poses intentional.')
 if([21,208].includes(i))n.push('Unusual equipment label retained from assignment. See guide steps.')
 if([123,126].includes(i))n.push('Deliberate release between the handle pull and open palm catch.')
 return n
}
const families=fs.readdirSync(lab+root).filter(s=>s.startsWith('agent2-')&&s!=='agent2-handoff').sort()
let geometry=0,phoneChecks=0,minBorder=480,transparent=0
for(const family of families){
 assert.match(family,/^agent2-[a-z0-9-]+$/)
 const base=root+family+'/',index=read(base+'index.json')
 const {entries}=await import('./'+family+'.mjs')
 const db=JSON.parse(index),motion=json(base+'motion.json'),phone=json(base+'phone.json')
 assert.deepEqual(db.errors,[]);assert.equal(db.family,family)
 assert.equal(hash(index),motion.indexSha256,family+' motion stale')
 assert.equal(hash(index),phone.indexSha256,family+' phone stale')
 assert.equal(motion.samples,17);assert.deepEqual(motion.failures,[])
 assert.equal(motion.results.length,entries.length)
 assert.equal(phone.records,entries.length);assert.equal(phone.tests.length,24)
 assert.equal(new Set(phone.tests.map(x=>x.width+'/'+x.palette)).size,24)
 assert(phone.tests.every(t=>!t.bad&&!t.overflow&&t.canvases===db.records.reduce((n,r)=>n+r.files.length,0)))
 assert.equal(entries.length,db.records.length)
 guard(entries);guard(db.records)
 assert(read(base+'sheet.png').length&&read(base+'thumbs.png').length)
 geometry+=entries.length*motion.samples
 phoneChecks+=phone.tests.length*entries.length
 counts[family]=entries.length
 for(const [j,r] of db.records.entries()){
   const k=key(r),i=rows.findIndex(x=>x.id===r.id)
   assert(expected.has(k)&&!seen.has(k),'Unexpected or duplicate '+k)
   seen.add(k)
   assert.equal(k,key(entries[j]));assert.equal(k,motion.results[j].key)
   assert.deepEqual(r.framing,motion.results[j].framing)
   assert.deepEqual(JSON.parse(JSON.stringify(entries[j].view)),r.view)
   const source='library/'+family+'.mjs'
   const roles=r.position?['start','finish','thumb','grip']:['start','finish','thumb']
   assert.equal(r.files.length,roles.length)
   const files={}
   for(const [idx,f] of r.files.entries()){
     const {asset,px,sha256,border}=f,role=roles[idx]
     assert(asset.startsWith('exports/library/'+family+'/')&&/^[a-z0-9-]+\.webp$/.test(asset.split('/').at(-1)))
     assert.equal(asset,r.base+'-'+role+'.webp');assert.equal(asset.split('/').length,4)
     assert(!assets.has(asset.toLowerCase()),'Duplicate path '+asset)
     assets.add(asset.toLowerCase())
     const data=read(asset)
     assert.equal(hash(data),sha256)
     const pipeline=sharp(data)
     const meta=await pipeline.metadata()
     assert.equal(meta.format,'webp');assert(meta.hasAlpha);assert.equal(meta.width,px);assert.equal(meta.height,px)
     assert.equal(px,[480,480,160,288][idx]);assert.equal(data.toString('ascii',12,16),'VP8L')
     const raw=await pipeline.raw().toBuffer(),pixelHash=hash(raw)
     assert.equal(raw.length,px*px*4)
     if(i!==135||role!=='finish')assert(!unique.has(pixelHash),'Repeated pixel data '+asset)
     unique.add(pixelHash)
     let margin=px,partial=0,solid=0,clear=0
     for(let p=0;p<px*px;p++){
       const alpha=raw[p*4+3]
       if(!alpha){clear++;continue}
       const y=Math.floor(p/px),x=p%px
       margin=Math.min(margin,y,x,px-1-y,px-1-x)
       if(alpha<255)partial++;else solid++
     }
     assert.equal(margin,border);assert(margin>=2&&partial>0&&solid>0&&clear>0)
     minBorder=Math.min(minBorder,margin);transparent++
     files[role]={path:'artwork-lab/'+asset,sha256,px,border}
   }
   assert.equal(files.start.sha256===files.finish.sha256,i===135)
   const pairHash=files.start.sha256+files.finish.sha256
   assert(!pairsSeen.has(pairHash));pairsSeen.add(pairHash)
   results.push({id:r.id,attachment:r.attachment??null,position:r.position??null,name:rows[i].name,equipment:rows[i].equipment,
     family,source:'artwork-lab/'+source,sourceSha256:hash(read(source)),reference:sources(i,r),
     framing:r.framing,view:r.view,detail:r.detail??null,files,
     review:{status:i===128?'check-source':r.position?'check-picker-crop':'candidate-reviewed',approval:'pending Agent 1',notes:notes(i,r)},
     checkpoint:'artwork-lab/'+base+'index.json'})
 }
}
const actual=fs.readdirSync(lab+'exports/library/').filter(x=>x.startsWith('agent2-')).flatMap(s=>fs.readdirSync(lab+'exports/library/'+s).map(x=>'exports/library/'+s+'/'+x))
assert.deepEqual(new Set(actual),assets);assert.deepEqual(seen,expected)
assert.equal(results.length,216);assert.equal(assets.size,650)
const grips=json(root+'agent2-tbar/grips.json')
assert.equal(grips.length,48);assert(grips.filter(x=>x.mode==='whole').every(x=>x.crops.every(c=>c.lost===0)))
const variants=results.filter(r=>r.position)
assert.deepEqual(variants[0].framing,variants[1].framing)
assert.deepEqual(variants[0].detail,variants[1].detail)
const common={baselineCommit:'5d4e39972eea96ed6ef9597711c43773b9befb84',assignmentSha256:digest}
save('manifest.json',{...common,records:results.sort((a,b)=>a.reference.assignmentRow-b.reference.assignmentRow)})
const report={...common,baseline,node:process.version,sharp:sharp.versions.sharp,ids:rows.length,records:results.length,uniquePaths:assets.size,
 uniquePixelBuffers:unique.size,staticPair:'plate pinch',alphaVerified:transparent,minEdgeClearPx:minBorder,geometrySamples:geometry,phoneChecks,
 selectorLayouts:grips.length,stockLayoutsWithCrop:grips.filter(x=>x.mode==='stock'&&x.crops.some(c=>c.lost)).length,
 squareLayoutsWithCrop:0,perFamily:counts}
save('tests.json',report)
console.log(report)

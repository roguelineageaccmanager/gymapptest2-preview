/* global process, console, URL */
import assert from 'node:assert/strict'
import {readFile,readdir,realpath} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {roster,checkBatch,checkConsumers} from './ownership.mjs'
const lab=fileURLToPath(new URL('../',import.meta.url))
const [dir,...bundles]=process.argv.slice(2)
const r=await roster(dir)
const data=JSON.parse(await readFile(path.join(lab,'comparisons/library/catalog.json')))
async function enumerate(p){
 const values=await Promise.all((await readdir(path.join(lab,p),{withFileTypes:true})).map(d=>d.isDirectory()?enumerate(p+'/'+d.name):p+'/'+d.name))
 return values.flat()
}
const occupied=(await Promise.all(['exports','prototypes'].map(enumerate))).flat().filter(p=>/\.webp$/i.test(p))
const existing=data.inventory.flatMap(e=>e.setups.filter(s=>s.candidate).map(s=>({id:e.id,...s})))
async function reviewBundle(bundle){
 // Read only. Incoming files are untrusted bytes. Never import or execute a sender's scripts.
 const root=await realpath(path.dirname(bundle))
 const {agent,entries}=JSON.parse((await readFile(bundle,'utf8')).replace(/^\uFEFF/,''))
 assert.ok(['2','3'].includes(agent)&&Array.isArray(entries)&&entries.length)
 const accepted=checkBatch(r,agent,entries,existing,occupied)
 const checked=new Set()
 for(const e of entries){
   const roles=new Set()
   for(const {asset,sha256} of e.files){
     const f=await realpath(path.join(root,asset))
     assert.ok(!path.relative(root,f).startsWith('..')&&!path.isAbsolute(path.relative(root,f)))
     const role=asset.match(/-(start|finish|thumb|detail)\.webp$/)?.[1]
     assert.ok(role,'Unknown role '+asset)
     if(asset.startsWith('exports/')){
       assert.ok(!roles.has(role),'Duplicate role '+role+' '+e.id)
       roles.add(role)
     }
     if(checked.has(asset))continue
     const buf=await readFile(f)
     assert.equal(createHash('sha256').update(buf).digest('hex'),sha256,asset)
     const img=sharp(buf),meta=await img.metadata()
     assert.ok(meta.format==='webp'&&meta.hasAlpha&&meta.height===meta.width&&meta.channels===4&&(meta.pages??1)===1,'Invalid frame '+asset)
     const {data:raw,info}=await img.raw().toBuffer({resolveWithObject:true})
     const n=info.width
     let partial=0,ink=0
     for(let j=0;j<n*n;j++){
       const a=raw[4*j+3]
       if(!a)continue
       assert.ok(j>=n&&j<n*(n-1)&&j%n>0&&j%n<n-1,'Clipping '+asset)
       if(a<255)partial++
       ink++
     }
     assert.ok(ink>n*n*.008&&partial>0,'Missing ink or transparency '+asset)
     checked.add(asset)
   }
   for(const role of ['start','finish','thumb'])assert.ok(roles.has(role),'Missing '+role+' '+e.id)
 }
 existing.push(...entries)
 occupied.push(...checked)
 return {agent,setups:accepted.length,images:checked.size}
}
if(bundles.length){
 // Each successful check reserves its IDs and paths for subsequent bundles.
 const results=[]
 for(const file of bundles)results.push(await reviewBundle(file))
 console.log('Read-only preflight passed',results)
}else{
 const make=(agent,n=0)=>{
   const {id,attachment,position}=[...r.assignments.values()].filter(s=>s.owner===agent)[n]
   const files=['start','finish','thumb'].map(role=>({asset:'exports/test-'+agent+'/demo-'+role+'.webp',sha256:'f'.repeat(64)}))
   return {id,attachment,position,files}
 }
 for(const agent of ['2','3']){
   const a=make(agent),b=make(agent,1)
   const check=(...args)=>checkBatch(r,agent,args,existing,occupied)
   assert.equal(check(a).length,1)
   assert.throws(()=>check({...a,id:'pendulum squat'}),/Out of scope/)
   assert.throws(()=>check({...a,id:'plate loaded pendulum squat'}),/Out of scope/)
   assert.throws(()=>check({...a,position:'made-up'}),/Out of scope/)
   assert.throws(()=>check(a,a),/Duplicate exercise/)
   assert.throws(()=>check(a,b),/Conflicting output/)
   assert.throws(()=>check({...a,files:a.files.map(f=>({...f,asset:occupied[0]}))}),/Conflicting output/)
   assert.throws(()=>check({...a,files:a.files.map(f=>({...f,asset:'exports/../unsafe.webp'}))}),/Invalid/)
   assert.equal(check({...a,alias:'same'},{...b,alias:'same'}).length,2)
   assert.throws(()=>check({...a,alias:'same'},{...b,alias:'same',files:b.files.map(f=>({...f,sha256:'e'.repeat(64)}))}),/Conflicting output/)
 }
 const first=make('2'),other=make('3')
 assert.throws(()=>checkBatch(r,'2',[first],[first],occupied),/Duplicate exercise/)
 assert.throws(()=>checkBatch(r,'3',[{...other,files:first.files}],existing,first.files.map(f=>f.asset.toUpperCase().replace('EXPORTS/','exports/').replace('.WEBP','.webp'))),/Conflicting output/)
 const supplement=JSON.parse(await readFile(path.join(lab,'coordination/agent-2-presses.json')))
 for(const row of supplement.rows)for(const slot of row.setups){
   const test={...make('2'),id:row.id,attachment:slot.attachment,position:slot.position}
   assert.equal(checkBatch(r,'1',[test],[],occupied).length,1)
   for(const agent of ['2','3'])assert.throws(()=>checkBatch(r,agent,[test]),/Out of scope/)
 }
 for(const [file,keys] of r.consumers){
   const group=keys.map(k=>({...r.assignments.get(k),sha256:'f'.repeat(64)}))
   checkConsumers(r,file,group)
   assert.throws(()=>checkConsumers(r,file,group.slice(1)),/Every consumer/)
   if(group.length>1){
     group[0].sha256='e'.repeat(64)
     assert.throws(()=>checkConsumers(r,file,group),/diverge/)
   }
 }
 console.log('Ownership, exception, duplicate, reserved paths, alias, digest and consumer checks passed for',r.consumers.size,'old paths')
}

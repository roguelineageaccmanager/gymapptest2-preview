/* global URL,console */
import {existsSync} from 'node:fs'
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import '../studies/coverage.mjs'
const local=p=>new URL('../'+p,import.meta.url)
const json=async p=>JSON.parse(await readFile(local(p),'utf8'))
const {counts,source,unmapped,inventory}=await json('.cache/coverage.json')
const digest=d=>createHash('sha256').update(d).digest('hex')
const find=id=>{const x=inventory.find(e=>e.id===id);assert.ok(x,'Missing exercise '+id);return x}
const dest='comparisons/library/'
await mkdir(local(dest),{recursive:true})
const dirs=async sub=>(await readdir(local(sub),{withFileTypes:true})).filter(d=>d.isDirectory()).map(d=>d.name).sort()
const all=inventory.flatMap(e=>e.setups)
const art={}
const sources=new Map()
const stages=new Set(['mnhc','mg25','mg75','mnlc'])
for(const s of all){
 assert.ok(s.shipped.every(p=>p.startsWith('assets/')&&existsSync(local('../'+p))),'Missing existing asset')
 if(s.candidate){
   s.family=s.detail?'mnlc':s.candidate.split('/')[1]
   delete s.detail
 }
}
function bind({id,position,attachment,family,variant,status},base){
 const row=find(id).setups.find(s=>s.position===position&&s.attachment===attachment)
 assert.ok(row,'Unknown option '+JSON.stringify({id,position,attachment}))
 const candidate=base||(family==='mnlc'?'exports/':'exports/'+family+'/')+variant
 assert.ok(!row.candidate||row.candidate===candidate,'Duplicate binding '+id)
 assert.notEqual(row.status,'mapping unresolved')
 Object.assign(row,{candidate,family,status:row.status==='approved in lab'?'approved in lab':status==='provisional'?'provisional':'study'})
}
bind({id:'linear leg press',family:'mg75',variant:'feetStandard'})
for(const extra of unmapped)extra.family='mg25'
const [broad,narrow]=await Promise.all([dirs(dest),dirs('studies')])
for(const family of broad){
 const p=dest+family+'/index.json'
 if(!existsSync(local(p)))continue
 const {records,errors}=await json(p)
 assert.equal(errors.length,0,JSON.stringify(errors))
 for(const {id,variant,base,files} of records){
   assert.equal(base,'exports/library/'+family+'/'+variant)
   bind({id,variant,family},base)
   for(const f of files)sources.set(f.asset,f.sha256)
 }
}
for(const family of narrow){
 const p='studies/'+family+'/bindings.json'
 if(!existsSync(local(p)))continue
 const views='comparisons/'+family+'/views.json'
 if(!existsSync(local(views))){console.log('Still in progress',family);continue}
 const [bindings,{frames,variants}]=await Promise.all([json(p),json(views)])
 for(const v of variants){
   const f=frames.filter(x=>x.variant===v)
   assert.ok(f.length>=2&&f[0].role==='start'&&f[1].role==='finish')
   assert.deepEqual(f[0].framing,f[1].framing)
   assert.ok(bindings.some(x=>x.variant===v),'Missing binding '+family+'/'+v)
 }
 for(const x of bindings){
   if(!x.family||x.family===family)assert.ok(variants.includes(x.variant))
   if(x.study){
     const owner=find(x.id)
     assert.ok(owner.stations.includes(x.variant.toUpperCase()))
     unmapped.push({...x,status:'study',family,candidate:'exports/'+family+'/'+x.variant})
   }else bind({family,...x})
 }
}
const rows=all.concat(unmapped).filter(r=>r.candidate)
const duplicates=[],owners=new Map()
let files=0
for(const row of rows){
 const {family,candidate:stem}=row
 if(art[stem])continue
 assert.match(stem,/^exports\/[a-zA-Z0-9/-]+$/)
 const detail=family==='mnlc'?'grip60':existsSync(local(stem+'-detail.webp'))?'detail':null
 const roles=['start','finish','thumb',...(detail?[detail]:[])]
 const meta={family,detail,approved:stages.has(family),masters:existsSync(local(stem.replace('exports/','prototypes/')+'-start.webp')),hashes:{}}
 await Promise.all(roles.map(async role=>{
   const name=stem+'-'+role+'.webp'
   const buf=await readFile(local(name)),hash=digest(buf)
   if(sources.has(name))assert.equal(hash,sources.get(name))
   meta.hashes[role]=hash
   const {data,info}=await sharp(buf).raw().toBuffer({resolveWithObject:true})
   const n=info.width
   assert.equal(info.height,n);assert.equal(info.channels,4)
   let cut=0,paint=0
   for(let i=3;i<data.length;i+=4)if(data[i]){
     const j=(i-3)/4,x=j%n,y=Math.floor(j/n)
     if(!x||!y||x===n-1||y===n-1)cut++
     paint++
   }
   assert.ok(cut===0&&paint>n*n*.008,name+' edge pixels '+cut)
   files++
 }))
 const sig=meta.hashes.start+meta.hashes.finish
 if(owners.has(sig))duplicates.push([stem,owners.get(sig)])
 owners.set(sig,stem)
 art[stem]=meta
}
const covered=inventory.filter(x=>x.setups[0].candidate)
const options=inventory.flatMap(x=>x.setups.slice(1)).filter(s=>s.candidate)
const totals={exercises:counts.exercises,options:counts.selectableOptions,base:covered.length,choices:options.length,completeSets:inventory.filter(x=>x.setups.every(s=>s.candidate)).length,unique:Object.keys(art).length,files,additionalStudies:unmapped.length,byFamily:{}}
for(const a of Object.values(art))totals.byFamily[a.family]=(totals.byFamily[a.family]||0)+1
const {entries:hardware}=await json('comparisons/accessories/views.json')
assert.deepEqual(hardware.map(h=>h.id).sort(),counts.attachmentKeys)
for(const h of hardware){
 const options=all.filter(s=>s.attachment===h.id)
 h.rows=options.length
 h.drawn=options.filter(s=>s.candidate).length
 assert.ok([h.asset,h.master,h.thumb].every(p=>existsSync(local(p))))
}
const catalog={totals,duplicates,inventory,source,art,unmapped,hardware}
await writeFile(local(dest+'catalog.json'),JSON.stringify(catalog,null,2)+'\n')
console.log(totals,duplicates)

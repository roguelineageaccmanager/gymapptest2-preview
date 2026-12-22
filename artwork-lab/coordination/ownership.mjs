/* global process, URL, console */
import assert from 'node:assert/strict'
import {readFile,writeFile,readdir} from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const lab=fileURLToPath(new URL('../',import.meta.url))
const read=async f=>JSON.parse(await readFile(f,'utf8'))
const fromLab=p=>path.join(lab,p)
const key=({id,attachment,position})=>JSON.stringify([id,attachment??null,position??null])
const hash=b=>createHash('sha256').update(b).digest('hex')
const pins=[
 '66954b7d787280d1a050e3e7e3888a7bca896a9fb4991b35acecf04cc9086768',
 '9c3561ef5bd924dab47a7850ef3b92ad1cb9eac204f577217b2a78ac197c8ff4',
 '8763506b11b3a2e1046891122f3d298c648d67266a71279008dc0216e5144a74',
 '96a2f83c88e842f93b181403dd7e43d1e2ad40f662e6378d9211ca2e1ace5d52'
]
export async function roster(dir){
 const lists=await Promise.all([...pins.keys()].map(async i=>{
   const name=i===3?'source-sha256.json':'agent-'+(i+1)+'-assignments.json'
   const buf=await readFile(path.join(dir,name))
   assert.equal(hash(buf),pins[i],name+' differs from the frozen baseline')
   return JSON.parse(buf.toString('utf8').replace(/^\uFEFF/,''))
 }))
 const sources=lists.pop()
 // The former press transfer was withdrawn on 21 December. Retain the original
 // list as a regression fixture so no old Agent 2 return can reclaim those IDs.
 const supplemental=await readFile(fromLab('coordination/agent-2-presses.json'))
 assert.equal(hash(supplemental),'703b7bc756fab647ef205433db731736695e292ba759fdd86e51c9bd1f1c91d4','Unexpected press assignment')
 const transfer=JSON.parse(supplemental)
 assert.equal(transfer.sourceManifestSHA256,pins[0])
 const press=new Map(transfer.rows.map(x=>[x.id,x]))
 assert.equal(press.size,14)
 assert.equal(transfer.rows.flatMap(x=>x.setups).length,32)
 const ids=new Map(),assignments=new Map(),consumers=new Map()
 for(const {agent,rows} of lists)for(const x of rows){
   assert.equal(x.owner,agent)
   const grant=press.get(x.id)
   if(grant){
     assert.equal(agent,'1')
     assert.equal(grant.owner,'2')
     assert.deepEqual(grant.setups,x.setups)
     assert.deepEqual(grant.stations,x.stations)
     assert.ok(x.setups.every(s=>!s.candidate&&s.status==='pending'))
   }
   const owner=x.id==='pendulum squat'?'1':x.owner
   assert.ok(!ids.has(x.id),'Duplicate ID '+x.id)
   ids.set(x.id,owner)
   for(const s of x.setups){
     const row={...s,id:x.id,owner}
     const k=key(row)
     assert.ok(!assignments.has(k),'Duplicate assignment '+k)
     assignments.set(k,row)
     for(const p of s.shipped){
       if(!consumers.has(p))consumers.set(p,[])
       consumers.get(p).push(k)
     }
   }
 }
 assert.equal(ids.size,1127)
 assert.deepEqual(['1','2','3'].map(n=>[...ids.values()].filter(x=>x===n).length),[521,214,392])
 assert.equal(assignments.size,1477)
 assert.deepEqual(['1','2','3'].map(n=>[...assignments.values()].filter(x=>x.owner===n).length),[868,216,393])
 const shared=[...consumers].filter(([,v])=>v.length>1)
 assert.equal(shared.filter(([,v])=>new Set(v.map(k=>assignments.get(k).owner)).size>1).length,0)
 const frozen=sources.filter(x=>/^artwork-lab\/(character|cameras|renderer|attachments|poses|machines)\//.test(x.path)||/^artwork-lab\/(library\/(athlete|iron|build|index|verify)|studies\/(build|coverage))\.mjs$/.test(x.path))
 await Promise.all(frozen.map(async x=>assert.equal(hash(await readFile(fromLab('../'+x.path))),x.sha256,'Frozen shared source changed '+x.path)))
 return {ids,assignments,consumers,frozen:frozen.length}
}
function safeFile(name){
 assert.match(name,/^(?:exports|prototypes)\/(?:[A-Za-z0-9][A-Za-z0-9-]*\/)*[A-Za-z0-9][-A-Za-z0-9]*\.webp$/,'Invalid or non-lab destination '+name)
 return name.toLowerCase()
}
// Input is a normalized list of exact keys and output bytes. Repeated references
// to one artifact are permitted only with the same explicit alias and digest.
export function checkBatch(roster,agent,entries,registered=[],reserved=[]){
 assert.ok(['1','2','3'].includes(agent))
 const seen=new Set(registered.map(key)),paths=new Map(reserved.map(name=>[safeFile(name),null]))
 const added=[]
 for(const item of entries){
   const k=key(item),slot=roster.assignments.get(k)
   assert.ok(slot&&slot.owner===agent,'Out of scope '+k+' for agent '+agent)
   assert.ok(!seen.has(k),'Duplicate exercise/attachment/position '+k)
   seen.add(k)
   assert.ok(Array.isArray(item.files)&&item.files.length>=3,'Missing artwork '+k)
   const local=new Set()
   for(const {asset,sha256} of item.files){
     const path=safeFile(asset)
     assert.ok(!local.has(path),'Repeated output '+asset)
     local.add(path)
     assert.match(sha256,/^[a-f0-9]{64}$/)
     const old=paths.get(path)
     if(paths.has(path))assert.ok(old&&item.alias&&old.alias===item.alias&&old.asset===asset&&old.sha256===sha256,'Conflicting output '+asset)
     else paths.set(path,{asset,sha256,alias:item.alias})
   }
   added.push(k)
 }
 return added
}
export function checkConsumers(roster,source,changes){
 const expected=roster.consumers.get(source)
 assert.ok(expected,'Untracked shipped image '+source)
 assert.deepEqual(changes.map(key).sort(),[...expected].sort(),'Every consumer must be present for '+source)
 assert.equal(new Set(changes.map(x=>x.sha256)).size,1,'Consumer artwork diverges for '+source)
 for(const x of changes)assert.match(x.sha256,/^[a-f0-9]{64}$/)
}
const owned=(r,id)=>r.ids.get(id)==='1'
const outputRows=data=>data.inventory.flatMap(e=>e.setups.map(s=>({id:e.id,...s})))
const listAssets=(data,stem)=>Object.entries(data.art[stem].hashes).map(([role,sha256])=>({asset:stem+'-'+role+'.webp',sha256}))
async function scanRaw(r){
 const root=fromLab('studies')
 const keys=new Set()
 for(const d of await readdir(root,{withFileTypes:true})){
   if(!d.isDirectory())continue
   const dir=path.join(root,d.name)
   if(!(await readdir(dir)).includes('bindings.json'))continue
   for(const b of await read(path.join(dir,'bindings.json'))){
     assert.ok(owned(r,b.id),'Unexpected agent in '+d.name+' / '+b.id)
     if(b.study)continue
     const k=key(b)
     assert.ok(r.assignments.has(k)&&!keys.has(k),'Invalid or duplicate binding '+k)
     keys.add(k)
   }
 }
 for(const d of await readdir(fromLab('comparisons/library'),{withFileTypes:true})){
   if(!d.isDirectory())continue
   const dir=fromLab('comparisons/library/'+d.name)
   if(!(await readdir(dir)).includes('index.json'))continue
   for(const row of (await read(path.join(dir,'index.json'))).records){
     assert.ok(owned(r,row.id),'Out of scope '+row.id)
     assert.ok(!keys.has(key(row)),'Duplicate '+row.id)
     keys.add(key(row))
   }
 }
}
async function audit(r,data){
 const raw=outputRows(data)
 const proposed=raw.filter(s=>s.candidate)
 const entries=proposed.map(s=>({...s,alias:s.candidate,files:listAssets(data,s.candidate)}))
 checkBatch(r,'1',entries)
 const map=new Map(raw.map(s=>[key(s),s]))
 assert.equal(map.size,raw.length)
 assert.equal(map.size,r.assignments.size)
 for(const [k,s] of r.assignments){
   const t=map.get(k)
   assert.ok(t,'Missing setup '+k)
   assert.deepEqual(t.shipped,s.shipped)
   if(s.candidate)assert.equal(t.candidate,s.candidate,'Existing candidate changed '+k)
   if(s.status==='mapping unresolved')assert.equal(t.status,s.status)
 }
 const unresolved=data.inventory.filter(e=>owned(r,e.id)).flatMap(e=>e.setups.filter(s=>!s.candidate).map(s=>({id:e.id,attachment:s.attachment,position:s.position,status:s.status,stations:e.stations})))
 const all=raw.filter(e=>owned(r,e.id))
 const base=all.filter(s=>!s.attachment&&!s.position),options=all.filter(s=>s.attachment||s.position)
 const pending=ar=>ar.filter(s=>!s.candidate).length
 const shared=[]
 for(const [file,keys] of r.consumers)if(keys.length>1){
   const rows=keys.map(k=>map.get(k))
   const targets=rows.map(s=>{
     const idx=s.shipped.indexOf(file)
     const role=idx===s.shipped.length-1?'thumb':idx===0?'start':idx===1?'finish':data.art[s.candidate]?.detail
     return {id:s.id,attachment:s.attachment,position:s.position,owner:r.ids.get(s.id),proposed:s.candidate&&role?s.candidate+'-'+role+'.webp':null}
   })
   const outputs=new Set(targets.map(x=>x.proposed))
   shared.push({file,targets,review:outputs.has(null)?'pending consumers':outputs.size>1?'multiple target paths':'shared candidate'})
 }
 const report={date:'2026-12-21',assignment:'Agent 1 including Pendulum Squat and the recalled presses',delegated:null,recalled:{from:'2',ids:14,options:18},frozenFiles:r.frozen,ids:base.length,options:options.length,baseDrawn:base.length-pending(base),variantsDrawn:options.length-pending(options),
   pendingBase:pending(base),pendingVariants:pending(options),allSetupsDrawn:data.inventory.filter(e=>owned(r,e.id)&&e.setups.every(s=>s.candidate)).length,
   provisional:proposed.filter(s=>s.status==='provisional').map(s=>s.id),originalConsumers:r.consumers.size,sharedPaths:shared.length,
   setupTypes:Object.fromEntries(['attachment','position','both'].map(type=>{
    const v=options.filter(s=>(s.attachment?s.position?'both':'attachment':'position')===type)
    return [type,{drawn:v.length-pending(v),assigned:v.length}]
   })),library:data.totals,unresolved}
 const save=async(name,value)=>writeFile(fromLab('coordination/'+name+'.json'),JSON.stringify(value,null,2)+'\n')
 // Audit in one pass. Keep the two current inventories and no per-family copies.
 const files=Object.keys(data.art).flatMap(stem=>listAssets(data,stem))
 const hardware=data.hardware.flatMap(h=>[h.asset,h.master,h.thumb].map(asset=>({asset})))
 assert.equal(new Set(hardware.map(x=>safeFile(x.asset))).size,54)
 const allFiles=files.concat(hardware)
 assert.equal(new Set(allFiles.map(x=>safeFile(x.asset))).size,allFiles.length)
 for(let i=0;i<allFiles.length;i+=24)await Promise.all(allFiles.slice(i,i+24).map(async({asset,sha256})=>{
   const buf=await readFile(fromLab(asset))
   assert.ok(buf.length>0,asset)
   if(sha256)assert.equal(hash(buf),sha256,'Stale index '+asset)
 }))
 await Promise.all([save('scope',report),save('shared-consumers',shared)])
 console.log(JSON.stringify({...report,provisional:report.provisional.length,library:undefined,unresolved:undefined}))
}
const dir=process.argv[2]
if(fileURLToPath(import.meta.url)===process.argv[1]){
 const [r,data]=await Promise.all([roster(dir),read(fromLab('comparisons/library/catalog.json'))])
 await scanRaw(r)
 await audit(r,data)
}

import {readFileSync as read,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const dir=p=>resolve(import.meta.dirname,p)
export const json=p=>JSON.parse(read(dir(p),'utf8').replace(/^\uFEFF/,''))
export const hash=b=>createHash('sha256').update(b).digest('hex')
export const sha=p=>hash(read(dir(p)))
export const scope=json('scope.json')
export const key=(id,attachment,position)=>JSON.stringify([id,attachment||'',position||''])
export const record=r=>key(r.exercise_id,r.attachment,r.position)
const approved=new Map(scope.map(r=>[record(r),r]))
assert.equal(approved.size,scope.length)
assert.equal(scope.filter(r=>!['KEEP','ALIAS'].includes(r.action)).length,300)
assert.equal(scope.filter(r=>r.action==='KEEP').length,9)
assert.equal(scope.filter(r=>r.action==='ALIAS').length,1)
export const names=['legstances','mg75','mnhcboth','mnjc','mnup','mnic','mg85','mg50','mnnc','mb91','pendulum','mn2p','mg80','mg86','mnoc','mg70','mg65','mg45','mg46','mn5p','mndc','mg95','pressvariants','cycles','skillrow','skillup','stairs','ellipticals','cardiofive','seatedcardio','treadmill','sled']
export const jobs=[]
export const slug=x=>x.replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'')
function add(family,path,binding,entry){
 const {id,attachment,position,variant,status}=binding
 const row=approved.get(key(id,attachment,position))
 if(!row||row.action==='KEEP'||row.action==='ALIAS'||row.action==='HOLD WIDTH'||binding.study)return
 if(id==='leg press'&&!position)return
 assert(variant&&/^[a-z0-9-]+$/i.test(variant),variant)
 const model=family+'/'+variant
 const existing=jobs.find(j=>j.model===model)
 const tuple={id,attachment:attachment||'',position:position||'',status:status||'study'}
 assert(!jobs.some(j=>j.tuples.some(x=>key(x.id,x.attachment,x.position)===key(id,attachment,position))),id)
 if(existing)existing.tuples.push(tuple)
 else jobs.push({family,model,variant,path,entry,tuples:[tuple]})
}
for(const f of names){
 if(f==='sled'){
  const {entries}=await import('../../library/sled.mjs')
  for(const entry of entries)add(f,'../../library/sled.mjs',{id:entry.id,variant:slug(entry.id)},entry)
 }else if(f==='mg75'){
  add(f,'../../studies/mg75/scene.mjs',{id:'linear leg press',variant:'feetStandard'})
 }else{
  const path=f==='legstances'?'../legstances/scene.mjs':'../../studies/'+f+'/scene.mjs'
  for(const o of json('../../studies/'+(f==='legstances'?'mnac':f)+'/bindings.json'))add(f,path,o)
 }
}
for(const family of ['smith','ilrow','highrow','panatta','mnfc','mnec','pure','extra','assist','bilateral','lowerextra','hipdrive','axiom','laterals','armcurl','core','tbar','dips','body','misc','rear','viking','triceps','landmine','pullover','ghd','chinbar','atlas','cycling','chair','glute','upper','selector','rope','harness','strongman','kneeling','power','skates','wheel','hyper','sissy','abdominal','fly','wide','jmpress','torso','extensions','plates']){
 const path='../'+family+'/scene.mjs'
 if(!existsSync(dir('../'+family+'/batch.json')))continue
 for(const o of json('../'+family+'/batch.json'))add(family,path,o)
 names.push(family)
}
export const load=j=>import(pathToFileURL(dir(j.path)))

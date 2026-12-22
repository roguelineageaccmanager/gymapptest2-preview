// Run from the checkout root with the original kit assignment in AGENT3_ASSIGNMENTS.
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const load=f=>JSON.parse(read(f))
const kit=read(process.env.AGENT3_ASSIGNMENTS)
export const assignmentHash=createHash('sha256').update(kit).digest('hex')
assert.equal(assignmentHash,'8763506b11b3a2e1046891122f3d298c648d67266a71279008dc0216e5144a74','Use the original assignment file')
const {agent,rows}=JSON.parse(kit)
assert.equal(agent,'3')
assert.equal(rows.length,393)
export const assigned=new Map(rows.map(r=>[r.id,r]))
assert.equal(assigned.size,393)
assert.ok(assigned.delete('pendulum squat'))
const inventory=load(new URL('../.cache/coverage.json',import.meta.url)).inventory
export const key=(id,attachment=null,position=null)=>JSON.stringify([id,attachment,position])
export const slug=id=>id.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export function validate(id,attachment=null,position=null){
 const row=assigned.get(id)
 assert.ok(row?.owner==='3','Outside assignment: '+id)
 const match=setup=>key(id,setup.attachment,setup.position)===key(id,attachment,position)
 const setup=row.setups.filter(match),refs=inventory.filter(r=>r.id===id)
 assert.equal(setup.length,1,id+' setup')
 assert.equal(refs.length,1,id+' renderer')
 const ref=refs[0]
 assert.deepEqual([row.name,row.equipment,row.stations],[ref.name,ref.equipment,ref.stations],id)
 const target=ref.setups.filter(match)
 assert.equal(target.length,1,id)
 assert.deepEqual(setup[0].shipped,target[0].shipped,id)
 assert.equal(setup[0].status,'pending')
 assert.equal(target[0].status,'pending')
 return row
}
export function unique(set,k){
 assert.ok(!set.has(k),'Duplicate '+k)
 set.add(k)
}
export async function preflight(families){
 const keys=new Set(),paths=new Set(),batches=[]
 for(const family of families){
   assert.match(family,/^agent3-[a-z0-9-]+$/)
   const {entries,scene}=await import('./'+family+'.mjs')
   assert.ok(entries?.length&&typeof scene==='function')
   for(const e of entries){
     const r=validate(e.id,e.attachment,e.position)
     assert.equal(r.setups.length,1,e.id+' preserve variants for integration')
     unique(keys,key(e.id,e.attachment,e.position))
     unique(paths,family+'/'+slug(e.id))
   }
   batches.push({family,entries,scene})
 }
 return batches
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const families=process.argv.slice(2)
 assert.ok(families.length)
 for(const {family,entries} of await preflight(families))console.log('Verified',family,entries.map(e=>e.id).join(' | '))
}

// Independent interleaved samples in addition to the unmodified build checks.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {lab,hash,guard,rows,key} from './agent2-gate.mjs'
import {studyCamera} from '../studies/build.mjs'
import {checkBody} from './athlete.mjs'
const root=lab+'comparisons/library/'
const names=process.argv.slice(2)
const errors=[]
for(const family of names.length?names:fs.readdirSync(root).filter(n=>n.startsWith('agent2-')&&fs.existsSync(root+n+'/index.json'))){
 assert.match(family,/^agent2-[a-z0-9-]+$/)
 const {entries,scene}=await import('./'+family+'.mjs')
 guard(entries)
 const path=root+family+'/',index=fs.readFileSync(path+'index.json')
 const db=JSON.parse(index),results=[]
 assert.equal(db.records.length,entries.length)
 for(const [i,e] of entries.entries()){
   const r=db.records[i]
   assert.equal(key(r),key(e))
   const endpoints=[]
   let maxWrist=0,maxElbow=0,maxKnee=0
   for(let j=0;j<=16;j++){
     try{
       const m=scene(e,j/16)
       checkBody(m)
       if(!j||j===16)endpoints.push(m)
       maxWrist=Math.max(maxWrist,...m.pose.arms.map(a=>a.bend))
       maxElbow=Math.max(maxElbow,...m.pose.arms.map(a=>a.flex))
       maxKnee=Math.max(maxKnee,...m.pose.legs.map(l=>l.flex))
     }catch(err){
       console.error(family,e.id,j,err.message)
       errors.push({family,id:e.id,j,reason:err.message})
     }
   }
   if(endpoints.length!==2)continue
   const cam=studyCamera(e.view,endpoints)
   assert.deepEqual(r.framing,[cam.cx,cam.cy,cam.size])
   const hardware=endpoints.map(m=>hash(JSON.stringify(m.meshes.filter(o=>['support','frame'].includes(o.group)))))
   results.push({key:key(r),framing:r.framing,maxWrist,maxElbow,maxKnee,identicalSupport:hardware[0]===hardware[1]})
 }
 const failures=errors.filter(e=>e.family===family)
 fs.writeFileSync(path+'motion.json',JSON.stringify({family,indexSha256:hash(index),samples:17,failures,results},null,2)+'\n')
 console.log(family,results.length,failures.length+' errors')
}
assert.deepEqual(errors,[])

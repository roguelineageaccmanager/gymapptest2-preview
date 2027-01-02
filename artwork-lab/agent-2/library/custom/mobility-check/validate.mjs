import {scene,ids} from '../mobility.mjs'
import {len,add,sub,mix} from '../../../../renderer/geometry.mjs'
import {check} from '../draft.mjs'
import assert from 'node:assert/strict'
const peaks={},distance=(a,b)=>len(sub(a,b)),record=(n,v)=>peaks[n]=Math.max(peaks[n]||0,Math.abs(v))
let count=0,poses=0
for(const n of ids) for(const t of [0,.25,.5,.75,1]){
 const m=scene(n,t)
 check(m)
 count++
 poses+=m.poses.length
 assert(!m.warnings?.length,JSON.stringify([n,t,m.warnings]))
 if(m.poses.length>1){
  const [p,q]=m.poses
  for(const [i,a] of q.arms.entries()){
   const L=p.legs[n===2?1-i:0],A=p.arms[i]
   const target=n===2?mix(L.ankle,L.knee,.105):
      n===10?A.elbow:
      n===57?mix(L.ankle,L.knee,i===1?0:.32):
      n===68||n===70?i===0?p.arms[1].wrist:n===68?mix(A.S,A.elbow,.60):A.elbow:
      n===75?i===0?add(L.knee,[0,101,0]):add(L.sole,L.toe,-29):
      n===87||n===90?A.wrist:
      A.S
   const gap=distance(target,a.hand)
   record(n+' hand'+i,gap)
   assert(gap<95)
  }
 }
 if([27,78].includes(n)){
   const gap=Math.min(...m.meshes.filter(o=>o.group!=='support').map(o=>Math.min(...o.verts.map(v=>distance(v,[0,0,275])-275))))
   record(n+' ball',gap)
   assert(Math.abs(gap)<10)
 }
 if([27,48,78,84].includes(n)||n===116&&t>=.5)for(const a of m.pose.arms){
   const h=a.hand[2]
   assert(Math.abs(h-20)<.01)
 }
 if([34,43,44,45,71,74,79,88,93,104].includes(n)){
  const belt=m.meshes.filter(o=>o.tag==='stretch-belt')
  assert.equal(belt.length,2)
  const gap=Math.max(...belt.map(o=>Math.min(...o.verts.map(v=>Math.min(...m.pose.arms.map(a=>distance(v,a.hand)))))))
  record(n+' belt',gap)
  assert(gap<20)
 }
}
console.log({count,poses,peaks})

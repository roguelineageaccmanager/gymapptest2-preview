import {ids,scene} from '../implements.mjs'
import {add,unit,sub,dot,len,mul,ortho} from '../../../../renderer/geometry.mjs'
for(let n of ids)for(let t of [0,1]){
 const m=scene(n,t)
 const groups=['body','arm','hand','shorts','leg','shin']
 function test(fn,tags=groups){
  const mins=tags.map(group=>Math.round(Math.min(Infinity,...m.meshes.filter(o=>o.group===group).flatMap(o=>o.verts.map(fn)))))
  console.log(n,t,mins.join(' '))
 }
 const b=m.meshes.find(o=>['atlas stone','medicine ball'].includes(o.tag))
 if(b){
   const sum=b.verts.reduce((a,p)=>add(a,p,1/b.verts.length),[0,0,0])
   const [min,max]=[Math.min(...b.verts.map(v=>v[2])),Math.max(...b.verts.map(v=>v[2]))]
   const center=[sum[0],sum[1],(max+min)/2]
   test(v=>len(sub(v,center))-(max-min)/2)
 }
 for(const o of m.meshes.filter(o=>['grip','keg','hammer handle','neutral handle','canvas bag','rim handle'].includes(o.tag))){
  const l=o.tag==='keg'?40:o.tag==='rim handle'?18:o.tag==='canvas bag'?40:24
  const p=o.verts.slice(0,l).reduce((a,p)=>add(a,p,1/l),[0,0,0]),q=o.verts.slice(-l).reduce((a,p)=>add(a,p,1/l),[0,0,0])
  const dir=unit(sub(q,p)),width=len(sub(q,p))/2
  const center=add(p,dir,width)
  const r=o.tag==='keg'?183:o.tag==='canvas bag'?146:o.tag==='rim handle'?14:16
  if(o.tag==='keg'||o.tag==='canvas bag')test(v=>{
   const z=dot(dir,sub(v,center)),axis=add(center,dir,z)
   const distance=len(sub(v,axis))
   if(n===85||n===86)return Math.hypot(distance,Math.max(0,Math.abs(z)-175))-r
   return Math.max(distance-r,Math.abs(z)-width)
  })
  else if(o.tag!=='rim handle')console.log(n,t,o.tag,m.pose.arms.map(a=>[Math.round(Math.acos(Math.abs(dot(dir,a.rail)))*180/Math.PI),Math.round(dot(dir,sub(a.hand,center)))]))
 }
}


import {rig,offset,along} from './pose.mjs'
import {dot,sub,unit,rad} from '../../renderer/geometry.mjs'
for(let t of [0,.5,1]){
 const {m,arms,body}=rig(t)
 const l=body.legs[1],a=arms[1]
 console.log(t,'knee',l.knee.map(Math.round),l.flex,'ankle',Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad,'wrist',a.bend,'elbow',a.flex,a.elbow.map(Math.round))
 for(const g of ['body','arm','shorts','leg']){
  let v=m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts).filter(p=>Math.abs(p[0])<262)
  console.log(g,Array.from({length:14},(_,j)=>Math.round(Math.min(...v.filter(p=>Math.floor(along(p)/50)===j).map(offset)))).join(' '))
 }
}

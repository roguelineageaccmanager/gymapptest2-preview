import { X,Z,Model,add,sub,mul,rad } from '../../renderer/geometry.mjs'
import { leg } from '../../character/figure.mjs'
import { idle,drawIdle } from '../singlecable/free.mjs'

// A supported tall kneel. Find the toe pitch at which the dorsal shoe and
// the rounded knee meet the same floor with the shank laid back at 435 mm.
function stance(a,s,z=0) {
  const knee=[s*142,48,55+z]
  const hip=add(knee,[-48*s,-48,Math.sqrt(434**2-2*48**2)])
  const ankle=add(knee,[s*8,-Math.sqrt(435**2-8**2-6**2),-6])
  const toe=[0,-Math.cos(a),-Math.sin(a)]
  const normal=[0,Math.sin(a),-Math.cos(a)]
  const sole=add(ankle,normal,-76)
  return {s,hip,knee,ankle,sole,toe,normal,heel:add(sole,toe,-69),tip:add(sole,toe,205)}
}
function floors(a) {
  const m=new Model()
  leg(m,stance(a,1))
  const points=m.meshes.filter(o=>o.group!=='shorts').flatMap(o=>o.verts)
  return [false,true].map(shoe=>Math.min(...points.filter(p=>(p[1]<-300)===shoe).map(p=>p[2])))
}
let lo=0,hi=47*rad
for(let i=0;i<24;i++) {
  const a=(lo+hi)/2,[knee,shoe]=floors(a)
  if(shoe<knee)hi=a
  else lo=a
}
const pitch=(lo+hi)/2
export const legs=[-1,1].map(s=>stance(pitch,s,-floors(pitch)[0]))
export const hip=add(legs[0].hip,X,94)
const delta=mul(Z,936-hip[2])

export function resting(S) {
  const a=idle(add(S,delta))
  const b={...a}
  for(const key of ['S','wrist','hand','elbow'])b[key]=sub(a[key],delta)
  return b
}
export function armAtSide(m,S) {
  const layer=new Model()
  drawIdle(layer,idle(add(S,delta)))
  for(const o of layer.meshes)m.meshes.push({...o,verts:o.verts.map(p=>sub(p,delta))})
  for(const l of layer.lines)m.lines.push({...l,path:l.path.map(p=>sub(p,delta))})
}

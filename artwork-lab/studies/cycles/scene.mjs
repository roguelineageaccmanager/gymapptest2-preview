import { Model, rad, add, sub, len, dot, cross, mix } from '../../renderer/geometry.mjs'
import { motion } from './motion.mjs'
import { hardware } from './hardware.mjs'
import { runner } from '../treadmill/runner.mjs'
import bindings from './bindings.json' with {type:'json'}

export const variants=[...new Set(bindings.map(v=>v.variant))]
export const hasDetail=false
export const views={full:{yaw:111,elevation:13,pad:1.079}}
export function scene(variant,t){
  const k=motion(variant,t),m=new Model()
  hardware(m,k)
  runner(m,k.p)
  if(k.rec){
    const base=add(k.p.hip,[0,Math.sin(k.p.lean*rad),Math.cos(k.p.lean*rad)],650)
    const upright=q=>{
      const [x,y,z]=sub(q,base), a=16*rad*Math.min(1,Math.max(0,(z+86)/88))
      return add(base,[x,y*Math.cos(a)+z*Math.sin(a),z*Math.cos(a)-y*Math.sin(a)])
    }
    for(const o of m.meshes)if(o.group==='body')o.verts=o.verts.map(upright)
    for(const l of m.lines)if(l.group==='body')l.path=l.path.map(upright)
  }
  m.audit={machine:k.code,radiusMm:k.r,center:k.axis}
  return m
}
const distance=(a,b)=>len(sub(a,b))
const ensure=(ok,reason)=>{if(!ok)throw Error(reason)}
const range=a=>[Math.min(...a),Math.max(...a)].map(n=>Number(n.toFixed(3)))
export function validate(){
  const stats={}
  let maxError=0
  const exact=(a,b)=>{maxError=Math.max(maxError,Math.abs(a-b))}
  for(const name of variants){
    const fixed=m=>m.meshes.filter(o=>['base','frame','saddle'].includes(o.group))
    const start=scene(name,0),end=scene(name,1)
    ensure(JSON.stringify(fixed(start))===JSON.stringify(fixed(end)),name+' changed frame')
    for(const m of [start,end]){
      const fingers=m.meshes.filter(o=>o.tag==='finger'),rails=m.meshes.filter(o=>o.tag==='rail-grip')
      ensure(fingers.length===10&&rails.length===2,name+' missing hand/rail geometry')
      for(const [j,g] of rails.entries()){
        const {hand,rail}=m.pose.arms[j]
        const radius=p=>len(cross(sub(p,hand),rail))
        for(const v of g.verts)exact(radius(v),16.5)
        for(const o of fingers.slice(5*j,5*j+5)){
          const r=Math.min(...o.verts.map(radius))
          ensure(r>11&&r<17.5,name+' finger contact')
        }
      }
    }
    const knees=[],ankles=[],elbows=[],wrists=[],step=[]
    let prev
    for(let i=0;i<=200;i++){
      const q=motion(name,i/100),p=q.p
      exact(distance(mix(...q.centers,.5),q.axis),0)
      for(const [j,C] of q.centers.entries()){
        exact(Math.hypot(C[1]-q.axis[1],C[2]-q.axis[2]),q.r)
        const a=p.arms[j],l=p.legs[j]
        exact(distance(a.elbow,a.S),322)
        exact(distance(a.elbow,a.wrist),267)
        exact(distance(a.wrist,a.hand),67)
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(distance(l.ankle,l.sole),76)
        exact(dot(l.normal,l.toe),0)
        if(q.arm){
          exact(distance(C,a.hand),0)
          exact(l.sole[2],48)
        }else{
          exact(distance(add(add(l.sole,l.toe,118),l.normal,-13),C),0)
          if(!q.fan)exact(distance(a.hand,start.pose.arms[j].hand),0)
          exact(p.hip[2]-103,name==='upright'?963:q.rec?588:q.fan?1008:974)
        }
        if(q.fan){
          const g=q.links[j]
          exact(distance(g.eye,g.bearing),g.lower)
          exact(distance(g.eye,g.pin),g.tie)
          exact(distance(a.hand,g.hand),0)
        }
        if(prev)step.push(distance(a.elbow,prev.arms[j].elbow),distance(l.knee,prev.legs[j].knee))
        knees.push(l.flex)
        ankles.push(l.ankleAngle)
        elbows.push(a.flex)
        wrists.push(a.bend)
      }
      prev=p
    }
    ensure(Math.min(...knees)>10&&Math.max(...knees)<130&&Math.min(...ankles)>65&&Math.max(...ankles)<117,'leg limits')
    ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145&&Math.max(...wrists)<24,'arm limits')
    ensure(Math.max(...step)<25,name+' joint discontinuity '+Math.max(...step))
    stats[name]={kneeDegrees:range(knees),ankleDegrees:range(ankles),elbowDegrees:range(elbows),wristDegrees:range(wrists),jointTravelPerStepMm:range(step)}
  }
  ensure(maxError<.001,'cycle contact')
  return {samples:201*variants.length,maxError,stats}
}

import {Model,add,sub,dot,unit,len,rad,cross} from '../../renderer/geometry.mjs'
import {motion} from './motion.mjs'
import {hardware} from './hardware.mjs'
import {runner} from '../treadmill/runner.mjs'
export const variants=['xride','t4r']
export const hasDetail=false
export const views={full:{yaw:108,elevation:14,pad:1.074}}
export function scene(name,t){
  if(!variants.includes(name))throw Error('Unknown seated cross trainer')
  const m=new Model(),q=motion(name,t),p=q.p
  hardware(m,q)
  runner(m,p)
  const base=add(p.hip,[0,Math.sin(p.lean*rad),Math.cos(p.lean*rad)],650)
  const upright=point=>{
    const [x,y,z]=sub(point,base), a=-p.lean*rad*Math.min(1,Math.max(0,(z+86)/88))
    return add(base,[x,y*Math.cos(a)+z*Math.sin(a),z*Math.cos(a)-y*Math.sin(a)])
  }
  for(const o of m.meshes)if(o.group==='body')o.verts=o.verts.map(upright)
  for(const l of m.lines)if(l.group==='body')l.path=l.path.map(upright)
  m.audit={machine:q.xr?'OTHER-SEATED-ELLIPTICAL':'OTHER-SEATED-STEPPER',pedals:q.parts.map(g=>g.center)}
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
    const knees=[],ankles=[],elbows=[],wrists=[],step=[],back=[],seats=[]
    const xr=name==='xride'
    const forward=[0,Math.cos(start.pose.lean*rad),-Math.sin(start.pose.lean*rad)]
    const upper=[0,-forward[2],forward[1]]
    const center=add(start.pose.hip,forward,xr?-152:-142)
    // Central lumbar gap, measured to the nominal cushion height field.
    for(const o of start.meshes)if(o.group==='body')for(const v of o.verts){
      const h=dot(sub(v,center),upper)
      if(h>60&&h<(xr?431:352)&&Math.abs(v[0])<130)back.push(dot(sub(v,center),forward)-(h<140?52:h<280?46:42))
    }
    for(const o of start.meshes)if(o.group==='shorts')for(const v of o.verts)seats.push(v[2]-start.pose.hip[2]+103)
    ensure(Math.abs(Math.min(...back))<4&&Math.abs(Math.min(...seats))<8,name+' seat alignment')
    let prev
    const base=motion(name,0)
    for(let i=0;i<=200;i++){
      const {parts,p}=motion(name,i/200)
      exact(parts[0].d+parts[1].d,0)
      for(const [j,g] of parts.entries()){
        const a=p.arms[j],l=p.legs[j]
        exact(distance(a.elbow,a.S),322)
        exact(distance(a.elbow,a.wrist),267)
        exact(distance(a.wrist,a.hand),67)
        exact(distance(a.hand,g.hand),0)
        exact(distance(g.hand,g.bearing),distance(base.parts[j].hand,g.bearing))
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(distance(l.ankle,l.sole),76)
        exact(dot(l.normal,l.toe),0)
        exact(distance(add(l.sole,l.toe,68),g.center),0)
        exact(dot(sub(l.heel,g.center),g.normal),0)
        exact(dot(sub(l.tip,g.center),g.normal),0)
        exact(p.hip[2]-103,xr?644:548)
        if(xr){
          const y=g.center[1]-730,z=g.center[2]-531
          const det=154*49+66*21
          exact(Math.hypot((49*y-21*z)/det,(66*y+154*z)/det),1)
        }else exact((g.center[1]-760)/96,(354-g.center[2])/42)
        if(prev)step.push(distance(a.elbow,prev.arms[j].elbow),distance(l.knee,prev.legs[j].knee))
        knees.push(l.flex)
        ankles.push(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad)
        elbows.push(a.flex)
        wrists.push(a.bend)
      }
      prev=p
    }
    ensure(Math.min(...knees)>10&&Math.max(...knees)<130&&Math.min(...ankles)>60&&Math.max(...ankles)<118,'leg limits')
    ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145&&Math.max(...wrists)<24,'arm limits')
    ensure(Math.max(...step)<22,'link discontinuity '+name+' '+Math.max(...step))
    stats[name]={cushionOffsetMm:{seat:Math.min(...seats),back:Math.min(...back)},kneeDegrees:range(knees),ankleDegrees:range(ankles),elbowDegrees:range(elbows),wristDegrees:range(wrists),jointTravelMm:range(step)}
  }
  ensure(maxError<.001,'rig error')
  return {samples:402,maxError,stats}
}

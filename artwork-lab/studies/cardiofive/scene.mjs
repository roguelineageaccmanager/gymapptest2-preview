import {Model,add,sub,dot,unit,len,rad,cross} from '../../renderer/geometry.mjs'
import {motion} from './motion.mjs'
import {equipment} from './hardware.mjs'
import {runner} from '../treadmill/runner.mjs'

import bindings from './bindings.json' with {type:'json'}
export const variants=bindings.map(r=>r.variant)
export const hasDetail=false
export const views={full:{yaw:0,elevation:0,pad:1.074}}
const cameras={arc:[76,16],lateralx:[-10,23],tsa:[69,14],jlx:[41,20],rope:[78,14]}
function raw(name,t){
  const m=new Model(),q=motion(name,t)
  equipment(m,q)
  runner(m,q.p)
  if(name==='jlx'){
    // Open the grasp to the 2-inch rung, tapering to zero offset at the wrist.
    const wrap=v=>{
      const a=q.p.arms[v[0]>0?1:0],d=sub(v,a.hand)
      const normal=add(d,a.rail,-dot(d,a.rail))
      return add(v,unit(normal),9.2*Math.min(1,Math.max(0,(67-len(normal))/28)))
    }
    for(const o of m.meshes)if(o.group==='hand')o.verts=o.verts.map(wrap)
    for(const o of m.lines)if(o.group==='hand')o.path=o.path.map(wrap)
  }
  return m
}
function studyCamera({yaw,elevation},models){
  const a=yaw*rad,h=elevation*rad
  const depth=[Math.sin(a)*Math.cos(h),-Math.cos(a)*Math.cos(h),Math.sin(h)]
  const right=[Math.cos(a),Math.sin(a),0],up=cross(depth,right)
  const project=p=>[dot(right,p),-dot(up,p),dot(depth,p)]
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const m of models)for(const obj of m.meshes)for(const p of obj.verts){
    const [x,y]=project(p)
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  return {project,cx:(l+r)/2,cy:(t+b)/2,size:Math.max(r-l,b-t)}
}
const cache=new Map()
export function scene(name,t){
  if(!cache.has(name)){
    const [yaw,elevation]=cameras[name]
    cache.set(name,studyCamera({yaw,elevation,pad:1},[raw(name,0),raw(name,1)]))
  }
  const m=raw(name,t),cam=cache.get(name),factor=2140/cam.size
  const toFrame=p=>{
    const [u,v,z]=cam.project(p)
    return [(u-cam.cx)*factor,-z*factor,(cam.cy-v)*factor]
  }
  for(const o of m.meshes)o.verts=o.verts.map(toFrame)
  for(const l of m.lines)l.path=l.path.map(toFrame)
  m.audit={id:bindings.find(x=>x.variant===name).id,yaw:cameras[name][0],elevation:cameras[name][1],scale:factor}
  return m
}
const distance=(a,b)=>len(sub(a,b))
const ensure=(ok,why)=>{if(!ok)throw Error(why)}
const range=a=>[Math.min(...a),Math.max(...a)].map(n=>Number(n.toFixed(3)))
export function validate(){
  const stats={}
  let maxError=0
  const exact=(a,b)=>{maxError=Math.max(maxError,Math.abs(a-b))}
  for(const name of variants){
    const fixed=m=>m.meshes.filter(o=>['base','frame'].includes(o.group))
    const start=raw(name,0),end=raw(name,1)
    ensure(JSON.stringify(fixed(start))===JSON.stringify(fixed(end)),name+' changed frame')
    const knees=[],ankles=[],elbows=[],wrists=[],step=[],fingers=[]
    for(const m of [start,end]){
      const digits=m.meshes.filter(o=>o.tag==='finger')
      ensure(digits.length===10,name+' hand geometry')
      for(const [j,g] of m.pose.arms.entries()){
        for(const f of digits.slice(j*5,j*5+5)){
          const r=Math.min(...f.verts.map(pt=>len(cross(sub(pt,g.hand),g.rail))))
          fingers.push(r)
          const target=name==='jlx'?25.4:16.5
          ensure(r>target-6&&r<target+1.5,name+' digital grip '+r)
        }
      }
    }
    let prev
    const base=motion(name,0)
    for(let i=0;i<=100;i++){
      const {parts,p}=motion(name,i/100)
      for(const [j,g] of parts.entries()){
        const a=p.arms[j],l=p.legs[j]
        exact(distance(a.elbow,a.S),322)
        exact(distance(a.elbow,a.wrist),267)
        exact(distance(a.wrist,a.hand),67)
        exact(distance(a.hand,g.hand),0)
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(distance(l.ankle,l.sole),76)
        exact(distance(add(l.sole,l.toe,68),g.center),0)
        exact(dot(sub(l.heel,g.center),l.normal),0)
        exact(dot(sub(l.tip,g.center),l.normal),0)
        if(g.bearing)exact(distance(g.hand,g.bearing),distance(base.parts[j].hand,g.bearing))
        if(g.eye){
          exact(distance(g.eye,g.pivot),919)
          exact(distance(g.drive,g.joint),381)
          exact(distance(g.pin,g.joint),850)
        }
        if(g.slide)exact(g.slide[2]+g.bar[2],2066)
        if(g.r)exact(dot(sub(g.center,g.r),l.normal),25.4)
        if(name==='rope'&&(j===0||i===0||i===100))exact(Math.hypot(a.hand[0],a.hand[1]-449),0)
        if(prev)step.push(distance(a.elbow,prev.arms[j].elbow),distance(l.knee,prev.legs[j].knee))
        knees.push(l.flex)
        ankles.push(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad)
        elbows.push(a.flex)
        wrists.push(a.bend)
      }
      prev=p
    }
    ensure(Math.min(...knees)>10&&Math.max(...knees)<130&&Math.min(...ankles)>60&&Math.max(...ankles)<118,name+' leg limits '+range(ankles))
    ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145&&Math.max(...wrists)<24,name+' arm limits')
    ensure(Math.max(...step)<27,'link discontinuity '+name+' '+Math.max(...step))
    stats[name]={kneeDegrees:range(knees),ankleDegrees:range(ankles),elbowDegrees:range(elbows),wristDegrees:range(wrists),jointTravelMm:range(step),fingerRadiiMm:range(fingers)}
  }
  ensure(maxError<.001,'rig error '+maxError)
  return {samples:505,maxError,stats}
}

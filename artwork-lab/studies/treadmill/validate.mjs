import {len, sub, dot, cross, mix} from '../../renderer/geometry.mjs'
import {setup} from './belt.mjs'
import {pose} from './stride.mjs'

const distance=(a,b)=>len(sub(a,b))
const range=values=>[Math.min(...values),Math.max(...values)].map(n=>Number(n.toFixed(3)))
const ensure=(ok,reason)=>{if(!ok)throw Error(reason)}
export function verify(variants,scene){
  let maxArmError=0,maxLegError=0,maxContactError=0,maxBarError=0
  const flex=[],knees=[],ankles=[],bend=[],strideCheck={}
  for(const name of variants){
    const b=setup(name)
    const a=scene(name,0),z=scene(name,1)
    const geometry=m=>m.meshes.filter(o=>['base','frame','bar'].includes(o.group))
    ensure(JSON.stringify(geometry(a))===JSON.stringify(geometry(z)),name+' changed equipment')
    for(const m of [a,z]){
      const fingers=m.meshes.filter(o=>o.tag==='finger')
      ensure(fingers.length===10,name+' missing fingers')
      if(b.push){
        const bars=m.meshes.filter(o=>o.tag==='rail-grip')
        ensure(bars.length===2,name+' missing grips')
        for(const [i,bar] of bars.entries()){
          const {hand,rail}=m.pose.arms[i]
          for(const pt of bar.verts){
            const r=len(cross(sub(pt,hand),rail))
            ensure(Math.abs(r-16.5)<.001,name+' grip geometry')
          }
          for(const f of fingers.slice(5*i,5*i+5)){
            const r=Math.min(...f.verts.map(pt=>len(cross(sub(pt,hand),rail))))
            ensure(r>11&&r<17.5,name+' digital contact')
          }
        }
      }
    }
    const contacts=[],gaps=[]
    let previous
    for(let i=0;i<=100;i++){
      const p=pose(b,i/100)
      let stance=0
      for(const [index,l] of p.legs.entries()){
        maxLegError=Math.max(maxLegError,Math.abs(distance(l.hip,l.knee)-434),Math.abs(distance(l.ankle,l.knee)-435),
          Math.abs(distance(l.sole,l.ankle)-76),Math.abs(distance(l.heel,l.tip)-274))
        knees.push(l.flex)
        ankles.push(l.ankleAngle)
        const gap=q=>q[2]-b.surface(q[1])
        const closest=Math.min(gap(l.heel),gap(l.tip))
        maxContactError=Math.max(maxContactError,Math.abs(closest-l.clearance))
        if(closest<.01)stance++
        for(let j=0;j<=12;j++){
          const q=mix(l.heel,l.tip,j/12)
          ensure(Math.abs(q[1])<=b.dy*b.length/2&&Math.abs(q[0])+57<b.width/2,name+' shoe outside belt')
          ensure(gap(q)>-.001,name+' sole entered tread')
        }
        if(previous)gaps.push(distance(l.ankle,previous.legs[index].ankle))
      }
      contacts.push(stance)
      for(const [j,arm] of p.arms.entries()){
        maxArmError=Math.max(maxArmError,Math.abs(distance(arm.S,arm.elbow)-322),
          Math.abs(distance(arm.wrist,arm.elbow)-267),Math.abs(distance(arm.wrist,arm.hand)-67))
        flex.push(arm.flex)
        bend.push(arm.bend)
        if(b.push){
          const {hand,start,end,rail}=b.rails[j]
          ensure(dot(rail,arm.rail)>.99999&&distance(hand,start)>57&&distance(hand,end)>57,name+' grasp orientation')
          maxBarError=Math.max(maxBarError,distance(hand,arm.hand))
        }
      }
      if(b.harness){
        ensure(p.ties.length===2,name+' tethers')
        p.ties.forEach(([eye,hook],j)=>{
          ensure(distance(hook,b.hooks[j])<.001&&distance(eye,p.belt)<150&&hook[1]<eye[1],name+' belt clip')
        })
      }
      previous=p
    }
    ensure(contacts[0]>0&&contacts[100]>0,name+' endpoint lacks support')
    if(name.endsWith('walk'))ensure(Math.min(...contacts)>0,name+' airborne during walk')
    if(!b.push&&!name.endsWith('walk'))ensure(contacts.includes(0),name+' missing flight phase')
    ensure(Math.max(...gaps)<25,name+' ankle discontinuity')
    strideCheck[name]={machine:b.code,supportRange:range(contacts),ankleStepMm:range(gaps)}
  }
  ensure(Math.max(maxArmError,maxLegError,maxContactError,maxBarError)<.001,'rig error')
  ensure(Math.min(...flex)>10&&Math.max(...flex)<145&&Math.max(...bend)<24,'arm limits')
  ensure(Math.min(...knees)>9&&Math.max(...knees)<140&&Math.min(...ankles)>66&&Math.max(...ankles)<122,'leg limits')
  return {samples:variants.length*101,maxArmError,maxLegError,maxContactError,maxBarError,
    elbowDegrees:range(flex),kneeDegrees:range(knees),ankleDegrees:range(ankles),wristDegrees:range(bend),strideCheck}
}

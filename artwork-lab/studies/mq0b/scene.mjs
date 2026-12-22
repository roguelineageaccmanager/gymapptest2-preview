import { X,Model,sub,len } from '../../renderer/geometry.mjs'
import { machine as original } from '../../machines/mnlc.mjs'
import { athlete } from '../../character/figure.mjs'
import { geometry } from '../pulldowns/scene.mjs'
import { avg,checkArms,checkFingers,meshPoints,ensure } from '../pulldowns/quality.mjs'
import { checkRoute,hardware,machine,outlet } from './machine.mjs'

export const variants=['neutralhandle','vbar','mediumhandle','widehandle']
export const views={
  full:{yaw:-48,elevation:21,pad:1.074},
  detail:{yaw:0,elevation:60,t:.062,groups:['body','arm','hand','bar','link','lead']},
}

const high=outlet(395,2010)
function bench(m) {
  // A separate padded saddle has its own floor contacts. The MQ0B itself
  // has no integrated seat. Retain the approved knee and pad geometry.
  const source=new Model()
  original(source,[0,0,1800])
  for(const o of source.meshes) {
    if(o.group==='base'&&o.verts.every(p=>p[1]<300))m.meshes.push(o)
    if(o.group==='frame'&&o.verts.every(([x,y,z])=>Math.abs(x)<290&&Math.abs(y-167)<67&&Math.abs(z-660)<67))
      m.meshes.push({...o,group:'base'})
  }
  m.group='base'
  m.tube([[0,-351,75],[0,224,75]],[31,60],161,X,.62)
  m.rod([-205,-351,36],[205,-351,36],31,150)
  for(const s of [-1,1]) {
    m.block([s*184,-351,13],[60,74,26],65,9,.6)
    m.block([s*43,224,13],[76,85,26],65,9,.6)
  }
}
function setup(v,t,m) {
  if(!variants.includes(v))throw Error('Unknown seated adjustable pulley setup')
  const {center,line,right,pose}=geometry(v,t)
  const parts=hardware(m,high,v,center,line.run.up,right)
  return {parts,pose}
}
export function scene(v,t) {
  const m=new Model()
  const {parts,pose}=setup(v,t,m)
  machine(m,parts.run)
  bench(m)
  athlete(m,pose)
  m.pose=pose
  m.audit={outlet:high.h,eye:parts.eye,contacts:parts.contacts.map(c=>c.hand),loadRise:parts.run.lift}
  return m
}
export function validate() {
  const checks=[]
  for(const v of variants) {
    let prev,travel,step=0,error=0,bend=0
    const lift=[]
    for(let i=0;i<=100;i++) {
      const {parts,pose}=setup(v,i/100,null)
      const arms=checkArms(pose,parts.contacts,prev)
      error=Math.max(error,arms.err,checkRoute(parts.run))
      step=Math.max(step,arms.step)
      bend=Math.max(bend,...pose.arms.map(a=>a.bend))
      prev=pose
      ensure(!i||parts.run.lift>lift.at(-1),'stack load reversal')
      lift.push(parts.run.lift)
    }
    for(const t of [0,views.detail.t,1]) {
      const m=scene(v,t)
      checkFingers(m)
      const end=avg(meshPoints(m,'cable').slice(-16))
      ensure(len(sub(end,avg(meshPoints(m,'lead').slice(-24))))<.001,'lead seam')
      for(const s of [-1,1]) {
        const points=meshPoints(m,'leg').filter(([x])=>s*x>0)
        ensure(Math.min(...points.map(p=>p[2]))===0,'floor contact')
        const gap=points.filter(([x,y,z])=>Math.abs(x)>75&&Math.abs(x)<275&&z>400&&Math.abs(y-167)<70)
        ensure(Math.abs(Math.min(...gap.map(([,y,z])=>Math.hypot(y-167,z-660)))-65)<1,'restraint contact')
      }
    }
    travel=lift.at(-1)-lift[0]
    checks.push({v,samples:101,travel,step,error,bend})
  }
  return {samples:variants.length*101,checks}
}

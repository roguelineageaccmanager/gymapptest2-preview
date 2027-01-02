import {Model,add,sub,X,Z,len,dot} from '../../renderer/geometry.mjs'
import {motion,bearing,length} from './motion.mjs'
import {equipment} from './hardware.mjs'
import {runner} from '../treadmill/runner.mjs'
import {checkArms,checkFingers} from '../pulldowns/quality.mjs'

export const variants=['overhand','neutral','dip','triceps']
export const detailVariants=['overhand','neutral']
export const views={
  full:{yaw:-29,elevation:16,pad:1.088},
  detail:{yaw:-6,elevation:54,pad:1.112,t:.33,groups:['body','arm','hand','bar','shorts']}
}
export function scene(name,t){
  if(!variants.includes(name))throw Error('Unknown MB91 setup')
  const m=new Model(),q=motion(name,t)
  equipment(m,q)
  runner(m,q.p)
  m.audit={machine:'MB91',pad:q.pad,contacts:q.contacts.map(g=>g.hand)}
  return m
}
const distance=(a,b)=>len(sub(a,b))
const ensure=(ok,why)=>{if(!ok)throw Error(why)}
const range=a=>[Math.min(...a),Math.max(...a)].map(n=>Number(n.toFixed(3)))
function checkPad(m){
  const [x,y,z]=m.audit.pad
  const gap=[]
  for(const s of [-1,1]){
    const all=m.meshes.filter(o=>['leg','shin'].includes(o.group)).flatMap(o=>o.verts)
    const points=all.filter(p=>(p[0]-x)*s>0&&Math.abs(p[0]-x)<206&&Math.abs(p[1]-y)<135)
    gap.push(Math.min(...points.map(p=>p[2]-z)))
  }
  return gap
}
export function validate(){
  const stats={}
  let maxError=0
  const exact=(a,b)=>{maxError=Math.max(maxError,Math.abs(a-b))}
  const fixed=m=>JSON.stringify(m.meshes.filter(o=>['frame','bar','dipbar','stack'].includes(o.group)))
  const frame=fixed(scene('overhand',0))
  for(const name of variants){
    const elbows=[],wrists=[],step=[],gap=[],height=[]
    for(const t of [0,views.detail.t,1]){
      const m=scene(name,t)
      ensure(frame===fixed(m),'changed station')
      checkFingers(m)
      gap.push(...checkPad(m))
    }
    let prev
    const base=motion(name,0)
    for(let i=0;i<=100;i++){
      const {p,contacts,axle,pad}=motion(name,i/100)
      const arms=checkArms(p,contacts,prev)
      step.push(arms.step)
      height.push(pad[2])
      exact(distance(axle,bearing),length)
      exact(distance(add(axle,Z,137),pad),0)
      for(const j of contacts.keys()){
        const a=p.arms[j],l=p.legs[j]
        exact(distance(a.hand,base.contacts[j].hand),0)
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(distance(l.ankle,l.sole),76)
        exact(dot(sub(l.knee,pad),X),l.s*121)
        elbows.push(a.flex)
        wrists.push(a.bend)
      }
      prev=p
    }
    ensure(base.pull?height.at(-1)>height[0]+400:height.at(-1)<height[0]-175,'assistance direction')
    ensure(gap.every(n=>Math.abs(n)<.1),name+' knee support')
    stats[name]={elbowDegrees:range(elbows),wristDegrees:range(wrists),jointTravelMm:range(step),cushionOffsetMm:range(gap),padTravelMm:range(height)}
  }
  ensure(maxError<.001,'rig error '+maxError)
  return {samples:404,maxError,stats}
}

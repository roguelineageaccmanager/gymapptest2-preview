// MB82 open side. Rotate the complete installation and athlete as one unit
// around the vertical axis. All camera, scale and left/right conventions stay fixed.
import assert from 'node:assert/strict'
import {entries,scene as station} from './station.mjs'
import {moveMeshes,checkBody} from '../../library/athlete.mjs'
import {checkIron} from '../../library/iron.mjs'
import {add} from '../../renderer/geometry.mjs'

const slug=id=>id.replaceAll(' ','-')
const entriesByKey=new Map(entries.map(e=>[slug(e.id),e]))
export const variants=Array.from(entriesByKey.keys())
export const idByVariant=Object.fromEntries(entries.map(e=>[slug(e.id),e.id]))
assert.equal(variants.length,22)
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','bar','brace']}}
export const detailTime=v=>entriesByKey.get(v).cfg.clean ? 1 : .625
const turn=([x,y,z])=>[-x,-y,z]
const placed=(part,keys)=>({...part,...Object.fromEntries(keys.map(k=>[k,turn(part[k])]))})
const mean=points=>points.reduce((p,q)=>add(p,q,1/points.length),[0,0,0])
const near=(x,y,tol=.001)=>assert(Math.abs(x-y)<tol,'Expected '+y+', got '+x)
const round=x=>Math.round(x*1000)/1000
const point=p=>p.map(round)
function clearance(m,h){
 let gap=Infinity
 for(const o of m.meshes)if(['body','shorts','leg','shin','arm'].includes(o.group)){
  for(const [,y,z] of o.verts)gap=Math.min(gap,Math.hypot(y,z-h)-15)
 }
 return gap
}
export function scene(v,t) {
 const item=entriesByKey.get(v)
 assert(item&&Number.isFinite(t)&&t>=0&&t<=1,'Unknown MB82 pose')
 const {cfg}=item,m=station(item,t)
 moveMeshes(m,turn)
 const p=m.pose
 p.hip=turn(p.hip)
 p.arms=p.arms.map(a=>placed(a,['S','elbow','wrist','hand','direction','rail']))
 p.legs=p.legs.map(l=>placed(l,['hip','knee','ankle','heel','sole','tip','normal','toe']))
 // The handles on the fixed rack are used only during the supine hip raise.
 if(!cfg.lift)for(const obj of m.meshes)if(obj.group==='brace')obj.group='support'
 const {shaftHeight:h,stopHeight:stop}=m.audit
 m.audit={exercise_id:item.id,t,shaftHeight:round(h),stopHeight:round(stop),
  stopClearance:round(h-106-stop-76),shaftClearance:round(clearance(m,h)),
  support:cfg.lift?'hands on fixed returns, feet on moving bar':cfg.single?'one working hand':'both hands on moving bar',
  contacts:p.arms.filter(a=>!cfg.single||a.s===1).map(a=>point(a.hand)),
  wristBend:p.arms.map(a=>round(a.bend)),soles:p.legs.map(l=>point(l.sole)),
  plateCentres:[[-781,0,round(h)],[781,0,round(h)]],plateDiameter:450}
 return m
}
function check(m,cfg){
 checkBody(m)
 checkIron(m,cfg.single?[1]:[-1,1])
 const {shaftHeight:h,stopClearance,shaftClearance}=m.audit
 assert(stopClearance>0&&h+106<2157,'Shaft exceeds guides')
 assert(shaftClearance>=-.6,'Shaft and body approximation '+shaftClearance)
 if(cfg.squat)assert(shaftClearance<2,'Bar has left upper back')
 const sliders=m.meshes.filter(o=>o.tag==='slider')
 assert.equal(sliders.length,2)
 for(const [i,s] of [1,-1].entries()){
  const c=mean(sliders[i].verts)
  near(c[0],s*650);near(c[1],0);near(c[2],h)
  // The sleeve, cap and collar precede the wheel in the same tagged assembly.
  const sections=m.meshes.filter(o=>o.tag==='plate'&&o.verts[0][0]*s>0).slice(4)
  assert(sections.length>1)
  let radius=0,minX=Infinity,maxX=-Infinity
  for(const part of sections)for(const [x,y,z] of part.verts){
   radius=Math.max(radius,Math.hypot(y,z-h))
   minX=Math.min(minX,x);maxX=Math.max(maxX,x)
  }
  near(radius,225,.002);near((minX+maxX)/2,s*781)
 }
 for(const l of m.pose.legs){
  if(cfg.lift){near(l.sole[2],h-15);near(l.sole[1],0)}
  else if(cfg.split&&l.s<0)near(l.tip[2],421)
  else if(cfg.lunge&&l.s<0)near(l.tip[2],0)
  else if(cfg.pistol&&l.s<0)assert(l.sole[2]>200)
  else if(cfg.calf)assert(l.sole[2]>85)
  else if(cfg.angle<0)near(l.sole[2],559)
  else near(l.sole[2],0)
 }
}
export function validate(){
 const report={}
 for(const v of variants){
  const {cfg}=entriesByKey.get(v)
  let stop,start,previous,mxWrist=0,minGap=Infinity,minStop=Infinity,fixed
  for(let n=0;n<=8;n++){
   const m=scene(v,n/8)
   try{check(m,cfg)}catch(error){throw new Error(v+' at '+n+'/8. '+error.message,{cause:error})}
   const {shaftHeight:h,stopHeight,shaftClearance,stopClearance,wristBend}=m.audit
   const rack=m.meshes.filter(o=>o.group==='support'||o.group==='brace')
   if(!n){stop=stopHeight;start=h;fixed=rack}
   else {
    near(stopHeight,stop)
    assert.deepEqual(rack,fixed)
    const sign=(cfg.squat&&!cfg.calf||cfg.bench&&!cfg.shrug||cfg.stiff||cfg.seated)?-1:1
    assert((h-previous)*sign>0,v+' bar reverses')
   }
   previous=h
   minGap=Math.min(minGap,shaftClearance)
   mxWrist=Math.max(mxWrist,...wristBend)
   minStop=Math.min(minStop,stopClearance)
  }
  report[v]={samples:9,id:idByVariant[v],startHeight:start,finishHeight:previous,travelMm:round(Math.abs(previous-start)),maxWrist:mxWrist,minStopGapMm:minStop,minShaftBodyGapMm:minGap}
 }
 return report
}

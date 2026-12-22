import { X,Model,add,sub,mul,len,unit,rad } from '../../renderer/geometry.mjs'
import { solveArm,drawSeated } from '../../character/articulated.mjs'
import { arm } from '../../character/figure.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'
import { checkRoute,hardware,machine,outlet } from '../mq0b/machine.mjs'
import { checkArms,checkFingers,meshPoints,avg,ensure } from '../pulldowns/quality.mjs'
import { fixedArm } from '../cablework/scene.mjs'
import { hip,legs,resting,armAtSide } from './knees.mjs'

export const variants=['lat-handle','lat-softhandle','row-handle','row-softhandle','high-rope','high-handles']
export const views={
  full:{yaw:68,elevation:24,pad:1.074},
  detail:{yaw:-159,elevation:23,t:.43,groups:['body','arm','hand','link','lead','bar','shorts']},
}
const sides=[-1,1]
const distance=(a,b)=>len(sub(a,b))
const direction=a=>[0,Math.sin(a),-Math.cos(a)]
function drawUnit(m,run,x) {
  const layer=new Model()
  machine(layer,run)
  m.meshes.push(...layer.meshes.map(o=>({...o,verts:o.verts.map(p=>add(p,X,x))})))
}
function unitAt(m,o,id,offset,center,up,axis,opts) {
  const layer=m?new Model():null
  const parts=hardware(layer,o,id,add(center,X,-offset),up,axis,opts)
  if(m) {
    drawUnit(m,parts.run,offset)
    m.meshes.push(...layer.meshes.map(o=>({...o,verts:o.verts.map(p=>add(p,X,offset))})))
  }
  for(const c of parts.contacts)c.hand=add(c.hand,X,offset)
  return parts
}
export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown kneeling setup '+v)
  const [action,id]=v.split('-')
  const lat=action==='lat',pair=id==='handles',rope=id==='rope',single=!(pair||rope)
  const o=outlet(lat?705:1160,lat?2010:1850)
  const reach=[single?0:24-48*t,24-48*t],drop=[single?14:7+12*t,7+12*t]
  const shoulder=s=>[s*197,reach[(s+1)/2],hip[2]+548-drop[(s+1)/2]]
  const arms=[],contacts=[],runs=[]
  if(rope) {
    const up=unit([0,.82,.62]),d=unit([0,.55,-1]),spread=118+50*t
    const h=[0,569-344*t,1320-316*t]
    const center=add(add(h,d,-57),up,Math.sqrt(183**2-(spread-19)**2))
    const parts=unitAt(m,o,id,0,center,up,X,{down:d,spread})
    runs.push(parts.run)
    for(const c of parts.contacts) {
      contacts.push(c)
      arms.push(solveArm(shoulder(c.s),c.s,{...c,pole:[c.s*448,-185,918],wristLimit:23}))
    }
  } else {
    if(single) {
      arms.push(resting(shoulder(-1)))
      contacts.push(null)
    }
    for(const s of single?[1]:sides) {
      const S=shoulder(s)
      const theta=(lat?134-149*t:105-126*t)*rad
      const ang=(lat?154-34*t:130-13*t)*rad
      const lateral=s*(lat?29:pair?81+38*t:48+23*t)
      const E=add(add(S,X,lateral),direction(theta),Math.sqrt(upper**2-lateral**2))
      const up=direction(ang)
      const hand=add(E,up,fore+handLength)
      const turn=(pair?58+18*t:lat?52*t:180*t)*rad
      const axis=add(mul(X,Math.cos(turn)),[0,Math.cos(ang),Math.sin(ang)],-s*Math.sin(turn))
      const center=add(hand,up,id==='softhandle'?158:118)
      const parts=unitAt(m,o,pair?'handle':id,pair?s*435:232,center,up,axis,{side:s})
      const c=parts.contacts[0]
      contacts.push(c)
      arms.push(fixedArm(S,E,c))
      runs.push(parts.run)
    }
  }
  return {runs,contacts,p:{hip,lean:0,reach,drop,legs,arms,t}}
}
export function scene(v,t) {
  const m=new Model()
  const {p,runs,contacts}=geometry(v,t,m)
  drawSeated(m,{...p,arms:[]})
  for(const a of p.arms) {
    if(a.rest)armAtSide(m,a.S)
    else arm(m,a)
  }
  m.pose=p
  m.audit={outlets:runs.map(r=>r.o.h),contacts:contacts.map(c=>c?.hand??null),loadRise:runs.map(r=>r.lift)}
  return m
}
export function validate() {
  const checks=[]
  for(const id of variants) {
    const lift=[],flex=[],bend=[]
    let step=0,error=0,prev
    for(let i=0;i<=100;i++) {
      const {runs,p,contacts}=geometry(id,i/100,null)
      const arms=checkArms(p,contacts,prev)
      step=Math.max(step,arms.step)
      for(const r of runs) {
        error=Math.max(error,arms.err,checkRoute(r))
        ensure(!i||r.lift>lift.at(-1),'stack direction '+id)
      }
      flex.push(...p.arms.map(a=>a.flex));bend.push(...p.arms.map(a=>a.bend))
      lift.push(runs[0].lift)
      prev=p
    }
    for(const t of [0,views.detail.t,1]) {
      const m=scene(id,t)
      checkFingers(m)
      const cables=m.meshes.filter(o=>o.group==='cable'),leads=m.meshes.filter(o=>o.group==='lead')
      ensure(cables.length===(id==='high-handles'?2:1),'independent outlets')
      for(const [i,c] of cables.entries())
        ensure(distance(avg(c.verts.slice(-16)),avg(leads[i].verts.slice(-24)))<.001,'cable seam')
      for(const s of sides) {
        const points=meshPoints(m,'shin').filter(([x])=>s*x>0)
        for(const foot of [true,false])
          ensure(Math.abs(Math.min(...points.filter(p=>(p[1]<-300)===foot).map(p=>p[2])))<.001,'knee or shoe contact')
      }
    }
    checks.push({id,samples:101,travel:lift.at(-1)-lift[0],step,error,
      flex:[Math.min(...flex),Math.max(...flex)],bend:Math.max(...bend)})
  }
  return {samples:variants.length*101,checks}
}

import { X,Y,Model,add,sub,mul,len,unit,ortho,rad,dot } from '../../renderer/geometry.mjs'
import { solveLeg,solveArm,drawSeated } from '../../character/articulated.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'
import { cableAttachment } from '../accessories/cable.mjs'
import { checkRoute,hardware,machine,outlet } from '../mq0b/machine.mjs'
import { checkArms,checkFingers,meshPoints,avg,ensure } from '../pulldowns/quality.mjs'

const sides=[-1,1]
export const hip=[0,0,936]
export const legs=sides.map(s=>solveLeg(add(hip,X,s*94),s,{sole:[s*163,-10,0],toe:[s*.085,1,0]}))
const flex=(a,b)=>Math.acos(Math.min(1,Math.max(-1,dot(unit(a),unit(b)))))/rad
const forward=a=>[0,Math.sin(a),-Math.cos(a)]
const distance=(a,b)=>len(sub(a,b))

export const variants=[
  'push-rope','push-bar','push-vbar','reversepush-bar','reversepush-ezbar',
  'curl-bar','curl-ezbar','reversecurl-bar','reversecurl-ezbar','hammer-rope',
  'straight-bar','straight-rope','shrug-bar','face-rope','face-longrope',
]
export const views={
  full:{yaw:-119,elevation:19,pad:1.074},
  detail:{yaw:176,elevation:13,groups:['body','arm','hand','link','lead','bar','shorts']},
}
export const detailTime=v=>v.startsWith('face')?.50:v.startsWith('straight')?.34:.46
export const torso=(s,lean,reach,drop)=>[s*197,548*Math.sin(lean*rad)+reach,hip[2]+548*Math.cos(lean*rad)-drop]

// Resolve the forearm length at a fixed elbow and a prescribed rail. No IK
// pole drift is permitted on elbow-only movements such as the strict curl.
function forearm(e,x,axis,f) {
  let lo=120,hi=fore+handLength,q
  for(let i=0;i<32;i++) {
    const d=(lo+hi)/2
    q=add(add(e,X,x-e[0]),f,d)
    const w=ortho(sub(q,e),axis)
    if(distance(e,add(q,w,-handLength))>fore)hi=d
    else lo=d
  }
  return q
}
export function fixedArm(S,E,c) {
  const {s,hand,palm,rail}=c
  const direction=ortho(sub(hand,E),rail),wrist=add(hand,direction,-handLength)
  return {s,S,hand,elbow:E,rail,palm,direction,wrist,flex:flex(sub(E,S),sub(wrist,E)),bend:flex(sub(wrist,E),direction)}
}

export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown cable setup '+v)
  const [action,id]=v.split('-')
  const straight=action==='straight',shrug=action==='shrug',face=action==='face'
  const curl=['curl','reversecurl','hammer'].includes(action),low=curl||shrug
  const neutral=id.endsWith('rope'),reverse=action==='reversepush'||action==='curl'
  const lean=straight?10:face?-6:low?0:4
  const reach=face?28-50*t:0,drop=shrug?8-59*t:face?14*t:13
  const shoulder=s=>torso(s,lean,reach,drop)
  const o=outlet(face?1210:straight?1130:low?(neutral?550:495):843,face?1630:low?260:2000)
  const ang=(straight?112-91*t:shrug?21:curl?(neutral?40+99*t:26+113*t):109-86*t)*rad
  const f=forward(ang)
  const theta=(straight?94-91*t:shrug?10:curl?9:id==='vbar'?17:13)*rad
  const elbow=s=>{
    const dx=s*(straight||shrug?23:neutral?18:35)
    return add(add(shoulder(s),X,dx),forward(theta),Math.sqrt(upper**2-dx**2))
  }
  const up=unit(face?Y:low?[0,.49,-1]:straight?[0,.76,1]:[0,.62,1])
  const down=face?[0,0,-1]:mul([0,-Math.cos(ang),-Math.sin(ang)],low?-1:1)
  const spread=face?105+(id==='longrope'?130:80)*t:straight?114+63*t:low?144+13*t:100+73*t
  const options={palm:reverse?-1:1,spread,down}
  const {contacts:[c]}=cableAttachment(null,id,[0,0,0],up,X,options)
  const h=face?[-spread,598-408*t,1489+96*t]:forearm(elbow(-1),c.hand[0],c.rail,f)
  const center=sub(h,c.hand),parts=hardware(m,o,id,center,up,X,options)
  const arms=parts.contacts.map(c=>{
    const s=c.s
    if(neutral)c.palm=low?-s:s
    if(face)return solveArm(shoulder(s),s,{...c,pole:[s*611,36,1495],wristLimit:22})
    return fixedArm(shoulder(s),elbow(s),c)
  })
  return {parts,center,p:{hip,lean,reach,drop,legs,arms,t}}
}
export function scene(v,t) {
  const m=new Model()
  const {parts,p}=geometry(v,t,m)
  machine(m,parts.run)
  drawSeated(m,p)
  m.audit={outlet:parts.run.o.h,eye:parts.eye,contacts:parts.contacts.map(c=>c.hand),loadRise:parts.run.lift}
  return m
}
export function validate() {
  const checks=[]
  for(const id of variants) {
    const lift=[],flex=[],bend=[]
    let step=0,error=0,prev
    for(let i=0;i<=100;i++) {
      const {parts,p}=geometry(id,i/100,null)
      const arms=checkArms(p,parts.contacts,prev)
      step=Math.max(step,arms.step)
      error=Math.max(error,arms.err,checkRoute(parts.run))
      flex.push(...p.arms.map(a=>a.flex));bend.push(...p.arms.map(a=>a.bend))
      ensure(!i||parts.run.lift>lift.at(-1),'stack direction '+id)
      lift.push(parts.run.lift)
      prev=p
    }
    for(const t of [0,detailTime(id),1]) {
      const m=scene(id,t)
      checkFingers(m)
      const end=avg(meshPoints(m,'cable').slice(-16))
      ensure(distance(end,avg(meshPoints(m,'lead').slice(-24)))<.001,'cable seam')
      for(const s of sides) {
        const points=meshPoints(m,'shin').filter(([x])=>s*x>0)
        ensure(Math.abs(Math.min(...points.map(p=>p[2])))<.001,'shoe contact')
      }
    }
    checks.push({id,samples:101,travel:lift.at(-1)-lift[0],step,error,
      flex:[Math.min(...flex),Math.max(...flex)],bend:Math.max(...bend)})
  }
  return {samples:variants.length*101,checks}
}

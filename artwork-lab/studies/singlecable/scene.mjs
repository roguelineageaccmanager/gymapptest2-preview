import { X,Y,Z,Model,add,sub,mul,len,unit,rad,dot } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { solveArm,drawSeated } from '../../character/articulated.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'
import { cableAttachment } from '../accessories/cable.mjs'
import { checkRoute,hardware,machine,outlet } from '../mq0b/machine.mjs'
import { checkArms,checkFingers,meshPoints,avg,ensure } from '../pulldowns/quality.mjs'
import { hip,legs,torso,fixedArm } from '../cablework/scene.mjs'
import { idle,drawIdle } from './free.mjs'

const options=['handle','softhandle','singlerope']
export const variants=['push','reversepush','curl','straight','face','row','across'].flatMap(action=>
  options.slice(0,['curl','reversepush','row'].includes(action)?2:3).map(id=>action+'-'+id))
export const views={
  full:{yaw:-113,elevation:19,pad:1.074},
  detail:{yaw:-154,elevation:15,groups:['body','arm','hand','link','lead','bar','shorts']},
}
export const detailTime=v=>v.startsWith('face')?.43:v.startsWith('straight')?.34:.46
const distance=(a,b)=>len(sub(a,b))

// Rotate the complete moving column around the athlete for a cross-body
// draw. The other exercises align the outlet with the working shoulder.
function assembly(m,v,t) {
  const [action,id]=v.split('-')
  const across=action==='across',straight=action==='straight'
  const curl=action==='curl',row=action==='row',face=action==='face'
  const rope=id==='singlerope',reverse=action==='reversepush'||curl
  const lean=straight?10:face?-6:curl||row?0:4
  const reach=[0,face||row?28-50*t:0],drop=[14,face?14*t:13]
  const S=torso(1,lean,reach[1],drop[1])
  const o=outlet(face?1210:straight?1130:curl?530:row?1180:across?1170:843,face?1630:curl?260:row?1110:2000)
  const turn=across?32*rad:0,u=[Math.cos(turn),Math.sin(turn),0],w=[-Math.sin(turn),Math.cos(turn),0]
  const origin=across?[0,0,0]:[224,0,0]
  const worldDir=([x,y,z])=>add(add(mul(u,x),w,y),Z,z)
  const world=p=>add(origin,worldDir(p))
  const local=p=>[dot(sub(p,origin),u),dot(sub(p,origin),w),p[2]]
  const ang=(straight?112-91*t:curl?28+111*t:109-86*t)*rad
  const theta=(straight?94-91*t:curl?8:13)*rad
  const E=add(add(S,X,27),[0,Math.sin(theta),-Math.cos(theta)],Math.sqrt(upper**2-27**2))
  const up=unit(face||row?Y:curl?[0,.49,-1]:straight?[0,.76,1]:[0,.62,1])
  const right=(face||row)&&!rope?Z:X
  const down=face||row?mul(Z,-1):[0,-Math.cos(ang),-Math.sin(ang)]
  const opts={side:1,down}
  const {contacts:[c]}=cableAttachment(null,id,[0,0,0],up,right,opts)
  const h=face?[209,597-423*t,1490+96*t]:row?[214,631-448*t,1280-132*t]:
    add(E,worldDir([0,Math.sin(ang),-Math.cos(ang)]),fore+handLength)
  const center=sub(local(h),c.hand)
  const layer=m?new Model():null
  const parts=hardware(layer,o,id,center,up,right,opts)
  if(m) {
    machine(layer,parts.run)
    m.meshes.push(...layer.meshes.map(obj=>({...obj,verts:obj.verts.map(world)})))
    m.cable=layer.cable
  }
  const contact=parts.contacts[0]
  contact.hand=world(contact.hand)
  contact.rail=worldDir(contact.rail)
  contact.palm=reverse||((face||row)&&!rope)?-1:1
  const active=face||row?solveArm(S,1,{...contact,pole:face?[611,36,1495]:[314,-256,1070],wristLimit:23}):
    fixedArm(S,E,contact)
  const resting=idle(torso(-1,lean,0,14))
  const p={hip,lean,reach,drop,legs,arms:[resting,active],t}
  return {parts,p,eye:world(parts.eye)}
}
export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown cable setup '+v)
  return assembly(m,v,t)
}
export function scene(v,t) {
  const m=new Model()
  const {parts,p,eye}=geometry(v,t,m)
  drawSeated(m,{...p,arms:[]})
  drawIdle(m,p.arms[0])
  arm(m,p.arms[1])
  m.pose=p
  m.audit={outlet:parts.run.o.h,eye,contacts:[p.arms[1].hand],rest:p.arms[0].hand,loadRise:parts.run.lift}
  return m
}
export function validate() {
  const checks=[]
  for(const id of variants) {
    const lift=[],flex=[],bend=[]
    let step=0,error=0,prev
    for(let i=0;i<=100;i++) {
      const {parts,p}=geometry(id,i/100,null)
      const arms=checkArms(p,[null,parts.contacts[0]],prev)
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
      for(const s of [-1,1]) {
        const points=meshPoints(m,'shin').filter(([x])=>s*x>0)
        ensure(Math.abs(Math.min(...points.map(p=>p[2])))<.001,'shoe contact')
      }
    }
    checks.push({id,samples:101,travel:lift.at(-1)-lift[0],step,error,
      flex:[Math.min(...flex),Math.max(...flex)],bend:Math.max(...bend)})
  }
  return {samples:variants.length*101,checks}
}

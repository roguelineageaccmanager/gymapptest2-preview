import { X,Model,add,sub,unit,rad } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { drawSeated } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { cableAttachment } from '../accessories/cable.mjs'
import { outlet } from '../mq0b/machine.mjs'
import { hip,legs,torso,fixedArm } from '../cablework/scene.mjs'
import { idle,drawIdle } from '../singlecable/free.mjs'
import { audit,checkMotion,column,direction,handAt } from './column.mjs'

export const variants=['bayes-handles','bayes-handle','bayes-softhandle','extend-rope','extend-bar','extend-ezbar']
export const views={
  full:{yaw:131,elevation:9,pad:1.074},
  detail:{yaw:149,elevation:11,groups:['body','arm','hand','link','lead','bar','shorts']},
}
export const detailTime=v=>v.startsWith('bayes')?.62:.35

export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown rear cable setup '+v)
  const [action,id]=v.split('-')
  const curl=action==='bayes',pair=id==='handles',single=curl&&!pair,rope=id==='rope'
  const lean=curl?4:6,drop=curl?13:0,reach=0
  const shoulder=s=>torso(s,lean,reach,drop)
  const theta=(curl?-22:181)*rad,ang=(curl?-4+113*t:287-92*t)*rad
  const dx=curl?60:rope?-12:id==='ezbar'?18:0
  const elbow=s=>add(add(shoulder(s),X,s*dx),direction(theta),Math.sqrt(upper**2-dx**2))
  const arms=[],contacts=[],parts=[]
  const o=outlet(pair?1060:curl?820:1130,curl?251:326)
  if(single) {
    arms.push(idle(shoulder(-1)))
    contacts.push(null)
  }
  for(const s of single?[1]:pair?[-1,1]:[-1]) {
    const attachment=pair?'handle':id
    const up=unit(curl?[0,-.96,-1]:[0,-.68,-1])
    const opts={side:s,down:[0,-Math.cos(ang),-Math.sin(ang)],spread:125+46*t}
    const {contacts:[c]}=cableAttachment(null,attachment,[0,0,0],up,X,opts)
    const h=handAt(elbow(s),pair?s*317:curl?elbow(s)[0]:c.hand[0],c.rail,direction(ang))
    const station=column(180,[curl?s*(pair?435:257):0,0,0])
    const part=station.attach(m,o,attachment,sub(h,c.hand),up,X,opts)
    parts.push(part)
    for(const contact of part.contacts) {
      contact.palm=curl?-1:rope?contact.s:1
      contacts.push(contact)
      arms.push(fixedArm(shoulder(contact.s),elbow(contact.s),contact))
    }
  }
  return {parts,contacts,p:{hip,lean,reach,drop,legs,arms,t}}
}
export function scene(v,t) {
  const m=new Model()
  const {p,parts,contacts}=geometry(v,t,m)
  drawSeated(m,{...p,arms:[]})
  for(const a of p.arms) {
    if(a.rest)drawIdle(m,a)
    else arm(m,a)
  }
  m.pose=p
  m.audit=audit(parts,contacts)
  return m
}
export const validate=()=>checkMotion({variants,geometry,scene,detailTime})

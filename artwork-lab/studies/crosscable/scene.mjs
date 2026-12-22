import { Y,Model,add,sub,mul,len,unit,cross,rad,dot } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { drawSeated } from '../../character/articulated.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'
import { outlet } from '../mq0b/machine.mjs'
import { ensure } from '../pulldowns/quality.mjs'
import { hip,legs,torso,fixedArm } from '../cablework/scene.mjs'
import { audit,checkMotion,column } from '../reversecable/column.mjs'
import { openArm,strap,checkCuffs } from './strap.mjs'

const options=['handle','softhandle','cuff']
export const variants=['high-handles','iron-handles','y-handles',
  ...['lateral','rear'].flatMap(a=>options.map(id=>a+'-'+id))]
export const views={
  full:{yaw:176,elevation:18,pad:1.074},
  detail:{yaw:154,elevation:14,groups:['body','arm','hand','band','link','lead','bar','shorts']},
}
export const detailTime=v=>v.startsWith('high')?.79:v.startsWith('iron')?.67:v.startsWith('rear')?.50:.36
const across=(s,a,y)=>[s*Math.sin(a*rad)*Math.sqrt(1-y*y),y,-Math.cos(a*rad)*Math.sqrt(1-y*y)]
const horizontal=(s,a,z)=>[s*Math.sin(a*rad)*Math.sqrt(1-z*z),Math.cos(a*rad)*Math.sqrt(1-z*z),z]

export function suspended(m,station,o,S,E,F,id,s,rail,palm=-1) {
  const hand=add(E,F,fore+handLength)
  const direct=unit(sub(station.point([0,o.y,o.h]),hand))
  const axis=rail||unit(cross(F,direct))
  ensure(len(axis)>.999,'grip axis')
  if(id==='cuff') {
    const a=fixedArm(S,E,{s,hand,rail:axis,palm})
    return {a,part:strap(m,station,o,a),contact:null}
  }
  const up=rail?unit(sub(direct,mul(rail,direct[1]))):direct
  const part=station.attach(m,o,id,add(hand,up,id==='softhandle'?158:118),up,axis,{side:s})
  const contact=part.contacts[0]
  contact.palm=palm
  return {a:fixedArm(S,E,contact),part,contact}
}

export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown paired setup '+v)
  const [action,id]=v.split('-')
  const high=action==='high',iron=action==='iron',rear=action==='rear',y=action==='y'
  const crossed=!(high||iron)
  const lean=0,drop=high?5:12,reach=rear?[-19-10*t,55-50*t]:0
  const arms=[],contacts=[],parts=[]
  for(const s of [-1,1]) {
    const S=torso(s,lean,rear?reach[(s+1)/2]:reach,drop)
    // Keep the opposite outlet and loaded cable in its own depth plane.
    const delta=crossed?s*(.07-.03*t):0
    const base=high?1150:iron?1140:rear?1120:1060
    const o=outlet(base,high?1594:iron?1970:rear?1950:248)
    const station=column((crossed?s:-s)*90,[0,high?17:iron?84:rear?750+135*s:450+72*s,0])
    let u,f
    if(high) {
      u=across(s,90,.053)
      f=across(s,102+127*t,0)
    } else if(iron) {
      u=across(s,97-82*t,.08)
      f=across(s,83-82*t,.13)
    } else if(rear) {
      u=horizontal(s,10+72*t,.14)
      f=horizontal(s,-8+65*t,.09-delta)
    } else {
      u=across(s,7+(y?134:95)*t,.19+delta)
      f=across(s,-18+(y?134:95)*t,.49+delta)
    }
    const E=add(S,u,upper)
    const {a,part,contact}=suspended(m,station,o,S,E,f,id==='handles'?'handle':id,s,high?Y:null,high?s:-1)
    parts.push(part)
    arms.push(a)
    contacts.push(contact)
  }
  return {parts,contacts,p:{hip,lean,reach,drop,legs,arms,t}}
}
function model(v,t) {
  const m=new Model()
  const {p,parts,contacts}=geometry(v,t,m)
  drawSeated(m,{...p,arms:[]})
  for(const a of p.arms) {
    if(v.endsWith('cuff'))openArm(m,a)
    else arm(m,a)
  }
  m.pose=p
  m.audit={...audit(parts,contacts),cuffs:parts.map(q=>q.center??null)}
  return m
}
// A half-turn on rear delts clears the crossing lines above the face.
export function scene(v,t) {
  const m=model(v,t)
  if(v.startsWith('rear')) {
    const turn=([x,y,z])=>[-x,-y,z]
    for(const o of m.meshes)o.verts=o.verts.map(turn)
    for(const l of m.lines)l.path=l.path.map(turn)
    m.audit.viewTurn=180
  }
  return m
}
function lineSpacing(v) {
  let gap=Infinity,hand=Infinity
  for(let i=0;i<=100;i++) {
    const {parts,p}=geometry(v,i/100,null)
    for(const j of [0,1]) {
      const a=parts[j],b=parts[1-j]
      const u=unit(sub(b.P,b.eye)),length=len(sub(b.P,b.eye))
      for(let k=0;k<=96;k++) {
        const q=add(a.eye,sub(a.P,a.eye),k/96)
        const h=Math.min(length,Math.max(0,dot(sub(q,b.eye),u)))
        gap=Math.min(gap,len(sub(q,add(b.eye,u,h))))
        hand=Math.min(hand,len(sub(q,p.arms[1-j].hand)))
      }
    }
  }
  ensure(gap>60&&hand>80,'crossover clearance '+v)
  return {gap,hand}
}
export function validate() {
  const config={geometry,scene:model,detailTime}
  const a=checkMotion({...config,variants:variants.filter(v=>!v.endsWith('cuff'))})
  const b=checkCuffs({...config,variants:variants.filter(v=>v.endsWith('cuff'))})
  const checks=[...a.checks,...b.checks].map(o=>({...o,separation:lineSpacing(o.id)}))
  return {samples:a.samples+b.samples,checks}
}

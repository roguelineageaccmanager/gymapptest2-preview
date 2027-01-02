import { Model,add,rad } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { drawSeated } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { outlet } from '../mq0b/machine.mjs'
import { hip,legs,torso } from '../cablework/scene.mjs'
import { idle,drawIdle } from '../singlecable/free.mjs'
import { audit,checkMotion,column } from '../reversecable/column.mjs'
import { suspended } from '../crosscable/scene.mjs'
import { openArm,checkCuffs } from '../crosscable/strap.mjs'

const options=['handle','softhandle','cuff']
export const variants=['external-handle','external-cuff',...['fly','behind'].flatMap(a=>options.map(id=>a+'-'+id))]
export const views={
  full:{yaw:157,elevation:16,pad:1.074},
  detail:{yaw:132,elevation:17,groups:['body','arm','hand','band','link','lead','bar','shorts']},
}
export const detailTime=v=>v.startsWith('external')?.61:v.startsWith('fly')?.62:.47
const across=(a,y)=>[Math.sin(a*rad)*Math.sqrt(1-y*y),y,-Math.cos(a*rad)*Math.sqrt(1-y*y)]
const horizontal=(a,z)=>[Math.sin(a*rad)*Math.sqrt(1-z*z),Math.cos(a*rad)*Math.sqrt(1-z*z),z]

export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown one-arm setup '+v)
  const [action,id]=v.split('-')
  const ext=action==='external',behind=action==='behind'
  const lean=0,drop=[14,11],reach=[0,ext?0:behind?-22:-14+36*t]
  const S=torso(1,lean,reach[1],drop[1])
  const o=outlet(ext?973:behind?1030:1220,ext?1155:behind?247:1420)
  const station=column(ext||behind?90:-90,[0,ext?295:behind?-484:-118,0])
  const u=ext?across(5,.12):behind?across(10+86*t,-.28):horizontal(74-80*t,-.04)
  const f=ext?horizontal(-43+89*t,0):behind?across(-8+86*t,-.31):horizontal(54-87*t,-.04)
  const E=add(S,u,upper)
  const {a,part,contact}=suspended(m,station,o,S,E,f,id,1)
  const arms=[idle(torso(-1,lean,0,14)),a]
  return {parts:[part],contacts:[null,contact],p:{hip,lean,reach,drop,legs,arms,t}}
}
function model(v,t) {
  const m=new Model()
  const {p,parts,contacts}=geometry(v,t,m)
  drawSeated(m,{...p,arms:[]})
  drawIdle(m,p.arms[0])
  if(v.endsWith('cuff'))openArm(m,p.arms[1])
  else arm(m,p.arms[1])
  m.pose=p
  m.audit={...audit(parts,contacts),cuff:parts[0].center??null}
  return m
}
export function scene(v,t) {
  const m=model(v,t)
  if(v.startsWith('behind')) {
    const turn=([x,y,z])=>[-x,-y,z]
    for(const o of m.meshes)o.verts=o.verts.map(turn)
    for(const l of m.lines)l.path=l.path.map(turn)
    m.audit.viewTurn=180
  }
  if(v.startsWith('external')) {
    // Left-hand demonstration keeps the source on the same side of all
    // full frames and retains the near hand in front of the body.
    const flip=([x,y,z])=>[-x,y,z]
    for(const o of m.meshes) {
      o.verts=o.verts.map(flip)
      const f=o.faces.slice()
      for(let j=0;j<f.length;j+=3) {
        const tmp=f[j]
        f[j]=f[j+1]
        f[j+1]=tmp
      }
      o.faces=f
    }
    for(const l of m.lines)l.path=l.path.map(flip)
    m.audit.viewMirror=true
  }
  return m
}
export function validate() {
  const config={geometry,scene:model,detailTime}
  const a=checkMotion({...config,variants:variants.filter(v=>!v.endsWith('cuff'))})
  const b=checkCuffs({...config,variants:variants.filter(v=>v.endsWith('cuff'))})
  return {samples:a.samples+b.samples,checks:[...a.checks,...b.checks]}
}

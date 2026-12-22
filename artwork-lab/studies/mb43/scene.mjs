import { Model,add,rad } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { drawSeated } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { hip,legs,torso } from '../cablework/scene.mjs'
import { audit,checkMotion } from '../reversecable/column.mjs'
import { suspended } from '../crosscable/scene.mjs'
import { openArm,checkCuffs } from '../crosscable/strap.mjs'
import { sweep } from '../mq0c/scene.mjs'
import { frame,side } from './machine.mjs'

const options=['handle','softhandle','cuff']
export const variants=['cross-handles',...['fly','low'].flatMap(a=>options.map(id=>a+'-'+id))]
export const views={
  full:{yaw:168,elevation:25,pad:1.074},
  detail:{yaw:145,elevation:17,groups:['body','arm','hand','band','link','lead','bar','shorts']},
}
export const detailTime=()=>.46
export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown MB43 setup '+v)
  const [action,id]=v.split('-')
  const up=action!=='fly',cross=action==='cross'
  const y=up?-573:-312
  const lean=up?2:0,drop=14,reach=12*t
  const arms=[],parts=[],contacts=[]
  for(const s of [-1,1]) {
    const S=torso(s,lean,reach,drop)
    const z=up?Math.sin((-52+(cross?53:64)*t)*rad):-.218
    const u=sweep(s,up?(cross?72:79)*(1-t):79-87*t,z)
    const f=sweep(s,up?(cross?51:58)*(1-t)-17*t:65-71*t,up?z+.115:.14)
    const E=add(S,u,upper)
    const {station,o}=side(s,y,up?226:1440)
    const {a,part,contact}=suspended(m,station,o,S,E,f,id==='handles'?'handle':id,s,null,1)
    arms.push(a)
    parts.push(part)
    contacts.push(contact)
  }
  if(m)frame(m,y)
  return {parts,contacts,p:{hip,lean,reach,drop,legs,arms,t}}
}
export function renderPose({parts,contacts,p},m,strap) {
  drawSeated(m,{...p,arms:[]})
  for(const a of p.arms) {
    if(strap)openArm(m,a)
    else arm(m,a)
  }
  m.pose=p
  m.audit={...audit(parts,contacts),cuffs:parts.map(q=>q.center??null)}
  return m
}
export function scene(v,t) {
  const m=new Model()
  return renderPose(geometry(v,t,m),m,v.endsWith('cuff'))
}
export function verify(config,variants) {
  const a=checkMotion({...config,variants:variants.filter(v=>!v.endsWith('cuff'))})
  const b=checkCuffs({...config,variants:variants.filter(v=>v.endsWith('cuff'))})
  return {samples:a.samples+b.samples,checks:[...a.checks,...b.checks]}
}
export const validate=()=>verify({geometry,scene,detailTime},variants)

import { X,Model,add,rad,spline } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { drawSeated,solveLeg } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { outlet } from '../mq0b/machine.mjs'
import { audit,checkMotion,column } from '../reversecable/column.mjs'
import { suspended } from '../crosscable/scene.mjs'

export const variants=['cross-handles']
export const views={
  full:{yaw:171,elevation:13,pad:1.074},
  detail:{yaw:148,elevation:19,groups:['body','arm','hand','band','link','lead','bar','shorts']},
}
export const detailTime=()=>.51
const sides=[-1,1]
const hip=[0,0,918]
const legs=sides.map(s=>solveLeg(add(hip,X,s*94),s,{sole:[s*158,s*153,0],toe:[s*.075,1,0]}))
export const sweep=(s,a,z)=>[s*Math.sin(a*rad)*Math.sqrt(1-z*z),Math.cos(a*rad)*Math.sqrt(1-z*z),z]
function bridge(m,y) {
  m.group='frame'
  const p=(x,d,z)=>[x,y+d,z]
  m.rod(p(-1189,0,2270),p(1189,0,2270),34,120)
  for(const s of sides) {
    const bend=data=>spline(data.map(([x,d,z])=>p(x*s,d,z)))
    m.tube(bend([[1030,0,2270],[965,0,2270],[720,245,2297],[568,281,2300],
      [418,242,2301],[324,0,2270]]),27,99)
    m.tube(bend([[414,0,2270],[314,-26,2270],[96,-196,2285],[18,-197,2286]]),23,120)
    m.rod(p(s*999,0,2270),p(s*1060,0,2270),44,91)
  }
  m.rod(p(-31,-197,2286),p(31,-197,2286),23,120)
}
export function geometry(v,t,m) {
  if(v!==variants[0]||!(t>=0&&t<=1))throw Error('Unknown crossover')
  const lean=8,drop=14,reach=18*t,arms=[],parts=[],contacts=[]
  for(const s of sides) {
    const S=add(hip,[197*s,548*Math.sin(lean*rad)+reach,548*Math.cos(lean*rad)-drop])
    const E=add(S,sweep(s,80-80*t,-.11-.31*t),upper)
    const F=sweep(s,59-82*t,-.15-.32*t)
    const station=column(-s*90,[0,-521,0])
    const {a,part,contact}=suspended(m,station,outlet(1083,1975),S,E,F,'handle',s,null,1)
    arms.push(a)
    parts.push(part)
    contacts.push(contact)
  }
  if(m)bridge(m,-521)
  return {parts,contacts,p:{hip,lean,reach,drop,legs,arms,t}}
}
function model(v,t) {
  const m=new Model()
  const {p,parts,contacts}=geometry(v,t,m)
  drawSeated(m,{...p,arms:[]})
  for(const a of p.arms)arm(m,a)
  m.pose=p
  m.audit=audit(parts,contacts)
  return m
}
// The supplied brief opens from joined hands, then returns under load.
export const scene=(v,t)=>model(v,1-t)
export const validate=()=>checkMotion({variants,geometry,scene:model,detailTime:v=>1-detailTime(v)})

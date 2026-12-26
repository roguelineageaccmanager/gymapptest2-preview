// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {open,send,reach,near,level} from './agent3-flexarms.mjs'
export const entries=[
 {"id":"chair leg extended stretch","k":6,"view":{"yaw":209,"elevation":18},"support":"Grip the seat on both sides. Straighten the right knee and open the hip while the other foot stays flat."},
 {"id":"chair lower back stretch","k":7,"view":{"yaw":151,"elevation":13},"support":"Left hand holds the edge of the chair. Right arm moves overhead during the side bend."},
 {"id":"chair upper body stretch","k":8,"view":{"yaw":111,"elevation":12},"support":"Grip both uprights of the backrest. Keep the feet planted and draw the chest forward."},
 {"id":"spinal stretch","k":56,"view":{"yaw":133,"elevation":18},"support":"Both hands behind the head. Turn the torso and reach one elbow inside the knee."},
 {"id":"overhead triceps extension","k":35,"view":{"yaw":118,"elevation":8},"support":"Both hands support a single dumbbell. Elbows extend while the upper arms remain high."},
 {"id":"standing towel triceps extension","k":67,"view":{"yaw":112,"elevation":11},"support":"Both grips on one end of the towel. Partner grips the other end to maintain tension."},
 {"id":"y raise","k":79,"view":{"yaw":49,"elevation":21},"support":"Feet planted behind the bench and chest braced on the angled pad. Straight arms lift two dumbbells into a Y."}
]

import {dumbbell,box} from './iron.mjs'
import {turn} from './agent3-flextrunk.mjs'
import {partner} from './agent3-flexpartner.mjs'
function chair(m){
 m.group='frame'
 const cy=-49,H=439
 m.block([0,cy,H-21],[468,449,42],132,10,.29,'seat')
 for(const s of both){
   for(const y of [146,-247]){
     const z=y<0?934:410
     m.block([s*209,y,z/2],[36,35,z],152,5,.31)
     m.block([s*209,y,11],[41,40,22],81,4,.31)
   }
   m.rod([s*222,-143,419],[s*222,101,419],16,84)
 }
 m.block([0,-251,849],[435,32,158],123,9,.31)
}
function seated(m,k,t){
 chair(m)
 const shift=k===8?122:0,lean=k===56?5+53*t:k===8?14*t:0
 const b=stance({hip:[0,shift,542],drop:k===6||k===7?16:0,x:k===56?189:120,lean,foot:s=>({sole:[s*(k===56?188:124),shift+442,0],toe:forward(0,s*7),kneePole:[s*132,752,626]})})
 if(k===6){
   const H=add(b.hip,X,94)
   b.legs[1]=freeLeg(H,1,arc(86+8*t,33*t),arc(5+86*t,33*t),83*t,33*t)
 }
 const arms=both.map(s=>{
   if(k===56)return reach(b,s,add(b.hip,rotate([s*61,-69,783],lean)),add(b.S(s),[s*271,160,20]),Y,s)
   if(k===8)return reachTo(b,s,[s*209,-247,779],Z,s,add(b.S(s),[s*174,-214,-311]),29)
   if(k===7){
     if(s>0)return swing(b,s,arc(135+52*t,61*s),arc(167+27*t,87*s),Y,-s)
     const root=add(b.hip,eye(sub(b.S(s),b.hip),Y,-27*t))
     const a=reachTo({...b,S:()=>root},s,[s*224,47,431],Y,-s,add(root,[s*98,-141,-281]),25)
     for(const key of ['S','elbow','hand','wrist'])a[key]=add(b.hip,eye(sub(a[key],b.hip),Y,27*t))
     for(const key of ['direction','rail'])a[key]=eye(a[key],Y,27*t)
     return a
   }
   return reachTo(b,s,[s*224,47,431],Y,-s,add(b.S(s),[s*96,-181,-276]),24)
 })
 send(m,b,arms,t,{ground:false,hands:k===56,head:k===56?12:0,audit:{seat:439}})
 near(b.legs[0].sole[2],0)
 if(k===7)turn(m,b,Y,-27*t)
 if(k===56){
   const pivot=b.hip,axis=rotate(Z,lean)
   moveMeshes(m,p=>add(pivot,eye(sub(p,pivot),axis,(-28-21*t)*Math.max(0,Math.min(1,dot(sub(p,pivot),axis)/250)))),['body'])
   moveMeshes(m,p=>add(pivot,eye(sub(p,pivot),axis,-28-21*t)),['arm','hand'])
   m.audit.hands=arms.map(a=>add(pivot,eye(sub(a.hand,pivot),axis,-28-21*t)))
 }
 return m
}
function extensions(m,k,t){
 const towel=k===67,b=stance({x:156}),a=towel?171+139*t:310-139*t
 const arms=both.map(s=>swing(b,s,unit([-.214*s,.049,1]),unit([-.212*s,sin(a),-cos(a)]),X,1))
 send(m,b,arms,t,{hands:false})
 const P=mix(arms[0].hand,arms[1].hand,.5)
 near(arms[0].hand[1],arms[1].hand[1])
 if(!towel){
   const u=unit([0,-.55*sin((a-171)/139*180),1])
   const q=d=>add(P,u,d)
   m.group='bar'
   m.rod(q(-213),q(41),16,159)
   for(const d of [47,-205]){
     m.rod(q(d-23),q(d+23),101,86)
     m.rod(q(d-27),q(d+27),71,104)
     m.rod(q(d-29),q(d+29),32,144)
   }
   m.audit.axis=u
 }else{
   const Q=add(P,[0,-828,-476])
   m.group='cable'
   for(const s of both){
     const u=add(P,X,73*s),v=add(Q,X,73*s)
     m.rod(u,v,17,134,'towel')
     m.rod(add(u,X,-62),add(u,X,62),16,135)
     m.rod(add(v,X,-62),add(v,X,62),16,135)
   }
   m.tube([P,Q],[71,9],157,X,.41)
   const helper=stance({hip:[0,-1543,896],lean:24,foot:s=>({sole:[s*171,-1614,0],toe:forward(0,7*s),kneePole:[s*185,-1320,620]})})
   partner(m,helper,both.map(s=>add(Q,X,73*s)),{t,hands:false,head:-20})
   m.audit.towel={P,Q,length:dist(P,Q)}
 }
 return m
}
// Angled PG04 configuration, same back pad, separate seat, pivot, spine and foot supports.
function incline(m,t){
 const angle=47,b=stance({hip:[0,0,687],lean:angle,foot:s=>({sole:[200*s,-576,0],toe:forward(0,s*11),kneePole:[210*s,-75,310]})})
 const arms=both.map(s=>{
   const d=arc(7+125*t,s*(26+11*t))
   return swing(b,s,add(d,X,s*.092),d,forward(0,s*27),-s)
 })
 send(m,b,arms,t,{hands:false,head:-16})
 for(const a of arms)dumbbell(m,a)
 const normal=rotate(Y,angle),up=rotate(Z,angle)
 const gap=Math.max(...m.meshes.find(o=>o.group==='body').verts.map(p=>dot(normal,sub(p,b.hip))))
 const axis=add(b.hip,normal,gap+32)
 const C=z=>add(axis,up,z)
 m.group='frame'
 box(m,C(143),[304,64,870],angle,95,16)
 box(m,add(C(126),normal,49),[175,39,839],angle,143)
 const pivot=C(-291),H=pivot[2]
 m.rod(add(pivot,X,-121),add(pivot,X,121),30,149)
 m.block([0,pivot[1]-209,H],[313,347,64],98,19,.32)
 m.block([0,pivot[1]-206,H-54],[177,347,39],138,8,.35)
 m.block([0,156,139],[68,1080,83],142,8,.36)
 for(const y of [-365,660]){
   m.block([0,y,64],[494,78,59],153,9,.37)
   for(const s of both)m.block([213*s,y,19],[91,89,38],78,6,.35)
 }
 m.tube([[0,553,153],add(C(279),normal,71)],[33,31],142,X,.39)
 m.tube([[0,-277,149],[0,pivot[1]-215,H-50]],[41,28],137,X,.39)
 m.tube([[0,-84,155],pivot],[34,30],138,X,.38)
 m.audit.padOffset=gap
 return m
}
export function scene({k},t){
 const m=new Model()
 if(k===35||k===67)return extensions(m,k,t)
 if(k===79)return incline(m,t)
 return seated(m,k,t)
}

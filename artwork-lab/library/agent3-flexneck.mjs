// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {open,send,reach,near,level} from './agent3-flexarms.mjs'
export const entries=[
 {"id":"isometric neck exercise front and back","k":22,"view":{"yaw":119,"elevation":12},"support":"Neutral head. Front and rear hand positions show the two separate resistance holds."},
 {"id":"isometric neck exercise sides","k":23,"view":{"yaw":149,"elevation":10},"support":"Neutral head. Left and right hands alternate at the temple."},
 {"id":"shoulder stretch","k":52,"view":{"yaw":171,"elevation":15},"support":"Left arm straight across the upper chest. The opposite forearm braces it."},
 {"id":"side neck stretch","k":53,"view":{"yaw":164,"elevation":9},"support":"The right hand rests against the top of the head as the neck bends right."},
 {"id":"side wrist pull","k":54,"view":{"yaw":165,"elevation":11},"support":"Right hand follows the left wrist from waist level to the upper chest."},
 {"id":"tricep side stretch","k":71,"view":{"yaw":149,"elevation":15},"support":"The left hand supports the right elbow as the arm passes in front of the chest."},
 {"id":"triceps stretch","k":72,"view":{"yaw":23,"elevation":11},"support":"Left palm braces the right elbow. The bent arm reaches down behind the head."}
]

import {wrist,waist} from './agent3-flextrunk.mjs'
export function scene({k},t){
 const m=new Model()
 const primary=k===71?1:-1
 const b=stance({x:152,reach:s=>[52,54,71].includes(k)&&s===primary?95:0})
 const side=k===53?25*t:0
 const P=add(b.hip,Z,605)
 let arms
 if(k===22){
   const h=s=>add(b.hip,[s*(54+97*sin(180*t)),38+110*cos(180*t),791+27*sin(180*t)])
   arms=both.map(s=>reach(b,s,h(s),add(b.S(s),[s*222,334*cos(180*t),-72]),Y,s))
 }else if(k===23){
   arms=both.map(s=>{
     const h=add(b.hip,[s*138,57,796])
     const d=s<0?t:1-t
     return reach(b,s,add(h,[s*(151*d+88*sin(180*d)),86*d+162*sin(180*d),-682*d]),add(b.S(s),[s*303,101-201*d,-141]),Y,s)
   })
 }else if(k===53){
   const h=add(P,eye([-45,66,273],Y,side))
   arms=[rest(b,-1),reach(b,1,h,add(b.S(1),[255,133,310]),Y,-1)]
 }else if(k===72){
   const U=unit([.16-.46*t,.15,.98]),F=unit([-.24,-.58,-.8])
   const a=swing(b,1,U,F,X,1)
   const target=add(a.elbow,[23,13,38])
   arms=[reach(b,-1,target,add(b.S(-1),[-33,146,295]),Y,1),a]
 }else{
   const s=primary,A=b.S(s)
   const u=forward(k===54?-52+49*t:k===71?-24+41*t:-18+21*t,-s*(k===54?49+16*t:55+15*t))
   const v=k===54?forward(16-7*t,-s*(20+49*t)):k===71?forward(32+11*t,-s*83):u
   const a=swing(b,s,u,v,Z,s)
   const target=k===54?add(a.wrist,[8,36,-14]):add(a.elbow,[0,44,-31])
   const other=reach(b,-s,target,add(b.S(-s),[-s*142,98,-315]),X,-s)
   arms=s===1?[a,other].reverse():[a,other]
 }
 for(const a of arms)if(k===53&&a.s===1||k===72&&a.s===-1){
   arms[0].curl=true
   a.rail=ortho(Y,a.direction)
   a.palm=k===53?1:-1
 }
 send(m,b,arms,t,{audit:{side}})
 if(k===53)moveMeshes(m,p=>add(P,eye(sub(p,P),Y,side*Math.min(1,Math.max(0,(p[2]-P[2]+25)/91)))),['body'])
 return m
}

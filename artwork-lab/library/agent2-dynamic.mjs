// Distinct load paths per vendor/free-exercise-db.js, queried by the exact guide ID.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,mul,cross,unit,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,dist,blend,rest} from './athlete.mjs'
import {dumbbell} from './agent2-iron.mjs'
import {guard} from './agent2-gate.mjs'
import {turnBody} from './agent2-torso.mjs'
import {flat} from './agent2-bb-support.mjs'
import {checkIron} from './iron.mjs'
export const entries=guard([
 ['dumbbell clean',125,15],['dumbbell seated one leg calf raise',-115,14],
 ['dumbbell side bend',-155,11],['spell caster',165,19]
].map(([id,yaw,elevation])=>({id,view:{yaw,elevation}})))
export function scene({id},t){
 const m=new Model()
 let b,arms,sides=both
 if(id==='dumbbell clean'){
   const k=Math.min(1,t/.49),q=Math.max(0,(t-.49)/.51)
   const lean=61*(1-k),height=104+630-548*cos(61)
   b=stance({hip:[0,-298*(1-k),blend(height,932,k)-105*sin(q*180)**2],lean,x:176,drop:-24*sin(180*q)})
   arms=both.map(s=>{
     const h=add(b.S(s),[s*(138-29*q),20+147*q+160*sin(q*180),-630+695*q])
     return reachTo(b,s,h,Y,-s,add(b.S(s),[s*281,-205+500*q,-405]),27)
   })
   if(t===0)assert(Math.abs(arms[0].hand[2]-104)<.01)
 }else if(id==='dumbbell seated one leg calf raise'){
   const a=31*t,normal=rotate(Z,a),toe=rotate(Y,a)
   const edge=[-181,521,89],sole=add(edge,toe,-162)
   b=stance({hip:[0,0,555],lean:30,foot:s=>s<0?{sole,normal,toe,kneePole:[-194,389,1149]}:
     {sole:[186,392,0],toe:Y,kneePole:[219,446,942]}})
   flat(m,-131,true)
   m.group='support'
   m.block(add(edge,[0,45,-44.5]),[271,117,89],102,10)
   const p=mix(b.legs[0].knee,b.legs[0].hip,.16)
   const h=add(p,Z,202)
   const a0=reachTo(b,-1,h,Z,1,add(b.S(-1),[-152,-147,-309]),29)
   const a1=swing(b,1,[.35,-.18,-1],[-.12,.91,-.52],X,1)
   arms=[a0,a1]
   sides=[-1]
   assert(dist(add(sole,toe,162),edge)<1e-4)
 }else if(id==='dumbbell side bend'){
   b=turnBody(stance({x:202}),23*t,Y)
   const h=add(b.transform(add(b.hip,[151,18,136])),[0,36,0])
   arms=[swing(b,-1,[-.27-.13*t,.06,-1],[-.11-.08*t,.16,-1],Y,1),
     reachTo(b,1,h,Y,-1,add(b.S(1),[461,-101,-322]),29)]
   sides=[-1]
 }else{
   const angle=49-98*t
   b=turnBody(stance({x:304,lean:9}),angle,Z)
   const u=eye(X,Z,angle),forward=eye(Y,Z,angle)
   const F=add(mul(forward,.52),Z,-1)
   arms=both.map(s=>swing(b,s,add(F,u,s*.025),add(F,forward,.2),u,1))
 }
 for(const a of arms)if(sides.includes(a.s))dumbbell(m,a,id==='dumbbell clean')
 avatar(m,b,arms,t,{head:-Math.min(23,b.lean*.6)})
 b.finish?.(m)
 checkIron(m,sides)
 return m
}

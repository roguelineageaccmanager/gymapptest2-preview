// Shared dumbbell. Both palms cup one head, with the thumbs either side
// of the neck. The second head remains below it, even in the overhead arc.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,mul,cross,unit,ortho,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,dist,blend} from './athlete.mjs'
import {dumbbell} from './agent2-iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {flat,adjustable} from './agent2-bb-support.mjs'
export const entries=guard([
 [20,115,22],[46,54,9],[47,128,26],[166,62,13],[168,124,13],
 [197,120,21],[39,129,16],[137,136,18],[206,139,14],[49,113,13]
].map(([i,yaw,elevation])=>({id:rows[i].id,i,view:{yaw,elevation}})))
function cup(m,b,t,center,pole,head=0){
 const arms=both.map(s=>reachTo(b,s,add(center,X,s*60),X,1,pole(s),30))
 const handle=add(center,Z,-53)
 dumbbell(m,{hand:handle,rail:Z})
 avatar(m,b,arms,t,{head})
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 m.group='hand'
 for(const {hand:H,wrist,s} of arms){
   assert(Math.abs(dist(H,add(handle,Z,53))-60)<.01)
   const p=(x,y,z)=>add(H,[s*x,y,z])
   m.tube([[...wrist,24,22],[...mix(wrist,H,.65),33,20],[...p(2,0,0),37,17],[...p(17,0,1),34,15]],20,255,Y,.85)
   for(let j=0;j<4;j++){
     const y=(j-1.5)*18,x=Math.sqrt(84**2-y*y)-60
     m.tube(spline([[4,y,3,10],[x,y,10,10],[x+10,y,22,10],[x+10,y,47,9],[x+9,y,55,3]].map(([u,v,z,r])=>[...p(u,v,z),r]),3),10,255,Y,1,16,'finger')
     if(j<3)m.line([p(x+13,y+9,13),p(x+18,y+9,22),p(x+17,y+9,42)],2.8,27,5)
   }
   m.tube(spline([[-9,-17,0,14],[-22,-16,1,13],[-32,-11,2,11],[-33,8,2,8],[-32,15,2,3]].map(([x,y,z,r])=>[...p(x,y,z),r]),3),12,255,null,1,20,'finger')
 }
 return m
}
export function scene({i},t){
 const m=new Model()
 if([20,47,197].includes(i)){
   const cross=i===197,bent=i===20
   const b=stance({hip:[0,0,cross?446:572],lean:cross?-78:-90,foot:s=>({sole:[s*238,cross?451:362,0],toe:Y,kneePole:[s*260,443,1116]})})
   flat(m,cross?-423:-368,cross)
   const r=bent?509+49*sin(180*t):i===47?566:624,ang=blend(9,bent?94:i===47?102:91,t)
   const center=add(b.S(1),[-197,-r*sin(ang),r*cos(ang)])
   return cup(m,b,t,center,s=>add(b.S(s),[s*(bent?435:368),-344,-229]),cross?-8:0)
 }
 if(i===46||i===166){
   const b=i===166?stance({hip:[0,-338,563],lean:-5}):stance({x:163})
   if(i===166)adjustable(m,b,true)
   const u=rotate(Z,-21),f=rotate(Z,-7-126*t)
   const center=add(add(add(b.S(1),X,-197),u,298),f,326)
   return cup(m,b,t,center,s=>add(b.S(s),[s*129,120,428]),8)
 }
 if(i===49){
   flat(m,-155,true)
   m.group='support'
   m.block([0,1050,187],[806,611,374],138,21)
   m.block([0,1050,371],[812,620,28],84,9)
   const q=sin(t*180),footT=t*t*(3-2*t)
   const b=stance({hip:[0,-92+951*t,558+459*q+419*t],lean:22+6*t,foot:s=>({
     sole:[s*173,317+691*footT,385*footT+403*q],toe:Y,kneePole:[s*228,788+706*t,1214+301*q]})})
   return cup(m,b,t,add(b.S(1),[-197,223,-4]),s=>add(b.S(s),[s*104,287,-472]))
 }
 if(i===168){
   const b=stance({x:259})
   const center=add(add(b.S(1),X,-197),arc(21+91*t),625)
   return cup(m,b,t,center,s=>add(b.S(s),[s*301,334,-321]))
 }
 if(i===206){
   const k=1-t
   const b=stance({hip:[0,-265*k,904-221*k],lean:58*k,x:329,turn:25})
   const center=add(add(b.S(1),X,-197),arc(-17+184*t),614)
   return cup(m,b,t,center,s=>add(b.S(s),[s*231,-65,-242]),-18*k)
 }
 const goblet=i===39
 const x=goblet?243:412,h=goblet?919:871
 const b=stance({hip:[0,-(goblet?234:155)*t,h-(goblet?406:280)*t],lean:(goblet?25:10)*t,x,turn:goblet?19:45,
  foot:s=>({sole:[s*x,0,0],toe:[s*sin(goblet?19:45),cos(goblet?19:45),0],kneePole:[s*(goblet?435:887),354,490]})})
 const center=add(b.S(1),[-197,goblet?226:135,goblet?-8:-606])
 return cup(m,b,t,center,s=>add(b.S(s),[s*158,goblet?249:-86,-430]),-b.lean*.42)
}

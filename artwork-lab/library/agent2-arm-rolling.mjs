import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize,seat} from './agent2-arm-support.mjs'
// Finger curls roll the shaft forward onto the distal digits. The standing
// roll keeps a level shaft while each wrist turns in the opposite phase.
export const entries=guard([
 record(53,130,19,{finger:true}),record(194,36,13,{rear:true}),record(210,144,15,{roll:true})
])
function turn(b,s,t){
 const H=add(b.S(s),[0,369,-319]),direction=forward(s*blend(-22,22,t))
 const R=add(H,direction,-67)
 const v=sub(R,b.S(s)),d=len(v)
 const a=Math.atan2(v[1],-v[2])-Math.acos((d*d+322**2-267**2)/(2*d*322))
 const U=[0,Math.sin(a),-Math.cos(a)]
 const arm=swing(b,s,U,sub(v,mul(U,322)),X,1,0,direction)
 assert(dist(arm.hand,H)<.001)
 return arm
}
export function scene({cfg:c},t){
 const m=new Model()
 const b=c.finger?stance({hip:[0,0,550],lean:52,foot:s=>({sole:[s*223,408,0],toe:forward(0,s*13),kneePole:[s*218,402,980]})}):stance({x:165})
 if(c.finger)seat(m,b)
 const arms=both.map(s=>{
   if(c.roll)return turn(b,s,t)
   if(c.rear)return swing(b,s,arc(-24),arc(-10),X,1,0,arc(blend(9,-42,t)))
   return swing(b,s,arc(-38),forward(-10),X,-1,0,forward(blend(-37,18,t)))
 })
 avatar(m,b,arms,t,{head:c.finger?-19:0})
 const contacts=arms.map(a=>{
   if(!c.finger)return a
   const roll=35*(1-t),H=add(a.hand,a.direction,roll)
   // Uncurl the proximal knuckles. The distal pads keep their original radius
   // against the metal. Leave wrist and base of the palm exactly in place.
   const extend=p=>{
     if(Math.sign(p[0])!==a.s)return p
     const u=dot(sub(p,a.hand),a.direction)
     const k=Math.max(0,Math.min(1,(u+67)/46))
     return add(p,a.direction,roll*k*k*(3-2*k))
   }
   moveMeshes(m,extend,['hand'])
   return {...a,hand:H}
 })
 bar(m,contacts,{half:c.rear?820:714,radius:c.rear?116:99})
 checkIron({...m,pose:{arms:contacts}})
 return m
}

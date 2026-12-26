import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize,seat} from './agent2-arm-support.mjs'
// Fixed elbow, forearm sweeps across the body. Underhand straight
// bar uses a narrower seated base so both elbows can brace naturally.
export const entries=guard([
 record(31,143,17,{spread:370}), record(159,132,22,{spread:253,bar:true}),
 record(170,158,24,{spread:347}),record(191,-147,18,{standing:true})
])
export function scene({cfg:c},t){
 const m=new Model(),x=c.spread
 const b=c.standing?stance({hip:[0,-187,840],x:264,lean:66}):
  stance({hip:[0,0,550],lean:c.bar?56:53,foot:s=>({sole:[s*x,418,0],toe:forward(0,s*21),kneePole:[s*x,402,980]})})
 if(!c.standing)seat(m,b)
 const arms=both.map(s=>{
  if(!c.bar&&s<0){
   const H=add(b.legs[0].knee,[0,-46,86])
   return reachTo(b,s,H,X,1,add(b.S(s),[-204,-320,-218]),27)
  }
  const dx=s*(c.standing?9:c.bar?-50:x-312),dy=c.standing?-13:c.bar?-119:-93
  const U=[dx,dy,-Math.sqrt(322**2-dx**2-dy**2)]
  const az=c.standing?-57:c.bar?0:-26
  const F=arc(blend(c.standing?10:c.bar?37:34,c.standing?131:c.bar?117:115,t),az)
  return swing(b,s,U,F,[cos(az),-sin(az),0],-1,c.bar?0:8*t)
 })
 if(!c.standing){
  const q=b.legs[1],e=arms[1].elbow,d=dist(e,mix(q.hip,q.knee,dot(sub(e,q.hip),unit(sub(q.knee,q.hip)))/434))
  assert(d>72&&d<118,'inner thigh '+d)
 }
 return finalize(m,b,arms,t,{held:c.bar?both:[1],barbell:c.bar&&{half:810,radius:118},head:-17})
}

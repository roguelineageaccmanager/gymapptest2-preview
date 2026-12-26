import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize} from './agent2-arm-support.mjs'
import {flatPad} from './agent2-arm-support.mjs'
export const entries=guard([
 record(7,115,41,{worlds:true}),record(32,150,9,{cuban:true}),
 record(104,162,20,{curl:true}),record(200,127,33,{tate:true})
])
export function scene({cfg:c},t){
 const m=new Model()
 const b=c.cuban?stance({x:155,drop:-24*Math.max(0,2*t-1)}):
   stance({hip:[0,0,565],lean:-90,foot:s=>({sole:[s*230,367,0],toe:Y,kneePole:[s*257,403,1280]})})
 if(!c.cuban)flatPad(m,-373,447,1260,310)
 const arms=both.map(s=>{
   if(c.worlds){
    // Wide horizontal arc, palms facing the ceiling, elbow slightly soft.
    const a=blend(20,178,t),f=a-10
    return swing(b,s,[s*sin(a),cos(a),.045],[s*sin(f),cos(f),.075],[cos(f),-s*sin(f),0],-1)
   }
   if(c.cuban){
    const press=Math.max(0,2*t-1),theta=blend(2,180,Math.min(1,2*t))
    const U=[s*cos(79*press),.036,sin(79*press)]
    const F=press?[-s*sin(10*press),.03*press,cos(10*press)]:arc(theta)
    return swing(b,s,U,F,X,1)
   }
   if(c.curl){
    const F=forward(blend(-28,101,t))
    return swing(b,s,[s*.36,.772,-.561],F,X,-1,-s*90*(1-t))
   }
   // The elbows flare out, the near dumbbell heads turn toward the sternum.
   const u=blend(13,52,t),f=blend(0,76,t)
   const a=swing(b,s,[s*sin(u),.155,cos(u)],[-s*sin(f),.137,cos(f)],[cos(f),0,s*sin(f)],1)
   assert(s*a.hand[0]>106)
   return a
 })
 return finalize(m,b,arms,t,{head:c.cuban?0:-6})
}

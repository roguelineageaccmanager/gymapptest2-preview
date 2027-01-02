import { X,Y,Z,Model,add,sub,mul,len,dot,cross,unit,mix,rad,spline } from '../../renderer/geometry.mjs'
import { solveSeated,drawSeated } from '../../character/articulated.mjs'
import { checkArms,checkFingers,meshPoints,ensure } from '../pulldowns/quality.mjs'
import { enclosure } from '../mnac/tower.mjs'

const sides=[-1,1]
export const variants=['overhand']
export const views={
  full:{yaw:136,elevation:17,pad:1.074},
  detail:{yaw:151,elevation:39,t:.6,groups:['body','arm','hand','link','bar','pad','shorts']},
}
const seat=448,hip=[0,5,seat+103],lean=-15
const up=[0,Math.sin(lean*rad),Math.cos(lean*rad)],front=cross(up,X)
const dist=(a,b)=>len(sub(a,b))

// The long members cross overhead. Each grip turns around the bearing
// above the opposite shoulder. The two arms have different upper levels.
function lever(s,t){
  const pivot=[-s*400,-184,1550],axis=up
  const angle=s*(14+34.0*t)*rad
  const rotate=d=>add(add(mul(d,Math.cos(angle)),cross(axis,d),Math.sin(angle)),axis,dot(d,axis)*(1-Math.cos(angle)))
  const map=([x,y,z])=>add(pivot,rotate(sub([s*x,y,z],pivot)))
  const inside=map([325,-18,936]),outside=map([517,-127,873])
  const rail=unit(mul(sub(outside,inside),s))
  const hand=mix(inside,outside,.49)
  return {s,pivot,axis,angle,map,inside,outside,hand,rail,palm:1,pole:[s*635,-326,876],wristLimit:22}
}
function setup(t){
  const hands=sides.map(s=>lever(s,t))
  const feet=sides.map(s=>({sole:[s*214,485,0],toe:[s*.14,1,0]}))
  const opts={hands,hip,lean,feet,reach:5+29*t,drop:16-8*t,t}
  return {hands,p:solveSeated(opts)}
}
export {setup,lever}

import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize,seat} from './agent2-arm-support.mjs'
import {flatPad} from './agent2-arm-support.mjs'
export const entries=guard([
 record(129,136,21,{kneel:true,down:true}), record(130,123,18,{kneel:true,down:true,bar:true}),
 record(131,126,17,{kneel:true,bar:true}), record(132,138,24,{kneel:true}),
 record(154,133,26,{bar:true,down:true,wide:true}), record(160,131,25,{down:true}),
 record(161,134,25), record(162,149,25,{single:true,down:true}), record(163,148,25,{single:true}),
 record(164,138,20,{bar:true}), record(165,141,21,{bar:true,down:true}), record(209,136,23,{bar:true,wide:true})
])
function kneel(){
 // Closed chain: choose a kneecap on the floor, then the hip and ankle on the
 // two bone-length spheres. Shoe roll brings the toes to the same floor.
 const k=[142,173,54],h=396,pitch=70
 const hip=[0,k[1]-Math.sqrt(434**2-48**2-(h-k[2])**2),h]
 const toe=rotate(Y,pitch),normal=rotate(Z,pitch),z=-toe[2]*198
 const y=k[1]-Math.sqrt(435**2-(z+76*normal[2]-k[2])**2)-76*normal[1]
 const b=stance({hip,lean:46,foot:s=>({sole:[s*k[0],y,z],toe,normal,kneePole:[s*k[0],k[1],k[2]]})})
 assert(Math.abs(b.legs[1].knee[2]-54)<.01)
 return b
}
export function scene({cfg:c},t){
 const m=new Model(), x=c.wide?255:c.single?236:214
 const b=c.kneel?kneel():stance({hip:[0,0,550],lean:51.6,foot:s=>({sole:[s*x,418,0],toe:forward(0,s*13),kneePole:[s*x,402,980]})})
 const arms=both.map(s=>{
  const dx=s*(c.kneel?16:x-208)
  const dy=c.kneel?15:c.wide?-194:-198
  const U=[dx,dy,-Math.sqrt(322**2-dx**2-dy**2)]
  const F=forward(c.kneel?0:-11)
  const loaded=!c.single||s>0
  const angle=loaded?blend(c.down?-28:-32,c.down?30:32,t):0
  return swing(b,s,U,F,X,loaded&&!c.down?-1:1,0,rotate(F,-angle))
 })
 const a=arms[1]
 if(c.kneel){
  const h=a.elbow[2]-43
  flatPad(m,a.elbow[1]+77,h,1080,244,true)
  assert(Math.abs(a.wrist[2]-h-43)<.01&&a.wrist[1]>a.elbow[1]+199)
 }else{
  seat(m,b)
  const knee=b.legs[1].knee
  // Distal forearm bears on the upper thigh just behind the knee.
  const shank=mix(b.legs[1].hip,knee,.73)
  const q=mix(a.elbow,a.wrist,(shank[1]-a.elbow[1])/(a.wrist[1]-a.elbow[1]))
  assert(dist(q,shank)>94&&dist(q,shank)<122,'forearm support '+dist(q,shank))
  assert(a.wrist[1]>knee[1]+54)
 }
 return finalize(m,b,arms,t,{held:c.single?[1]:both,barbell:c.bar&&{half:762,radius:118},head:-12})
}

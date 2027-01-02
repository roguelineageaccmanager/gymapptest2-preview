import {Model,add,sub,X,Y,Z,mul,dot,rad} from '../../renderer/geometry.mjs'
import {stance,reachTo,both,rotate,avatar} from '../../library/athlete.mjs'
import {tilt} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
export const hip=[0,0,622]
export function rig(v,t){
 const lower=v==='MNCC',total=v==='MNZP',lean=lower?26-33*t:-7+38*t
 const p=(x,y,z)=>add(hip,rotate([x,y,z],lean))
 const body=stance({hip,lean,foot:s=>({sole:[s*134,579,175],toe:tilt(9),normal:tilt(99),kneePole:[s*153,347,1067]})})
 const arms=both.map(s=>lower?
  reachTo(body,s,p(-139*s,160,452+64*s),tilt(65-lean),s,p(s*202,376,380+126*s),18):
  reachTo(body,s,p(155*s,285,364),tilt(130-lean),-s,p(258*s,300,222),18))
 const m=new Model()
 avatar(m,body,arms,t,{head:lower?0:9})
 shoes(m,m.pose)
 return {lower,total,lean,p,body,arms,m}
}


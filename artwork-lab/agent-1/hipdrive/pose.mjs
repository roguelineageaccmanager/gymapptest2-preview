import {add,sub,X,Y,Z,mul} from '../../renderer/geometry.mjs'
import {stance,reachTo,both,rotate,sin,cos} from '../../library/athlete.mjs'
import {tilt} from '../../studies/mg50/parts.mjs'
export const pivot=[0,-1185,649]
export const map=a=>p=>add(pivot,rotate(sub(p,pivot),-a))
export const low=[324,-46,215]
export const high=[324,-46,404]
const flat=936
const span=650
function pelvis(a,t) {
 const hand=map(a)(low),lean=61*(1-t),dy=-345*(1-t)-68*sin(180*t)
 const height=hand[2]+Math.sqrt(span**2-(low[0]-197)**2-(hand[1]-dy-548*sin(lean))**2)-548*cos(lean)
 return {height,dy,lean}
}
let l=0,h=39
for(let k=0;k<40;k++){const a=(l+h)/2;if(pelvis(a,1).height<flat)l=a;else h=a}
export function deadlift(t){
 const a=l*t,pt=map(a),body=stance({...pelvis(a,t),x:144,turn:9})
 const arms=both.map(s=>reachTo(body,s,pt([s*low[0],low[1],low[2]]),tilt(a-14),-s,add(body.S(s),[s*120,-450,-410]),20))
 return {a,pt,body,arms}
}

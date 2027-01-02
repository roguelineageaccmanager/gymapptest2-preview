import {Model,add,X,Z,unit} from '../../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,swing} from '../../library/athlete.mjs'
import {olympicBar} from './bar.mjs'
export const references=['https://www.strengthlog.com/romanian-deadlift/','https://www.technogym.com/en-INT/product/professional-bar-2200mm_BA10.html']
export const assumptions=['The placed frames follow the existing illustrated order, standing to lowered. The older guide text opens with a floor pickup.','The model softens the knees while keeping the shins near vertical. The bar stops above the floor, near mid-shin.']
export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export function pose(t){
 // Prescribe the tibia and femur angles. Lock the feet while the hips travel back.
 const lean=68*t,ankleX=125,kneeX=135
 const shank=3-t+1.5*sin(180*t),thigh=3+37*t
 const tibia=Math.sqrt(435**2-(kneeX-ankleX)**2),femur=Math.sqrt(434**2-(kneeX-94)**2)
 const knee=[kneeX,tibia*sin(shank),76+tibia*cos(shank)]
 const hip=[0,knee[1]-femur*sin(thigh),knee[2]+femur*cos(thigh)]
 const b=stance({hip,lean,foot:s=>({sole:[s*ankleX,0,0],toe:[s*sin(7),cos(7),0],normal:Z,kneePole:[s*kneeX,knee[1],knee[2]]})})
 const grip=273, dx=grip-197
 // Shaft centreline follows the thigh silhouette and clears the front of the knee.
 const trace=[130,110,93,78,66,59,61,73,97,102,84]
 const i=Math.min(9,Math.floor(t*10)),f=t*10-i
 const a=trace[i-1]??trace[0],p=trace[i],q=trace[i+1],d=trace[i+2]??trace[10]
 const y=p+.5*f*((q-a)+f*((2*a-5*p+4*q-d)+f*(3*p-3*q+d-a)))
 const yReach=y-b.S(1)[1], sagittal=Math.sqrt(589**2-dx**2)+67
 const down=[0,yReach,-Math.sqrt(sagittal*sagittal-yReach*yReach)]
 const arms=both.map(s=>{
   const arm=add(unit(down).map(k=>k*(sagittal-67)),X,s*dx)
   return swing(b,s,arm,arm,X,1,0,down)
 })
 const bar=[0,arms[0].hand[1],arms[0].hand[2]]
 return {b,arms,bar}
}
export const detail={yaw:28,elevation:61,roll:0,groups:['hand','arm','bar'],center:add(pose(1).arms[1].hand,[0,0,27]),size:247,t:1}
export function scene(t){
 const {b,arms,bar}=pose(t),m=avatar(new Model(),b,arms,t,{head:-.16*b.lean})
 olympicBar(m,bar)
 m.bar=bar
 return m
}

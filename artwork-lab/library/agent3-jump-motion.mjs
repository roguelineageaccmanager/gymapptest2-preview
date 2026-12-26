// Shared by the Agent 3 athletic drills. Dimensions in millimetres, +Y forward.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {solveLeg} from '../character/articulated.mjs'
export {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg}
export const spec=(id,yaw,elevation,support,cfg={},pad=1.085)=>({id,view:{yaw,elevation,pad},support,...cfg})
export const clamp=x=>Math.min(1,Math.max(0,x))
export const from=(t,a,b)=>clamp((t-a)/(b-a))
export const ease=x=>x*x*(3-2*x)
export const body=(hip,lean,drop=0)=>({hip,lean,drop,reach:0,S:s=>add(add(hip,rotate(Z,lean),548),[s*197,0,-drop])})
export const foot=(x,y,z,pitch=0,turn=0)=>({sole:[x,y,z+(pitch<0?-205:69)*sin(pitch)],toe:forward(pitch,turn),normal:forward(pitch+90,turn),kneePole:[x+Math.sign(x)*17,y+435,z+514]})
export const legs=(b,fn)=>b.legs=both.map(s=>solveLeg(add(b.hip,X,s*94),s,fn(s)))
export const airLeg=(b,s,U,F,pitch,spread=0)=>freeLeg(add(b.hip,X,s*94),s,axis(U,s*spread),axis(F,s*spread),pitch,4*s)
export const axis=(a,l=0)=>[sin(l),sin(a)*cos(l),-cos(a)*cos(l)]
export const sagittal=(b,s,U,F,width=9,out=4)=>swing(b,s,axis(U,s*width),axis(F,s*out),X,1,s*68)
export function lateral(b,s,a){
 return swing(b,s,[s*sin(a),.13,-cos(a)],[s*sin(a+4),.15,-cos(a+4)],Y,-s)
}
export function armDrive(b,s,k){
 return sagittal(b,s,-10+46*k,80+55*k,11,-4)
}
export function open(m,arms){
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 m.group='hand'
 for(const {s,wrist:w,direction:D,rail:U} of arms){
   const N=unit(cross(U,D)),pt=(x,y,z=0)=>add(add(add(w,U,s*x),D,y),N,z)
   m.skin(spline([[-16,22,19],[0,30,24],[40,40,20],[72,41,15],[87,38,12]].map(([y,r,z])=>[...pt(0,y),r,z])),U,N,255,.82)
   for(let j=0;j<4;j++){
     const x=(j-1.5)*20,length=[154,166,161,146][j]
     m.tube(spline([[74,11],[93,10],[length-18,9],[length-6,8],[length,3]].map(([y,r])=>[...pt(x*(1+(y-74)*.0019),y),r])),10,255,U,.88,16,'finger')
   }
   m.tube(spline([[29,-22,14],[47,-39,14],[61,-55,13],[71,-62,10],[80,-65,5]]
     .map(([y,x,r])=>[...pt(x,y,-4),r])),10,255,N,.89,16,'finger')
 }
}
export function draw(m,b,arms,t,{head=-b.lean*.55,hands=true,extra={}}={}){
 avatar(m,b,arms,t,{head})
 if(hands)open(m,arms)
 const lows=b.legs.map(l=>Math.min(l.heel[2],l.tip[2]))
 assert.ok(lows.every(a=>a>-.001),'shoe below surface '+lows)
 m.audit={soles:b.legs.map(l=>l.sole),lowest:lows,knees:b.legs.map(l=>l.knee),hands:arms.map(a=>a.hand),hip:b.hip,...extra}
 return m
}
export function dotFloor(m,p,yaw=0){
 m.group='base'
 const [x,y,z]=p
 m.tube([[x-165,y,z-4],[x+165,y,z-4]],[11,4],164,Y,.5)
}
export function cone(m,x,y,h=230){
 m.group='frame'
 m.block([x,y,9],[h*.76,h*.76,18],100,7,.35)
 m.skin([[13,.30],[.4*h,.21],[.42*h,.20],[.65*h,.151],[.98*h,.074],[h,.057]].map(([z,r])=>[x,y,z,h*r,h*r]),X,Y,132)
 m.skin([[.52,.185],[.65,.159]].map(([z,r])=>[x,y,z*h,h*r,h*r]),X,Y,206)
}

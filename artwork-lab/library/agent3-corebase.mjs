// Coordinate system for floor work, mm. +Y towards feet, +Z above floor.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline} from '../renderer/geometry.mjs'
import {stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye} from './athlete.mjs'
import {palms,freeLeg} from './agent3-pilot.mjs'
import {solveLeg} from '../character/articulated.mjs'
export {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert}
export const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
export const points=(m,groups)=>m.meshes.filter(o=>groups.includes(o.group)).flatMap(o=>o.verts)
export const low=o=>Math.min(...o.verts.map(p=>p[2]))
export const minZ=(m,groups)=>Math.min(...m.meshes.filter(o=>groups.includes(o.group)).map(low))
export const near=(a,b=0,tol=.005)=>assert.ok(Math.abs(a-b)<tol,'contact '+a+' vs '+b)
export const planted=(hip,y=410,x=136)=>stance({hip,foot:s=>({sole:[s*x,y,0],toe:forward(0,s*5),kneePole:[s*(x+8),320,1210]})}).legs
export const flatLeg=(hip,s,u=-3.165,v=u,w=90,az=0)=>freeLeg(add(hip,X,s*94),s,forward(u,az),forward(v,az),w,az)
export const entry=([id,kind,yaw,elevation,support,still=false])=>({id,kind,view:{yaw,elevation},support,still})
export const floor=(m,a=-995,b=886,w=800)=>{
 m.group='base'
 m.block([0,(a+b)/2,-7],[w,b-a,14],213,6,.145,'mat')
}
export function elevate(m,groups=['body','leg','shorts','shin','arm','hand']){
 const before={}
 for(const g of groups)before[g]=minZ(m,[g])
 assert.ok(Math.min(...Object.values(before))> -1.5,'floor '+JSON.stringify(before))
 return before
}
export function frog(hip,s,y=355){
 const sole=[0,y,70.2],normal=[s,0,0]
 return solveLeg(add(hip,X,94*s),s,{sole,toe:forward(20),normal,kneePole:[s*560,130,86]})
}
// In the upright local frame the skull rests just posterior to the torso line while supine.
// Body and arms follow the thorax, while the seat remains grounded at the pelvis.
export function torso(m,hip,legs,t,{angle=0,twist=0,lateral=0,arms='head',neck=0,rise=0,bed=0,anchor=0}={}){
 const b={hip,legs,lean:0,reach:0,drop:0,S:s=>add(hip,[s*197,0,548])}
 const dip=79.0702540781512*(1-smooth(angle/26))
 const roll=angle-90,base=anchor||Math.max(0,angle-20)
 const pivot=125,hinge=add(hip,rotate(Z,base-90),pivot)
 const orient=(p,f=1)=>rotate(eye(eye(p,Z,twist*f),Y,lateral*f),roll)
 const map=p=>add(hinge,orient(sub(sub(p,hip),[0,0,pivot])))
 const from=p=>add(hip,add([0,0,pivot],eye(eye(rotate(sub(p,hinge),-roll),Y,-lateral),Z,-twist)))
 const local=both.map(s=>{
   if(typeof arms==='function')return arms(b,s,dip,from)
   if(arms==='fold')return swing(b,s,[-s*.055,.65,-.79],[-s,-.095,.42+.19*s],Z,-s)
   if(arms==='long')return swing(b,s,[-s*.25,.015,1],[-s*.22,.027+s*.092,1],X,1)
   if(arms==='reach')return swing(b,s,[.1*s,.84,.75],[.08*s,.85,.67],X,1)
   const h=add(hip,[s*119,54-dip,762])
   const v=sub(h,b.S(s)),d=len(v),axis=unit(v),p=[s*292,305,-158]
   const l=(322**2-334**2+d*d)/(2*d)
   const u=add(mul(axis,l),unit(add(p,axis,-dot(p,axis))),Math.sqrt(322**2-l**2))
   return swing(b,s,u,sub(v,u),X,1)
 })
 avatar(m,b,local,t,{head:neck})
 moveMeshes(m,p=>{
   const d=sub(p,hip),z=d[2],f=smooth((z-42)/201)
   const pos=mix(add(hip,rotate(d,base-90)),map(p),f)
   pos[2]-=smooth((z-553)/128)*dip
   pos[2]-=2.72641033116*smooth((z-310)/100)*(1-smooth((z-490)/54))
   pos[2]=Math.max(bed,pos[2])
   return pos
 },['body'])
 moveMeshes(m,map,['arm','hand'])
 const pelvis=m.meshes.filter(o=>o.group==='shorts').slice(0,2)
 for(const o of pelvis)o.verts=o.verts.map(p=>add(hip,rotate(sub(p,hip),base-90)))
 const delta=bed+rise-Math.min(...pelvis.map(low))
 if(Math.abs(delta)>0.01)for(const o of pelvis)o.verts=o.verts.map(p=>add(p,Z,delta*smooth((hip[2]+20-p[2])/75)))
 m.pose.lean=roll
 m.pose.arms=local.map(a=>({...a,S:map(a.S),elbow:map(a.elbow),wrist:map(a.wrist),hand:map(a.hand),direction:orient(a.direction),rail:orient(a.rail)}))
 m.audit={seat:Math.min(...pelvis.map(low)),shoulders:m.pose.arms.map(a=>a.S),hands:m.pose.arms.map(a=>a.hand),heels:legs.map(l=>l.heel)}
 return {map,from,orient}
}

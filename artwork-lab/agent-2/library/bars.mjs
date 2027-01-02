import {Model,add,mul,X,Z,unit} from '../../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,swing,reachTo,arc,blend} from '../../library/athlete.mjs'
import {olympicBar} from '../next/bar.mjs'

const linear=(pts,t)=>{
 const q=t*(pts.length-1),i=Math.min(pts.length-2,Math.floor(q)),u=q-i
 const a=pts[i-1]??pts[i],b=pts[i],c=pts[i+1],d=pts[i+2]??c
 return b+.5*u*((c-a)+u*((2*a-5*b+4*c-d)+u*(3*b-3*c+d-a)))
}
// A straight arm with a wrist perpendicular to the shared shaft.
function hang(b,s,width,y){
 const dx=width/2-197,h=Math.sqrt(589**2-dx**2),dy=y-b.S(s)[1]
 const down=unit([0,dy,-Math.sqrt((h+67)**2-dy*dy)])
 const u=add(mul(down,h),X,s*dx)
 return swing(b,s,u,u,X,1,0,down)
}
function pull(t){
 const ankleX=125,kneeX=135
 const shank=3+8*(1-t)**4, thigh=3+64*(1-t)**1.2
 const tibia=Math.sqrt(435**2-(kneeX-ankleX)**2),femur=Math.sqrt(434**2-(kneeX-94)**2)
 const knee=[kneeX,tibia*sin(shank),76+tibia*cos(shank)]
 const hip=[0,knee[1]-femur*sin(thigh),knee[2]+femur*cos(thigh)]
 const y=linear([84,102,115,114,70,44,43,60,82,106,130],t)
 const solve=lean=>stance({hip,lean,foot:s=>({sole:[s*ankleX,0,0],toe:[s*sin(7),cos(7),0],normal:Z,kneePole:[s*kneeX,knee[1],knee[2]]})})
 // Bottom lean is solved against the 225 mm plate radius and the planted soles.
 const b=solve(69.22576532949911*(1-t))
 return {b,arms:both.map(s=>hang(b,s,546,y))}
}
function row(t){
 const b=stance({x:135,height:816,dy:-335,lean:68,turn:8})
 const arms=both.map(s=>{
   const start=hang(b,s,564,b.S(s)[1]-12)
   if(!t)return start
   const goal=add(b.hip,[0,sin(b.lean),cos(b.lean)],319)
   const end=add(goal,[s*282,142*cos(b.lean),-142*sin(b.lean)])
   const hand=start.hand.map((v,j)=>blend(v,end[j],t))
   return reachTo(b,s,hand,X,1,add(b.S(s),[s*170,-560,137]),23)
 })
 return {b,arms}
}
function overhead(t){
 const b=stance({x:145,lean:-6*(1-t),drop:-33*t})
 const y=linear([51,93,119,129,119,96,60,35,23,17,14],t)
 const arms=both.map(s=>{
   const S=b.S(s), hand=[s*315,y,S[2]+32+t*610]
   return reachTo(b,s,hand,X,1,add(S,[s*245,314,-395]),22)
 })
 return {b,arms}
}
function curl(t){
 const b=stance({x:138}),angle=blend(20,139,t)
 const arms=both.map(s=>{
   const u=add(mul(arc(6),Math.sqrt(1-(43/322)**2)),X,s*43/322)
   return swing(b,s,u,arc(angle),X,-1)
 })
 return {b,arms}
}
const build={'conventional deadlift':pull,'overhead press':overhead,'barbell row':row,'barbell curl':curl}
export function lift(id,t){
 const {b,arms}=build[id](t),m=avatar(new Model(),b,arms,t,{head:-.28*b.lean})
 m.bar=[0,arms[0].hand[1],arms[0].hand[2]]
 olympicBar(m,m.bar)
 const r=id==='barbell curl'?128:id==='overhead press'?158:id==='barbell row'?187:225
 // Keep the 50 mm hub and openings, vary only the plate web and rim.
 for(const mesh of m.meshes)if(mesh.group==='load'&&r!==225){
   mesh.verts=mesh.verts.map(([x,y,z])=>{
     const d=Math.hypot(y-m.bar[1],z-m.bar[2])
     const scale=d<=58?1:(58+(d-58)*(r-58)/167)/d
     return [x,m.bar[1]+(y-m.bar[1])*scale,m.bar[2]+(z-m.bar[2])*scale]
   })
 }
 m.plate=r
 return m
}

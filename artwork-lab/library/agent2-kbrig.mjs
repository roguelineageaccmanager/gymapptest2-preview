// Equipment reference https://www.technogym.com/en-INT/product/kettlebell_A000-KB.html
// and Technogym's free-weights catalogue, p. 23. Steel bow, moulded shoulders,
// dark round shell and blank contrasting inset. Dimensions fit the lab hands in mm.
// This is an original interpretation, not a measured manufacturer model.
// Movement reference for these families: js/domain/exercise-guide-data.js →
// guideCatalogEntry(id).sourceId in vendor/free-exercise-db.js, plus the paired
// local shipped figures named by each assignment. No source pixels are reused.
import assert from 'node:assert/strict'
import {add,sub,mul,unit,dot,ortho,cross,X,Y,Z,spline,mix,len} from '../renderer/geometry.mjs'
import {stance,avatar,both,reachTo,eye,moveMeshes,sin,cos,dist} from './athlete.mjs'
import {checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
export const foot=282
export const clamp=x=>Math.max(0,Math.min(1,x))
export function registry(sets) {
 return guard(sets.map(([id,cfg,yaw=142,elevation=14])=>{
   const row=rows.find(x=>x.id===id)
   assert(row&&row.equipment==='kettlebells'&&row.setups.length===1)
   return {id,cfg,view:{yaw,elevation}}
 }))
}
export function bell(m,H,A,D){
 A=unit(A)
 D=ortho(D,A)
 const N=unit(cross(A,D))
 assert(Math.abs(len(N)-1)<1e-6)
 const p=(x,z)=>add(add(H,A,x),D,z)
 m.group='bar'
 m.rod(p(-81,0),p(81,0),16.5,188,'grip')
 for(const s of both){
   const q=(x,z)=>p(s*x,z)
   m.tube([q(80,0),q(90,1),q(99,5),q(106,12),q(110,22),q(110,30)],16.5,188)
   m.rod(q(110,29),q(110,113),16.5,188,'grip')
   m.tube([q(110,112),q(108,120),q(104,127),q(94,134),q(77,139),q(54,146)],16.5,188)
   m.tube([[99,131,19],[91,135,22],[82,139,25],[65,148,30],[46,161,32]].map(([x,z,r])=>[...q(x,z),r]),20,72)
 }
 const shape=[[116,24],[120,44],[136,64],[160,82],[192,91],[219,89],[246,78],[267,61],[277,52]]
 m.skin(spline(shape,3).map(([z,r])=>[...p(0,z),r,r]),A,N,87,1,44,'casting')
 m.rod(p(0,273),p(0,foot),55,66)
 const c=p(0,201)
 m.skin([[72,9,27],[84,15,37],[89,14,31],[93,11,21],[94,7,10]].map(([o,w,h])=>[...add(c,N,o),w,h]),A,D,151,.84,30)
 ;(m.bells??=[]).push({H,A,D,c})
 return c
}
// The bell pivots about the actual handle. With the forearm vertical the
// casting nestles against its dorsal surface rather than passing through it.
export function rackAngle(a){
 const {wrist,elbow,hand:H,rail:A,direction:V,palm}=a
 const F=unit(sub(wrist,elbow))
 let lo=90,hi=179
 // Aim for the radius of the bell plus the distal forearm radius.
 for(let j=0;j<20;j++){
   const q=(lo+hi)*.5
   const c=add(add(H,V,201*cos(q)),cross(A,V),201*sin(q)*palm)
   if(len(cross(sub(c,wrist),F))>126)lo=q;else hi=q
 }
 return lo
}
export function wrapped(m,a,angle=rackAngle(a)){
 const {hand:H,rail:A,direction:V,palm}=a
 return bell(m,H,A,add(mul(V,cos(angle)),cross(A,V),sin(angle)*palm))
}
export function grasp(b,s,h,pole,twist=0,limit=22) {
 const a=reachTo(b,s,h,X,1,pole,limit)
 a.rail=eye(a.rail,a.direction,s*twist)
 return a
}
export function rack(b,s,k,c={}){
 const S=b.S(s)
 const low=add(S,[s*(c.para?249:c.arnold?-14:c.side?96:47),c.para?135:c.arnold?280:191,c.para?120:98])
 const top=add(S,[s*(c.side?150:c.para?103:36),c.side?18:22,c.side?631:c.para?641:649])
 const h=mix(low,top,k)
 h[0]+=s*sin(180*k)*(c.arnold?191:89)
 const pole=add(S,[s*(c.para?560:c.arnold?115+389*k:265+152*k),c.para?124:c.arnold?407:240,-444])
 return grasp(b,s,h,pole,(c.arnold?162:c.para?21:79)*(1-k)+16*k,19)
}
export function splitFoot(x,y,pitch,pole,level=0){
 return {sole:[x,y+197*(1-cos(pitch)),level+197*sin(pitch)],normal:[0,sin(pitch),cos(pitch)],toe:[0,cos(pitch),-sin(pitch)],kneePole:pole}
}
export function receive(t,deep=704){
 return stance({hip:[0,-41*t,933+(deep-933)*t],lean:6*t,drop:-24*t,
   foot:s=>splitFoot(s*145,s>0?406*t:-686*t,s>0?0:54*t,[s*184,468,555])})
}
// For a tilted or twisted trunk, rotate the original torso and both shoulder
// origins in the same frame. Feet stay fixed in world coordinates.
export function turn(b,tilt,twist=0){
 const S=b.S
 b.transform=p=>add(b.hip,eye(eye(sub(p,b.hip),Y,tilt),Z,twist))
 b.S=s=>b.transform(S(s))
 return b
}
export function finish(m,b,arms,t,sides=both,head=-Math.min(30,Math.max(0,b.lean*.47))){
 avatar(m,b,arms,t,{head})
 if(b.transform)moveMeshes(m,b.transform,['body'])
 if(sides.length)checkIron(m,sides)
 for(const a of arms)if(sides.includes(a.s)){
   assert(m.bells.some(({H,A,D})=>{
     const x=dot(sub(a.hand,H),A),z=dot(sub(a.hand,H),D)
     if(Math.abs(x)<60&&dist(add(H,A,x),a.hand)<1e-3&&Math.abs(dot(a.rail,A))>.9999)return true
     return Math.abs(Math.abs(x)-110)<1e-3&&Math.abs(z-71)<2&&dist(add(add(H,A,x),D,z),a.hand)<.01&&Math.abs(dot(a.rail,D))>.9999
   }),'Off handle')
 }
 if(m.bells.length===2)assert(dist(...m.bells.map(b=>b.c))>183,'Colliding bells')
 return m
}

// A0001-UDB silhouette. Preserve the lab's 33 mm centre grip, length and
// two load radii. Lathed urethane heads, recessed logo-free face and collars.
// https://www.technogym.com/en-US/product/dumbbell_A0001-UDB.html
import {X,Y,Z,add,sub,dot,unit,cross,ortho,mul} from '../renderer/geometry.mjs'
import {both,cos,sin,rotate} from './athlete.mjs'
export function dumbbell(m,{hand,rail},large=false){
 const u=ortho(Math.abs(rail[2])<.96?Z:Y,rail),v=unit(cross(u,rail))
 const p=d=>add(hand,rail,d)
 m.group='bar'
 m.rod(p(-89),p(89),16.5,179,'grip')
 for(const s of both){
   const r=large?104:84
   const profile=[[70,.88],[72,.94],[76,.98],[82,1],[128,1],[135,.975],[139,.92],[141,.85],[141,.772],[138,.74]]
   m.rod(p(s*63),p(s*79),26,84)
   m.skin(profile.map(([d,f])=>[...p(s*d),r*f,r*f]),u,v,72,1,48,'rim')
   m.rod(p(s*137),p(s*140),r*.745,133)
 }
}
// Original two-window disc, based on the Technogym Urethane Plate:
// https://www.technogym.com/en-INT/category/barbells/
// X and V form the disc face. Mesh strips leave a real open bore and two
// through-grips. Rim contacts are part of the plate, not floating labels.
export function plate(m,c,U,V,r=214,h=17,slot=true){
 const N=unit(cross(U,V)),pt=(x,y,d)=>add(add(add(c,U,x),V,y),N,d)
 m.group='bar'
 function strip(fn,n,tone){
   const verts=[],faces=[]
   for(let j=0;j<=n;j++){
     verts.push(...fn(j/n))
     const k=2*j
     if(k)faces.push(k-2,k-1,k,k-1,k,k+1)
   }
   m.meshes.push({verts,faces,tone,group:'bar',tag:'disc'})
 }
 const ring=(r1,r2,z1,z2,tone)=>strip(t=>[pt(r1*cos(360*t),r1*sin(360*t),z1),pt(r2*cos(360*t),r2*sin(360*t),z2)],72,tone)
 const a=r*.34,b=r*.52,edge=r-4,band=r-34
 const bore=Math.min(25,r*.2)
 ring(bore,bore,-h,h,172)
 ring(r,r,4-h,h-4,72)
 for(const s of both){
  const z=s*h
  ring(edge,r,z,z-s*4,77)
  ring(bore,bore*1.52,z+s*2,z+s*2,176)
  ring(bore,bore,z,z+s*2,157)
  ring(bore*1.52,bore*1.52,z,z+s*2,144)
  if(!slot){
   ring(bore,.78*r,z,z,101)
   ring(.78*r,edge,z,z,73)
   continue
  }
  strip(t=>{
   const dx=cos(t*360),dy=sin(t*360),d=Math.min(b/Math.max(1e-8,Math.abs(dx)),a/Math.max(1e-8,Math.abs(dy)))
   return [pt(bore*dx,bore*dy,z),pt((d+1.6)*dx,(d+1.6)*dy,z)]
  },144,76)
  for(const sign of both){
   const chord=(y,r)=>Math.sqrt(Math.max(0,r*r-y*y))
   strip(t=>{const y=a+(edge-a)*t,x=chord(y,edge);return [pt(-x,sign*y,z),pt(x,sign*y,z)]},48,82)
   strip(t=>{const y=a+6+(r*.895-a-6)*t,x=chord(y,r*.895);return [pt(-x,sign*y,z+s*1.4),pt(x,sign*y,z+s*1.4)]},38,138)
   strip(t=>{const y=a*(2*t-1);return [pt(sign*band,y,z),pt(sign*chord(y,edge),y,z)]},24,78)
  }
 }
 if(slot)for(const sign of both){
   for(const x of [band,b])strip(t=>[-h,h].map(d=>pt(sign*x,a*(2*t-1),d)),2,65)
   for(const k of both)strip(t=>[-h,h].map(d=>pt(sign*(b+(band-b)*t),a*k,d)),2,67)
   const mid=add(c,U,sign*(r-17))
   m.rod(add(mid,V,-a),add(mid,V,a),16.5,79,'grip')
 }
 return N
}

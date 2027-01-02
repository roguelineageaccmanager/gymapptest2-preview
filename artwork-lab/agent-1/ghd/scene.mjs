import assert from 'node:assert/strict'
import {Model,add,sub,dot,mul,cross,unit,mix,len,rad,X,Y,Z,spline} from '../../renderer/geometry.mjs'
import {avatar,swing,rotate,moveMeshes,checkBody} from '../../library/athlete.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {tilt,pad,beam,close,dist} from '../../studies/mg50/parts.mjs'
export const variants=['raise','sit']
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['shin','leg','shorts','roller','deck','plate']}}
export const detailTime=()=>.81
const sides=[-1,1],turn=([x,y,z])=>[-x,-y,z],ex=(p,x)=>add(p,X,x),center=[0,0,800],R=187
const shaft=(m,p,r,w,t,tag)=>m.rod(ex(p,-w/2),ex(p,w/2),r,t,tag)
export function human(v,t){
 const sit=v==='sit',bend=4+83*t
 const knee=sit?add([0,-153,1066.56],tilt(9),434):[0,0,1047]
 const hip=sit?[0,-153,1066.56]:add(knee,tilt(bend),434)
 const lean=sit?-89+119*t:90-bend
 const ankle=add(knee,sit?tilt(-14):mul(Y,-1),435)
 const normal=sit?mul(Y,-1):Y,toe=sit?Z:mul(Z,-1)
 const legs=sides.map(s=>{
   const at=p=>ex(p,94*s)
   const sole=add(at(ankle),normal,-76)
   return {s,hip:at(hip),knee:at(knee),ankle:at(ankle),normal,toe,sole,flex:sit?23:bend}
 })
 const body={legs,lean,hip,reach:0,drop:0,S:s=>ex(add(hip,rotate(Z,lean),548),s*197)}
 const arms=sides.map(s=>{
  const angle=rotate(Y,lean)
  if(sit){
    const u=tilt(85-73*t),f=tilt(72-70*t)
    return swing(body,s,rotate(u,lean),rotate(f,lean),X,1)
  }
  const u=rotate([s*.12,.72,-.74],lean),f=rotate([-s*.54,.025,.79],lean)
  return swing(body,s,u,f,angle,-s)
 })
 const m=new Model()
 avatar(m,body,arms,t,{head:sit?8:1})
 shoes(m,m.pose)
 if(sit)moveMeshes(m,turn)
 const A=sit?turn(ankle):ankle
 return {m,A}
}
const coords=(m,g)=>m.meshes.filter(o=>g.includes(o.group)).flatMap(o=>o.verts)
const gap=(ps,p,r)=>Math.min(...ps.map(q=>Math.hypot(p[1]-q[1],p[2]-q[2])))-r
const rollerR=58
function calibrate(v){
 const {m,A}=human(v,0),shin=coords(m,['shin'])
 return sides.map(s=>{
  const at=d=>add(add(A,Y,121),Z,s*d)
  let low=rollerR,high=200
  for(let i=0;i<27;i++){
   const d=(low+high)*.5
   if(gap(shin,at(d),rollerR)<0)low=d
   else high=d
  }
  return at(high)
 })
}
const rollers=Object.fromEntries(variants.map(v=>[v,calibrate(v)]))
function machine(m,A,axles){
 const y=A[1]-76,z=A[2],legY=y-48
 m.group='base'
 beam(m,[0,-1129,66],[0,365,66],90,103,137)
 for(const d of [-1101,342]){
   m.tube([[-467,d,58],[467,d,58]],[47,50],149,Z,.27)
   for(const s of sides){
    m.block([456*s,d,12],[103,127,24],67,8)
    m.block([s*464,d,55],[14,108,89],80,3)
   }
 }
 beam(m,[0,-131,85],[0,-19,638],92,96,145)
 beam(m,[0,313,78],[0,89,632],74,84,150)
 beam(m,[0,-1017,353],[0,-124,353],95,83,195)
 beam(m,[0,-1090,93],[0,-1017,374],90,81,151)
 for(let i=0;i<=13;i++)shaft(m,[0,-984+57*i,353],9,99,74)
 beam(m,[0,legY-76,353],[0,legY+76,353],117,104,121)
 beam(m,[0,legY,368],[0,legY,z],85,80,138)
 shaft(m,[0,legY,350],16,177,170)
 shaft(m,[96,legY,350],25,25,79)
 m.block([0,legY,617],[111,89,93],103,8)
 shaft(m,[0,legY,615],13,166,171)
 m.group='plate'
 m.block([0,y-14,z],[543,28,454],121,11)
 for(const s of sides){
  m.block([s*221,y-31,z],[24,18,406],91,3)
  for(const dz of [-190,190])m.rod([s*221,y-51,z+dz],[s*221,y-38,z+dz],12,177)
 }
 m.group='roller'
 for(const p of axles){
   beam(m,[0,y-4,p[2]],p,54,49,139)
   shaft(m,p,23,485,153)
   for(const s of sides){
     const x=126*s
     shaft(m,ex(p,x),rollerR,188,94,'ankle')
     shaft(m,ex(p,x+94*s),53,11,78)
     shaft(m,ex(p,x+102*s),31,13,142)
     shaft(m,ex(p,x+117*s),14,9,83)
   }
 }
 m.group='deck'
 m.block([0,0,610],[596,354,44],117,13)
 shaft(m,center,26,562,141)
 for(const s of sides){
   const x=154*s
   const rows=[[-130,.89],[-124,.965],[-111,1],[111,1],[124,.965],[130,.89]]
   m.tube(rows.map(([dx,k])=>[x+dx,center[1],center[2],R*k,R*k]),1,95,Z,1,80,'pad')
   shaft(m,ex(center,x+128*s),R-16,9,85)
   shaft(m,ex(center,x+136*s),45,13,108)
   shaft(m,ex(center,x+144*s),20,12,174)
   m.group='handles'
   m.tube(spline([[x,90,610],[s*305,90,610],[s*342,90,657],[s*342,96,793],[s*342,163,844],[s*342,356,844]]),17,147)
   m.rod([s*342,198,844],[s*342,367,844],20,81)
   m.rod([s*342,364,844],[s*342,373,844],20,174)
   m.group='deck'
 }
}
export function scene(v,t){
 const {m,A}=human(v,t)
 machine(m,A,rollers[v])
 m.audit={machine:'GHD',rollers:rollers[v],footplateY:A[1]-76}
 return m
}
export function test(v,t){
 const {m,A}=human(v,t)
 const pts=coords(m,['leg','shorts','shin'])
 return [gap(pts,center,R),gap(coords(m,['leg']),center,R),gap(coords(m,['shorts']),center,R),gap(coords(m,['shin']),center,R),Math.min(...coords(m,['shin']).map(p=>p[1]))-(A[1]-76)]
}

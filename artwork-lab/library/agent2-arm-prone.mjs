import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize} from './agent2-arm-support.mjs'
import {flatPad} from './agent2-arm-support.mjs'
export const entries=guard([
 record(9,124,17,{curl:true,bar:true,lean:46}),
 record(18,115,23,{head:true}),
 record(42,152,23,{single:true,lean:75}),
 record(43,114,30,{single:true,rotation:true,flat:true}),
 record(44,59,20,{lean:75}),
 record(67,117,18,{curl:true,lean:50}),
 record(101,139,17,{curl:true,flat:true,bar:true}),
 record(102,150,22,{single:true,flat:true}),
 record(103,46,30,{flat:true}),
 record(151,143,17,{lean:52,fly:true}),
 record(152,149,25,{lean:60,fly:true,external:true}),
 record(196,51,13,{lean:54,bar:true,front:true})
])
function prone(m,c){
 if(c.head)return stance({hip:[0,-191,859],lean:87,x:187})
 if(c.flat){
  // Feet hang free past the lower end of the high bench.
  const h=c.rotation?662:843
  const b=stance({hip:[0,0,h],lean:90,foot:s=>({sole:[s*116,-939,h+69],normal:Y,toe:mul(Z,-1),kneePole:[s*123,-423,h-126]})})
  const end=c.curl?472:c.rotation?865:543
  flatPad(m,(end-720)/2,h-120,end+720,276)
  return b
 }
 const h=c.lean>69?811:835
 const b=stance({hip:[0,0,h],lean:c.lean,foot:s=>{
   const tilt=c.fly?16:0,toe=rotate(Y,tilt),normal=rotate(Z,tilt)
   return {sole:[s*222,-336,198*sin(tilt)],toe,normal,kneePole:[s*284,363,443]}
 }})
 // Incline pad ends behind the bar. The top ribcage bears on the pad.
 const axis=rotate(Z,c.lean),n=rotate(Y,c.lean),pt=(u,v)=>add(add(b.hip,axis,u),n,v)
 // PG04-style split pad with a low side hinge, back support, narrow
 // rear stabiliser and handle. The pad is fitted to the chest where
 // a normally seated setup would bear against the athlete's back.
 // https://www.technogym.com/en-US/product/adjustable-bench_PG04.html
 const first=-244,last=c.bar?378:514
 m.group='support'
 box(m,pt((first+last)/2,155),[264,72,last-first],c.lean,96,19)
 box(m,pt((first+last)/2,216),[75,54,last-first-42],c.lean,150)
 const hinge=pt(first,192)
 m.rod(add(hinge,X,-112),add(hinge,X,112),38,86)
 m.rod(add(hinge,X,-116),add(hinge,X,116),19,177)
 const seat=[0,hinge[1]-222,hinge[2]+37]
 m.block(seat,[274,405,69],96,26,.36)
 const beamZ=hinge[2]-55
 const fore=[0,seat[1]-109,beamZ],aft=[0,pt(209,216)[1],beamZ]
 m.tube([fore,aft],[39,34],152,X,.39)
 const foot0=[0,fore[1],34],foot1=[0,aft[1]+116,34]
 m.tube([foot0,fore],[38,31],150,X,.45)
 m.tube([aft,[0,foot1[1],beamZ],foot1],[34,29],150,X,.45)
 const mid=pt(133,216)
 const pivot=[0,mid[1]+104,34]
 m.tube([pivot,mid],[34,31],126,X,.46)
 m.rod(add(mid,X,-76),add(mid,X,76),20,76)
 const grip=(dy,dz)=>add(fore,[0,dy,dz])
 m.tube([grip(0,-29),grip(-82,-29),grip(-97,-55),grip(-97,-146),grip(-82,-167),grip(0,-167)],14,67)
 const feet=[]
 for(const k of both){
  const foot=k<0?foot0:foot1
  m.block(foot,[k<0?265:547,81,62],154)
  for(const s of both)m.block(add(foot,X,s*(k<0?119:252)),[51,96,68],66)
  if(k>0)for(const s of both)m.rod(add(foot,X,s*164),add(foot,X,s*204),34,78)
  feet.push(foot)
 }
 m.tube(feet,[33,29],157,X,.45)
 return b
}
function forehead(m,b){
 // Fit the near rounded shoulder of an incline bench to the brow.
 const verts=m.meshes.filter(o=>o.group==='body').flatMap(o=>o.verts).filter(v=>v[1]>b.hip[1]+749)
 const tilt=45,up=forward(90-tilt),axis=forward(-tilt)
 const p=verts.reduce((p,q)=>dot(q,up)<dot(p,up)?q:p)
 const at=(d,h)=>add(add([0,p[1],p[2]],axis,d),up,h)
 m.group='support'
 box(m,at(326,-35),[310,757,70],tilt,96,20)
 box(m,at(326,-98),[77,703,56],tilt,151)
 const q=at(638,-98),r=at(157,-98)
 const bottom=y=>[0,y,32],l=bottom(r[1]-81),u=bottom(q[1]+389)
 m.tube([r,l,u],[33,32],147,X,.45)
 m.tube([bottom(q[1]+97),q],[33,31],151,X,.45)
 m.block([0,q[1]+231,q[2]+67],[320,394,66],97,20)
 m.tube([q,[0,q[1]+279,q[2]]],[31,31],150,X,.45)
 m.rod(add(q,X,-114),add(q,X,114),39,70)
 m.rod(add(q,X,-118),add(q,X,118),20,177)
 for(const x of [l,u]){
  m.block(x,[501,80,61],152)
  for(const s of both)m.block(add(x,X,s*234),[54,92,64],69)
 }
 assert(Math.abs(dot(sub(p,at(0,0)),up))<.01)
}
export function scene({cfg:c},t){
 const m=new Model(),b=prone(m,c)
 const arms=both.map(s=>{
  if(c.single&&s<0){
   if(c.rotation)return reachTo(b,s,[-23,763,586],X,1,[-544,915,568],24)
   const axis=rotate(Z,b.lean),n=rotate(Y,b.lean)
   const q=add(add(add(b.hip,X,-188),axis,315),n,259)
   m.group='support'
   m.rod(add(q,axis,-102),add(q,axis,102),16.5,102,'grip')
   for(const k of both){
    const from=add(q,axis,k*99),end=add(from,X,188)
    m.rod(from,end,16,139)
    m.rod(end,add(end,n,-43),16,139)
   }
   return reachTo(b,s,q,axis,-s,add(b.S(s),[-307,-238,-152]),23)
  }
  if(c.rotation)return swing(b,s,[1,.005,.01],arc(blend(1,89,t)),X,1)
  if(c.front||c.curl){
   const dx=(c.front?85:c.bar?52:96)/322
   const alpha=c.front?blend(9,127,t):c.bar?4:2
   const U=add(mul(arc(alpha),Math.sqrt(1-dx**2)),X,s*dx)
   return swing(b,s,U,arc(c.front?alpha+6:blend(13,126,t)),X,c.front?1:-1)
  }
  const pitch=c.fly?90-b.lean:0
  const U=add(mul(arc(pitch),cos(8+81*t)),X,s*sin(8+81*t))
  const F=add(mul(arc(pitch),cos(2+79*t)),X,s*sin(2+79*t))
  const a=swing(b,s,U,F,forward(pitch),-s)
  if(c.external)a.rail=eye(a.rail,a.direction,-s*90*(1-t))
  return a
 })
 finalize(m,b,arms,t,{held:c.single?[1]:both,barbell:c.bar&&{half:862,radius:118},head:c.head?0:c.rotation?-14:-18})
 if(c.head)forehead(m,b)
 if(c.single&&!c.rotation)checkIron(m)
 return m
}

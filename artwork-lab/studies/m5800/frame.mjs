import {X,Z,add,sub,dot,unit,mix,len,ortho,cross} from '../../renderer/geometry.mjs'
import {both,dist} from '../../library/athlete.mjs'
import assert from 'node:assert/strict'
// Origin underneath the two forward sheaves. Owner's manual, One, p. 14.
// The profile is taken from the One (1,650 deep), not the shorter Omega.
const outlets=s=>[[s*366,757,181],[s*615,0,181],[s*615,0,1952],[s*366,757,1952]]
const pulley=(m,p,v,w)=>{
 const axis=unit(cross(v,w)),n=len(axis)>.1?axis:ortho(X,w)
 m.oval(p,[83,83,83],116,'swivel')
 for(const s of both){
   const q=d=>add(p,n,d*s)
   m.rod(q(46),q(61),65,147)
   m.rod(q(61),q(72),37,92)
   m.rod(q(72),q(80),16,188)
 }
}
export function enclosure(m){
 m.group='case'
 const center=[0,1207,1059]
 // Bowed cover with a narrow edge return. Twin stack windows follow the curve.
 m.block(center,[1190,528,2098],163,39,.52)
 for(const p of m.meshes.at(-1).verts)p[1]+=83*(p[0]/595)**2
 m.block([0,1270,2095],[1178,525,44],118,20,.52)
 for(const s of both){
   const x=s*536
   m.rod([x,1057,32],[x,1057,2070],23,117)
 }
 m.block([0,1244,44],[1159,529,80],84,20,.42)
 for(const s of both){
   const x=s*324
   const c=[x,954,550]
   m.block(c,[134,65,412],96,32,.61)
   m.block(add(c,[0,-29,0]),[92,20,370],61,10,.68)
   for(let j=0;j<12;j++){
     const a=[x,905,429+j*23]
     m.rod(a,add(a,[0,-4,0]),7,137)
   }
   m.rod([x,922,607],[x,860,607],15,172)
   m.rod([x,888,607],[x,854,607],24,196)
   m.block([s*297,1471,42],[143,358,84],107,25)
   for(const z of [62,2063]){
     const p=[s*613,0,z],q=[s*275,1020,z]
     m.tube([p,q],[59,56],140,Z,.53)
     const end=mix(p,q,.28)
     m.tube([mix(p,q,.09),end],[62,59],96,Z,.56)
     m.rod(add(p,Z,-53),add(p,Z,53),66,132)
     m.rod(add(p,Z,z>1000?-52:52),add(p,Z,z>1000?-114:114),33,107)
     m.rod(add(p,Z,z>1000?-52:52),add(p,Z,z>1000?-65:65),51,83)
     if(z<1000)m.rod(add(p,Z,-62),add(p,Z,-42),69,68)
   }
   for(const [j,p] of outlets(s).entries()){
     if(!j||j===3){
       m.rod(p,add(p,Z,j?111:-111),40,119)
       m.rod(p,add(p,[0,247,0]),22,88)
     }
   }
 }
}
function drawGrip(m,center,axis,active){
 m.group=active?'bar':'integrated'
 const p=u=>add(center,axis,u)
 m.rod(p(-82),p(82),16.5,72,active?'grip':'parked')
 for(const s of both){
   m.rod(p(75*s),p(84*s),21,99)
   m.rod(p(84*s),p(90*s),15,161)
 }
}
export function circuit(m,s,contact){
 const ports=outlets(s),segments=[],nodes=[],stationary=[],rails=[]
 let takeup=0
 for(let j=0;j<3;j++){
   const a=ports[j],b=ports[j+1],active=contact?.port===j
   const center=active?contact.hand:mix(a,b,j===1?.886:.665)
   const axis=active?contact.rail:unit(sub(b,a))
   const sign=active?contact.sign:1
   const start=add(center,axis,-90*sign),end=add(center,axis,90*sign)
   // Each grip is a through-bored sleeve on one uninterrupted cable.
   const run=[a,start,end,b]
   const length=dist(a,start)+dist(start,end)+dist(end,b)
   assert.ok(length>=dist(a,b)-.001)
   if(!active)assert.ok(Math.abs(length-dist(a,b))<.001)
   takeup+=length-dist(a,b)
   segments.push(run)
   if(active)rails.push(center)
   else stationary.push(center)
   if(m){
     m.group='cable'
     m.rod(a,start,4.7,62,'line');m.rod(end,b,4.7,62,'line')
     drawGrip(m,center,axis,active)
   }
   nodes.push(start,end)
 }
 if(m){
   m.group='housing'
   for(let i=0;i<4;i++){
     const p=ports[i],v=i===0?[0,1,0]:unit(sub(nodes[2*i-1],p))
     const w=i===3?[0,1,0]:unit(sub(nodes[2*i],p))
     pulley(m,p,v,w)
   }
 }
 for(let i=1;i<3;i++)assert.equal(dist(segments[i-1][3],segments[i][0]),0)
 return {segments,takeup,stationary,rails}
}
export const signFor=(s,j,axis)=>Math.sign(dot(sub(outlets(s)[j+1],outlets(s)[j]),axis))||1

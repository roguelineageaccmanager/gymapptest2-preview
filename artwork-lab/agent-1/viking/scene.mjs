// Standing press on a hinged frame.
import assert from 'node:assert/strict'
import {Model,add,sub,dot,cross,len,mul,unit,rad,mix,spline,X,Y,Z} from '../../renderer/geometry.mjs'
import {both,forward,rotate,stance,reachTo,avatar,checkBody,dist} from '../../library/athlete.mjs'
import {close,rnd,beam,pad} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {sleeve} from '../rows/wheel.mjs'
export const variants=['neutral','overhand']
export const views={full:{yaw:65,elevation:32},detail:{yaw:28,elevation:61,groups:['body','arm','hand','bar','link']}}
export const detailTime=()=>.44
const pivot=[0,1940,1430]
function lever(v,t){
 const a=(v==='neutral'?18.95:16.61)*t
 const p=(x,y,z)=>add(pivot,rotate(sub([x,y,z],pivot),a))
 const grip=s=>({hand:p(v==='neutral'?s*253:s*370,v==='neutral'?235:98,1550),rail:rotate(v==='neutral'?Y:X,a),palm:v==='neutral'?s:1})
 return {a,p,grip}
}
export function assembly(v,t){
 const mech=lever(v,t)
 const y=v==='neutral'?0:-122
 const b=stance({x:180,dy:y,foot:s=>({sole:[s*180,y,0],toe:unit([s*.14,1,0]),normal:Z}),lean:-4+14*t,drop:-24*t,reach:5+19*t})
 const arms=both.map(s=>{
   const g=mech.grip(s)
   return reachTo(b,s,g.hand,g.rail,g.palm,[s*435,340,1045],21)
 })
 return {mech,b,arms}
}
export function scene(v,t){
 const {mech,b,arms}=assembly(v,t)
 const m=new Model()
 frame(m)
 moving(m,mech)
 avatar(m,b,arms,t,{head:-8})
 shoes(m,m.pose)
 m.audit={degrees:mech.a,pivot,contacts:arms.map(a=>a.hand),movingHorns:both.map(s=>mech.p(s*363,716,1525)),plateDiameter:450,flexion:arms.map(a=>a.flex),wristBend:arms.map(a=>a.bend)}
 return m
}
function box(m,a,b,w,h,c=142){
 const axis=Math.abs(unit(sub(b,a))[0])>.95?Y:X
 m.tube([a,b],[w/2,h/2],c,axis,.24)
}
function frame(m){
 m.group='base'
 for(const y of [716,1940]){
   box(m,[-613,y,53],[613,y,53],86,76)
   for(const s of both)m.block([s*556,y,30],[88,103,60],72,6)
 }
 box(m,[0,716,71],[0,716,1270],86,77,118)
 box(m,[0,716,1268],[0,716,1426],58,61,195)
 box(m,[0,716,1420],[0,716,1478],88,138,88)
 m.block([0,716,1483],[87,119,10],63,2)
 m.rod([-73,716,1209],[73,716,1209],12,177)
 m.rod([61,716,1209],[96,716,1209],18,83)
 for(let i=0;i<5;i++)m.rod([28,716,1294+i*25],[31,716,1294+i*25],6,73)
 box(m,[-416,1940,1221],[416,1940,1221],72,81,120)
 for(const s of both){
  const at=(x,y,z)=>[x*s,y,z],out=mul(X,s)
  box(m,at(417,716,61),at(417,1940,61),73,83)
  box(m,at(417,1940,70),at(417,1940,1431),77,82)
  box(m,at(417,1940,1221),at(417,716,70),71,73)
  box(m,at(63,716,710),at(417,1397,710),76,69,115)
  box(m,at(0,716,710),at(63,716,710),73,70,115)
  for(const [y,z] of [[1940,1221],[1900,1182],[770,114],[1397,710]])m.rod(at(451,y,z),at(463,y,z),10,202)
  m.block(at(417,1940,1401),[98,144,122],106,8)
  m.rod(at(200,1940,1430),at(465,1940,1430),21,189)
  m.rod(at(371,1940,1430),at(462,1940,1430),39,78)
  m.rod(at(460,1940,1430),at(474,1940,1430),20,186)
  m.group='storage'
  m.rod(at(417,1110,441),at(459,1110,441),40,84)
  m.rod(at(456,1110,441),at(771,1110,441),24,197)
  m.rod(at(760,1110,441),at(772,1110,441),25,95)
  m.group='base'
 }
}
function moving(m,{p,a}){
 m.group='lever'
 box(m,p(-253,716,1525),p(253,716,1525),75,74,159)
 box(m,p(-253,1755,1444),p(253,1755,1444),51,55)
 for(const s of both){
   const at=(x,y,z)=>p(s*x,y,z),out=mul(X,s)
   m.group='lever'
   box(m,at(253,1940,1430),at(253,373,1550),66,89,166)
   m.rod(at(211,1940,1430),at(295,1940,1430),49,132)
   m.group='load'
   sleeve(m,at(319,716,1525),out,rotate(Y,a),453,0,'disc')
   m.group='link'
   box(m,at(253,440,1545),at(253,372,1550),68,79,107)
   m.rod(at(253,385,1550),at(253,355,1550),23,92)
   m.tube(spline([at(253,140,1550),at(253,115,1550),at(260,104,1550),at(275,98,1550),at(294,98,1550)]),16.5,118,Z)
   m.group='bar'
   m.rod(at(253,356,1550),at(253,139,1550),16.5,170,'neutral')
   m.rod(at(291,98,1550),at(499,98,1550),16.5,170,'overhand')
   m.rod(at(490,98,1550),at(503,98,1550),17,80)
 }
}
function verify(m,v){
 checkBody(m)
 const group=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
 const centroid=a=>a.reduce((p,q)=>add(p,q,1/a.length),[0,0,0])
 const fingers=m.meshes.filter(o=>o.tag==='finger')
 for(const [i,s] of both.entries()){
  const {hand,direction,rail,palm}=m.pose.arms[i]
  const dorsal=mul(cross(rail,direction),palm)
  assert(v==='neutral'?s*dorsal[0]>.7:dorsal[1]<-.6)
  const grip=m.meshes.find(o=>o.tag===v&&o.verts[0][0]*s>0)
  const a=centroid(grip.verts.slice(0,24)),b=centroid(grip.verts.slice(-24))
  const axis=unit(sub(b,a))
  close(len(cross(sub(hand,a),axis)),0)
  assert(dot(sub(hand,a),sub(hand,b))<0)
  for(const finger of fingers.slice(i*5,i*5+5)){
   const r=Math.min(...finger.verts.map(p=>len(cross(sub(p,a),axis))))
   assert(r>10&&r<17.5)
  }
  close(Math.min(...group('shin').filter(p=>p[0]*s>0).map(p=>p[2])),0)
  const pts=group('load').filter(p=>p[0]*s>0)
  close(Math.max(...pts.map(p=>len(cross(sub(p,m.audit.movingHorns[i]),X)))),225)
 }
}
export function validate(){
 const result={}
 for(const v of variants){
  const first=assembly(v,0),base=scene(v,0)
  let prev,maxStep=0,maxWrist=0
  for(let i=0;i<=100;i++){
   const o=assembly(v,i/100),{arms,mech}=o
   for(const [j,s] of both.entries()){
    const a=arms[j],b=first.arms[j],load=mech.p(s*363,716,1525)
    close(dist(a.hand,pivot),dist(b.hand,pivot))
    close(dist(a.hand,load),dist(b.hand,base.audit.movingHorns[j]))
    close(dist(load,pivot),dist(base.audit.movingHorns[j],pivot))
    close(dist(a.hand,mech.grip(s).hand),0)
    maxWrist=Math.max(maxWrist,a.bend)
    if(prev){
     assert(a.hand[2]>prev.arms[j].hand[2]&&load[2]>prev.mech.p(s*363,716,1525)[2])
     maxStep=Math.max(maxStep,dist(a.elbow,prev.arms[j].elbow))
    }
   }
   prev=o
  }
  assert(maxStep<18&&maxWrist<22)
  const fixed=m=>m.meshes.filter(o=>['base','storage'].includes(o.group))
  for(const t of [0,.25,.44,.5,.75,1]){
   const m=scene(v,t)
   assert.deepEqual(fixed(m),fixed(base))
   verify(m,v)
  }
  result[v]={samples:101,meshChecks:6,maxWrist:rnd(maxWrist),maxStep:rnd(maxStep),elbowStart:rnd(first.arms[1].flex),elbowEnd:rnd(prev.arms[1].flex),
   handRise:rnd(prev.arms[1].hand[2]-first.arms[1].hand[2]),loadRise:rnd(prev.mech.p(363,716,1525)[2]-base.audit.movingHorns[1][2])}
 }
 return result
}






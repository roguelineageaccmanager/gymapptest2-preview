import {Model,add,X,Y,Z,len,sub,dot,cross} from '../../renderer/geometry.mjs'
import {forward,both,swing,avatar,checkBody} from '../../library/athlete.mjs'
import {pad,beam} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import assert from 'node:assert/strict'
export const variants=['raise']
export const views={detail:{groups:['body','arm','hand','shorts','elbow','grip']}}
export const detailTime=()=>.44
const hip=[0,0,1100],lean=0
function lift(s,t){
 const joint=add(hip,X,s*94),thigh=-86+101*t,lower=-92-6*t,toe=forward(-34+6*t),normal=forward(56+6*t)
 const knee=add(joint,forward(thigh),434),ankle=add(knee,forward(lower),435),sole=add(ankle,normal,-76)
 return {s,hip:joint,knee,ankle,sole,normal,toe,heel:add(sole,toe,-69),tip:add(sole,toe,205),flex:thigh-lower}
}
function anatomy(t){
 const b={hip,lean,legs:both.map(s=>lift(s,t)),reach:[0,0],drop:[0,0],S:s=>add(hip,[s*197,0,548])}
 const arms=both.map(s=>swing(b,s,[s*.21,-.105,-1],Y,Z,-s))
 const m=avatar(new Model(),b,arms,t)
 shoes(m,m.pose)
 return m
}
const low=(m,g,i,pick=()=>true)=>Math.min(...m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts.filter(pick).map(p=>p[i])))
const ref=anatomy(0),seat=low(ref,'arm',2,p=>p[1]<186),spine=low(ref,'body',1,p=>p[2]<1550&&p[2]>1180)
export function scene(v,t){
 const m=anatomy(t)
 const post=-276
 const across=(h,y,d,w,x=303)=>m.block([0,y,h],[x*2,d,w],130,7)
 m.group='base'
 across(80,post,80,74)
 across(1295,post,80,74)
 across(1528,post,68,61)
 m.block([0,(spine-64+post)/2,1390],[109,spine-64-post,350],118,8)
 m.group='rest'
 pad(m,[0,spine-32,1365],Z,315,443,64,83,'back-pad')
 for(const arm of m.pose.arms){
  const {s,hand,elbow}=arm
  const x=hand[0],p=(y,z,dx=0)=>[x+s*dx,y,z]
  m.group='base'
  beam(m,p(-520,57),p(758,57),86,85,144)
  for(const y of [-481,722])m.block(p(y,27),[102,116,54],67,8)
  beam(m,p(post,86),p(post,1562),80,92,155)
  m.block(p(post,1569),[80,94,17],79,7)
  beam(m,p(post,seat-340),p(164,seat-91),56,59,138)
  beam(m,p(post,seat-89),p(hand[1],seat-89),65,57,139)
  beam(m,p(post,223),p(102,333),64,60,115)
  m.block(p(106,371),[124,168,34],84,7)
  for(let i=0;i<5;i++)m.block(p(45+30*i,389),[119,6,6],160,2)
  for(const z of [292,1038,seat-91,1520]){
   m.rod(p(post,z,39),p(post,z,45),15,89)
   m.rod(p(post,z,45),p(post,z,51),9,188)
  }
  m.group='elbow'
  pad(m,p(63,seat-30),Y,157,349,60,86,'elbow-pad')
  m.group='grip'
  const grip=(a,b,r,tone,tag)=>m.rod(add(hand,Z,a),add(hand,Z,b),r,tone,tag)
  grip(seat-100-hand[2],-65,20,157)
  grip(-76,79,16,63,'grip')
  for(const h of [-78,77])grip(h,h+7,19,151)
 }
 m.audit={seat,spine,hands:m.pose.arms.map(a=>a.hand),knees:m.pose.legs.map(l=>l.knee),stationYaw:0}
 return m
}
export function validate(){
 let clearance=Infinity
 for(let i=0;i<=24;i++){
  const m=scene('raise',i/24)
  checkBody(m)
  assert(Math.abs(low(m,'body',1,p=>p[2]<1550&&p[2]>1180)-spine)<.01)
  assert(m.meshes.filter(o=>o.tag==='grip').length===2)
  for(const a of m.pose.arms){
    assert(Math.abs(low(m,'arm',2,p=>p[1]<186&&p[0]*a.s>0)-seat)<.001)
    assert(len(sub(ref.pose.arms.find(b=>b.s===a.s).hand,a.hand))<.001)
    const fingers=m.meshes.filter(o=>o.tag==='finger'&&o.verts[0][0]*a.s>0)
    assert.equal(fingers.length,5)
    for(const o of fingers)assert(Math.min(...o.verts.map(p=>len(cross(sub(p,a.hand),Z))))<19)
  }
  clearance=Math.min(clearance,low(m,'shin',2))
 }
 assert(clearance>0)
 return {samples:25,clearance,seat,spine}
}

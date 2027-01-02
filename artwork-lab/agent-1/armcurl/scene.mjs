import assert from 'node:assert/strict'
import {Model,add,sub,dot,mul,cross,unit,mix,len,rad,X,Y,Z,spline} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {checkArms,checkFingers} from '../../studies/pulldowns/quality.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {tilt,pad,beam,close,dist} from '../../studies/mg50/parts.mjs'
import {enclosure} from '../mnac/tower.mjs'
import {sleeve} from '../rows/wheel.mjs'
export const variants=['MG60','MN6P']
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','bar','pad']}}
export const detailTime=()=>.46
export const fitGroup=v=>v
const seat=442,hip=[0,0,seat+103],lean=13,sides=[-1,1]
const reach=64
const u=tilt(-46),n=tilt(44),E=add(add(add(hip,tilt(90-lean),548),Y,reach),u,322)
const ex=(p,x)=>add(p,X,x)
export function assembly(v,t){
 const a=-26+t*107,f=tilt(a),up=tilt(a+90)
 const hands=sides.map(s=>{
   const elbow=ex(E,197*s),hand=add(elbow,f,334),rail=unit(add(X,up,s*.15))
   return {s,hand,elbow,rail,palm:-1,pole:elbow}
 })
 const feet=sides.map(s=>({sole:[s*242,387,0],toe:unit([s*.14,1,0]),normal:Z}))
 const pose=solveSeated({hands,feet,hip,lean,reach,t})
 const rocker=add(E,Y,-215),pin=add(E,tilt(a-56),165),d=sub(pin,rocker),h=len(d)
 const angle=Math.atan2(d[2],d[1])-Math.acos((h*h+286**2-95**2)/(572*h))
 const dir=tilt(angle/rad),joint=add(rocker,dir,286),load=add(rocker,dir,563)
 return {hands,pose,f,up,a,rocker,pin,joint,load,dir,angle}
}
const shaft=(m,p,r,w,t)=>m.rod(ex(p,-w/2),ex(p,w/2),r,t)
const offset=63
function frame(m,t,pure){
 m.group='base'
 if(!pure){
   const tower=new Model()
   enclosure(tower,[0,0,0],188*t)
   for(const o of tower.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>[-660-x,232-y,z])})
   m.tube([[-667,591,48],[362,591,48]],[49,39],144,Z,.52)
   m.tube([[-661,30,44],[0,30,44]],[41,41],156,Z,.67)
   m.tube([[0,-111,48],[0,571,48]],[39,42],147,X,.54)
   m.tube([[0,-110,44],[0,238,922]],[43,39],159,X,.55)
   m.tube([ex(E,-462),ex(E,-305)],[38,44],132,Z,.53)
   m.tube([ex(add(E,n,-167),-419),ex(add(E,n,-167),272)],[31,32],132,Z,.53)
   m.tube([[270,592,48],[270,E[1],E[2]]],[31,33],149,X,.57)
   shaft(m,ex(E,-480),135,85,87)
   shaft(m,ex(E,-544),188,43,122)
   shaft(m,ex(E,-568),81,18,79)
   m.rod([-565,563,E[2]],[-568,462,1291],6,67)
 }else{
   for(const s of sides){
    const x=390*s
    m.tube([[x,-171,51],[x,805,51]],[39,36],142,X,.39)
    for(const y of [-150,779])m.block([x,y,16],[101,92,32],79,7)
    m.tube(spline([[x,-116,68],[x,-116,511],[x,-73,752],[x,62,832],ex(E,x)]),[36,52],146,X,.36)
    m.tube(spline([[x,636,51],[x,609,196],[x,354,383],[x,70,382],[x,-110,320]]),[31,44],150,X,.41)
    shaft(m,[x,-91,199],13,89,211)
   }
   for(const y of [113,774])m.tube([[-412,y,52],[412,y,52]],[34,42],144,Z,.38)
   for(const s of sides)shaft(m,ex(E,367*s),34,96,134)
   beam(m,[0,113,51],[0,256,851],81,85,151)
 }
 m.group='saddle'
 m.tube(spline([[0,119,166],[0,132,242],[0,75,336],[0,-36,353]]),[48,37],155,X,.43)
 pad(m,[0,26,seat-42],Y,350,318,84,96)
 m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>[x,y,z-.06*Math.max(0,y-45)])
 shaft(m,[0,113,198],13,133,91)
 shaft(m,[75,113,198],19,21,199)
 for(let i=0;i<5;i++)shaft(m,[0,116+4*i,142+22*i],6,102,90)
 m.group='pad'
 const center=add(add(E,u,-80),n,-offset-45)
 for(const s of sides){
   pad(m,ex(center,239*s),u,158,222,90,94)
   pad(m,add(ex(center,239*s),n,-53),u,147,214,22,82)
 }
 pad(m,add(center,u,44),u,327,191,88,96)
 pad(m,add(add(center,u,47),n,-53),u,340,175,22,82)
}
function drive(m,o,pure){
 const {hands,f,up,rocker,pin,joint,load,dir}=o
 m.group='moving'
 if(pure){
  for(const s of sides){
   const at=p=>ex(p,s*455)
   const bearing=at(rocker),hub=at(load)
   shaft(m,bearing,49,135,88)
   beam(m,bearing,hub,65,84,175)
   shaft(m,hub,57,104,121)
   const pole=ex(hub,s*65)
   sleeve(m,pole,mul(X,s),dir,248,0,'disc')
   const c=p=>ex(p,s*511)
   beam(m,c(joint),c(pin),34,39,92)
   beam(m,at(E),at(pin),49,65,134)
   for(const p of [pin,joint,E]){shaft(m,ex(p,s*475),34,127,99);shaft(m,ex(p,s*536),17,12,201)}
  }
 }
 for(const l of hands){
  const outside=add(l.hand,l.rail,(pure?1:-1)*l.s*112)
  const base=ex(E,l.s*(pure?406:47))
  const arm=add(add(base,f,334),up,-77)
  const elbow=add(outside,up,-65)
  m.tube(spline([base,add(add(base,f,189),up,-70),arm,elbow,outside]),pure?23:20,154)
  shaft(m,base,43,pure?89:57,102)
  m.group='bar'
  m.rod(add(l.hand,l.rail,-112),add(l.hand,l.rail,112),16.5,89,'rail-grip')
  for(const d of [-109,109])m.rod(add(l.hand,l.rail,d-5),add(l.hand,l.rail,d+5),18,166)
  m.group='moving'
 }
}
export function scene(v,t){
 const m=new Model(),o=assembly(v,t),pure=v==='MG60'
 frame(m,t,pure);drive(m,o,pure)
 drawSeated(m,o.pose);shoes(m,o.pose)
 m.audit={machine:v,contacts:o.hands.map(l=>l.hand),pivots:o.hands.map(l=>l.elbow),plateDiameter:pure?450:null}
 return m
}
export function gap(m){
 const points=m.meshes.filter(o=>o.group==='arm').flatMap(o=>o.verts).map(p=>sub(p,E)).filter(d=>dot(d,u)>-187&&dot(d,u)<28)
 return offset+Math.min(...points.map(d=>dot(d,n)))
}
export function validate(){
 const results={}
 for(const v of variants){
  let prev,maxStep=0
  for(let i=0;i<=100;i++){
   const o=assembly(v,i/100),{pose,hands}=o
   maxStep=Math.max(maxStep,checkArms(pose,hands,prev?.pose).step)
   for(const [j,l] of hands.entries()){
    close(dist(l.elbow,pose.arms[j].elbow),0)
    if(prev)assert(l.hand[2]>prev.hands[j].hand[2])
   }
   if(v==='MG60'){
    close(dist(o.rocker,o.joint),286);close(dist(o.pin,o.joint),95);close(dist(E,o.pin),165)
    close(dist(o.load,o.rocker),563)
    if(prev)assert(o.load[2]>prev.load[2])
   }
   prev=o
  }
  for(const t of [0,.25,.46,.5,.75,1]){
   const m=scene(v,t)
   checkFingers(m)
   const verts=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
   close(Math.min(...verts('shin').map(p=>p[2])),0)
   close(Math.min(...verts('shorts').map(p=>p[2]+.06*Math.max(0,p[1]-45))),seat,.5)
   close(gap(m),0,.1)
   for(const p of verts('body')){
    const d=sub(p,E)
    if(dot(d,n)>=-171&&dot(d,n)<=-63)assert(dot(d,u)<(Math.abs(p[0])<160?-132:-191))
   }
   if(v==='MG60'){
     const wheel=m.meshes.filter(o=>o.tag==='disc').flatMap(o=>o.verts)
     const {load}=assembly(v,t)
     close(Math.max(...wheel.map(p=>len(cross(sub(p,load),X)))),225)
     assert.ok(Math.min(...wheel.map(p=>p[2]))>100)
   }
  }
  results[v]={samples:101,meshChecks:6,maxStep,plateDiameter:v==='MG60'?450:null}
 }
 return results
}

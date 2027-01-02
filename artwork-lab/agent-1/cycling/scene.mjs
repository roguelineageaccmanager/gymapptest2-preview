import {add,sub,X,Y,Z,spline,cross,len,dot} from '../../renderer/geometry.mjs'
import {motion} from '../../studies/cycles/motion.mjs'
import {scene as pedal} from '../../studies/cycles/scene.mjs'
import {both,forward,moveMeshes} from '../../library/athlete.mjs'
import assert from 'node:assert/strict'
export const variants=['road']
export const views={detail:{groups:['hand','bar','arm','body','shorts']}}
export const detailTime=()=>.32
const radius=343,drop=80,z=333+drop,dy=-Math.sqrt(422**2-drop**2)
const rear=[0,dy,z],front=[0,dy+1031,z],hub=[0,0,333]
const p=(c,d,h)=>add(c,forward(h),d)
function ring(m,c,r,s,tone,tag){
 const points=Array.from({length:65},(_,i)=>p(c,r,i*360/64))
 m.tube(points,s,tone,X,1,12,tag)
}
function roadWheel(m,c,back){
 m.group='wheel'
 ring(m,c,327,16,63,'tyre')
 ring(m,c,304,[12,12],130,'rim')
 for(let j=0;j<20;j++){
  const side=j%2?1:-1
  m.rod(p(add(c,X,side*27),19,j*18+side*35),p(c,295,j*18),1.85,104)
 }
 m.rod(add(c,X,-56),add(c,X,56),17,93)
 for(const s of both){
  m.rod(add(c,X,s*24),add(c,X,s*30),26,125)
  m.rod(add(c,X,s*54),add(c,X,s*65),10,69)
 }
 const axis=add(c,X,-39)
 ring(m,axis,73,6,137)
 for(let i=0;i<5;i++)m.rod(axis,p(axis,69,i*72),6,151)
 if(back)m.rod(add(c,X,35),add(c,X,56),46,115)
}
const visible=['body','leg','shorts','shin','arm','hand','crank','saddle']
export function scene(v,t){
 const m=pedal('studio',t)
 m.meshes=m.meshes.filter(o=>visible.includes(o.group));m.lines=m.lines.filter(o=>visible.includes(o.group))
 roadWheel(m,rear,true);roadWheel(m,front,false)
 m.group='frame'
 const seat=[0,-139,822],steer=[0,401,893],fork=[0,437,772],stem=[0,355,1058]
 m.rod(hub,seat,23,126)
 m.rod(seat,[0,-195,912],17,86)
 m.rod(hub,fork,31,151)
 m.rod(seat,steer,19,166)
 m.rod(fork,steer,25,126)
 m.rod(steer,stem,16,86)
 m.rod(stem,[0,482,1096],16,82)
 for(const s of both){
  const axle=add(rear,X,s*57)
  m.tube([add(hub,X,s*32),[s*62,-188,352],axle],12,117)
  m.rod(add(seat,X,s*12),axle,10,101)
  m.tube(spline([fork,add(fork,X,s*35),[s*54,506,652],add(front,X,s*56)]),14,118)
 }
 m.group='bar'
 m.rod([-25,482,1096],[25,482,1096],20,81)
 for(const {hand,rail,s} of m.pose.arms){
  m.rod([0,482,1096],add(hand,X,-65*s),14,98)
  m.rod(add(hand,X,-71*s),add(hand,X,57*s),16.5,65,'rail-grip')
  const k=(x,y,h)=>add(hand,[s*x,y,h])
  m.tube(spline([k(51,0,0),k(68,18,-2),k(68,80,-7),k(65,119,-67),k(65,84,-128),k(65,-27,-139)]),16,67)
  m.rod(k(68,86,8),k(65,148,-83),9,86)
 }
 m.group='chain'
 const center=add(hub,X,48)
 ring(m,center,96,7,88)
 for(let i=0;i<5;i++)m.rod(center,p(center,94,i*72),8,110)
 for(const s of both)m.rod(add(center,Z,s*96),add(add(rear,X,48),Z,s*45),4,79)
 const delta=[0,0,radius-z]
 moveMeshes(m,u=>add(u,delta))
 m.audit={machine:'road',wheelbase:1031,radius,drop,hub:add(hub,delta),pedals:motion('studio',t).centers.map(q=>add(q,delta)),hands:m.pose.arms.map(a=>add(a.hand,delta))}
 return m
}
export function validate(){
 let clearance=Infinity,angle=0
 for(let i=0;i<=200;i++){
  const time=i/100,k=motion('studio',time)
  for(const [j,l] of k.p.legs.entries()){
   const center=k.centers[j],foot=add(add(l.sole,l.toe,118),l.normal,-13)
   assert(len(sub(foot,center))<.01)
   assert(Math.abs(Math.hypot(center[1],center[2]-333)-172.5)<.01)
   assert(Math.abs(len(sub(l.hip,l.knee))-434)<.01)
   assert(Math.abs(len(sub(l.knee,l.ankle))-435)<.01)
   assert(Math.abs(len(sub(l.ankle,l.sole))-76)<.01)
   angle=Math.max(angle,l.flex)
   assert(l.flex<155)
   const a=k.p.arms[j]
   assert(len(sub(a.hand,[a.s*218,482,1096]))<.01)
  }
  if(i%20)continue
  const m=scene('road',time)
  for(const o of m.meshes.filter(o=>o.group==='frame'))for(const u of o.verts){
   for(const c of [rear,front]){
    const gap=Math.hypot(u[0],Math.hypot(u[1]-c[1],u[2]-radius)-327)-16
    assert(gap>0,'Frame intersects tyre '+u)
   }
  }
  for(const o of m.meshes.filter(o=>['shin','crank','leg'].includes(o.group)))for(const u of o.verts){
   clearance=Math.min(clearance,u[2])
   for(const c of [rear,front]){
    const gap=Math.hypot(u[0],Math.hypot(u[1]-c[1],u[2]-radius)-327)-16
    assert(gap>0)
   }
  }
  const wheels=m.meshes.filter(o=>o.tag==='tyre')
  assert.equal(wheels.length,2)
  for(const w of wheels)assert(Math.abs(Math.min(...w.verts.map(p=>p[2])))<.1)
  assert.equal(m.meshes.filter(o=>o.tag==='finger').length,10)
  for(const [j,hand] of m.audit.hands.entries())for(const o of m.meshes.filter(g=>g.tag==='finger').slice(j*5,j*5+5)){
   const r=Math.min(...o.verts.map(p=>len(cross(sub(p,hand),X))))
   assert(r>11&&r<17.5)
  }
 }
 assert(clearance>0)
 return {samples:201,meshes:11,angle,clearance,wheelbase:1031,crank:172.5}
}

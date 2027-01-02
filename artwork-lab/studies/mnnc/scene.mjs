import assert from 'node:assert/strict'
import {Model,add,X,Z,mul} from '../../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,blend,reachTo,moveMeshes,dist,checkBody} from '../../library/athlete.mjs'
import {box,checkIron} from '../../library/iron.mjs'
import {enclosure} from '../mnac/tower.mjs'
export const variants=['chest','neutral','overhand']
export const views={full:{yaw:139,elevation:21,pad:1.074},detail:{yaw:40,elevation:55,t:.23,groups:['body','arm','bar','hand']}}
export const detailVariants=['neutral','overhand']
const pivot=s=>[s*201,-90,1870]
function armsAt(id,t){
 const rev=id!=='chest',over=id==='overhand',dir=rev?-1:1
 const b=stance({hip:[0,0,562],lean:rev?10:-10,x:214,foot:s=>({sole:[s*214,394,0],toe:[s*.2,1,0],kneePole:[s*241,397,761]})})
 const transform=([x,y,z])=>[dir*x,dir*y,z]
 const angle=rev?blend(over?7:2,over?92:84,t):blend(83,-9,t)
 const joints=both.map(s=>{
   const P=transform(pivot(s*dir))
   const reach=[s*sin(angle),cos(angle),0],side=[cos(angle),-s*sin(angle),0]
   const lateral=mul(side,-s*dir)
   const grip=add(add(P,reach,615),Z,-773)
   const crossbar=add(add(grip,lateral,-88),Z,109)
   const contact=over?crossbar:grip
   const elbow=add(add(add(b.S(s),reach,263),lateral,188),Z,-105)
   const a=reachTo(b,s,contact,over?side:Z,over?1:s,elbow,28)
   return {a,grip,crossbar,P,lateral,reach}
 })
 return {b,joints,transform,angle}
}
function frame(m,t){
 const tower=new Model()
 enclosure(tower,[0,0,0],t*178)
 moveMeshes(tower,([x,y,z])=>[-968-x,y-253,z])
 m.meshes.push(...tower.meshes)
 const pole=(p,q,rad=42)=>m.tube([p,q],[rad,rad*.81],141,X,.56)
 const link=(p,q,rad=39)=>m.tube([p,q],rad,145,Z,.63)
 m.group='support'
 link([-930,-564,70],[0,-564,70])
 pole([0,-564,70],[0,183,70])
 pole([0,179,35],[0,-125,1008],41)
 m.block([0,180,25],[141,152,50],73)
 m.block([0,-574,22],[133,166,43],73)
 pole([0,56,255],[0,56,411],31)
 m.block([0,52,420],[217,368,54],145,14)
 box(m,[0,52,454],[337,417,78],-3,94,29)
 for(const h of [758,995]){
   const y=-136-(h-549)*.18
   box(m,[0,y,h],[287,71,219],-10,94,23)
   pole([0,y-54,h-156],[0,y-54,h+91],24)
 }
 m.tube([[0,-563,49],[0,-565,603],[0,-477,1614],[0,-470,1682],[0,-430,1741],[0,-372,1770],[0,-81,1770]],[48,42],139,X,.52)
 pole([0,-558,789],[0,-223,789],22)
 pole([0,-72,1770],[0,-72,1844],28)
 link([-891,-322,1263],[0,-457,1263],58)
 // Fixed axle at each side. Both configurations use the same return pulleys.
 m.tube([[-890,-286,1350],[-804,-299,1416],[-723,-326,1433],[-195,-395,1433],[0,-422,1556],[0,-414,1780]],33,141,Z,.64)
 for(const s of both){
   const p=pivot(s)
   link([0,-90,1838],p)
   m.rod(add(p,Z,-67),add(p,Z,118),29,99)
   m.rod(add(p,Z,-29),add(p,Z,-2),137,89)
   m.rod(add(p,Z,4),add(p,Z,20),133,166)
   m.rod(add(p,Z,20),add(p,Z,47),59,108)
   for(let j=0;j<7;j++){
     const a=j*23-10
     const hole=add(add(p,[s*cos(a),sin(a),0],112),Z,20)
     m.rod(hole,add(hole,Z,3),9,61)
   }
   m.rod(add(p,Z,118),add(p,Z,121),24,183)
 }
}
export function scene(id,t){
 const m=new Model(),{b,joints,transform}=armsAt(id,t)
 frame(m,t)
 const moving=new Model()
 const arms=joints.map(j=>j.a)
 for(const {P,grip,crossbar,lateral,reach} of joints){
   const top=add(grip,Z,810)
   const root=add(P,Z,39)
   const end=add(top,lateral,8)
   moving.group='lever'
   moving.tube([root,add(root,reach,161),add(end,reach,-87),add(end,reach,-38),add(end,Z,-32),add(end,Z,-67),add(grip,Z,191)],19,115,Z,.84)
   moving.rod(add(end,Z,-480),add(end,Z,-535),36,103)
   moving.rod(add(end,Z,-491),add(end,Z,-513),42,156)
   moving.group='bar'
   moving.rod(add(grip,Z,-138),add(grip,Z,200),15,155)
   moving.rod(add(grip,Z,-115),add(grip,Z,89),16.5,72,'grip')
   moving.rod(add(grip,Z,-140),add(grip,Z,-119),20,171)
   moving.rod(add(crossbar,lateral,-94),add(crossbar,lateral,93),16.5,72,'grip')
   moving.rod(add(crossbar,lateral,-104),add(crossbar,lateral,-93),19,153)
 }
 avatar(moving,b,arms,t,{head:id==='chest'?4:-7})
 checkBody(moving)
 checkIron(moving)
 moveMeshes(moving,transform)
 m.meshes.push(...moving.meshes);m.lines.push(...moving.lines)
 m.audit={machine:'MNNC',configuration:id==='chest'?'facing away from pad':'facing pad',contact:arms.map(a=>transform(a.hand)),pivot:both.map(pivot)}
 return m
}
export function validate(){
 return variants.map(id=>{
   let maxWrist=0,maxStep=0,previous
   for(let j=0;j<=100;j++){
     const {joints}=armsAt(id,j/100)
     const tips=joints.map(j=>add(j.crossbar,j.lateral,-104))
     assert.ok(Math.min(...tips.map(p=>Math.abs(p[0])))>19,'Crossbars touching')
     for(const {a,P,grip,crossbar} of joints){
       assert.ok(Math.abs(dist(add(P,Z,-773),grip)-615)<.001)
       assert.ok(Math.abs(dist(grip,crossbar)-Math.hypot(88,109))<.001)
       assert.ok(dist(a.hand,id==='overhand'?crossbar:grip)<.001)
       assert.ok(a.flex>4&&a.flex<120&&a.bend<30)
       maxWrist=Math.max(a.bend,maxWrist)
       if(previous)maxStep=Math.max(maxStep,dist(previous.find(x=>x.a.s===a.s).a.elbow,a.elbow))
     }
     previous=joints
   }
   assert.ok(maxStep<25,'Elbow jump '+maxStep)
   return {id,samples:101,radius:615,maxWrist,maxStep}
 })
}

import assert from 'node:assert/strict'
import {add,sub,X,Y,Z,unit,ortho,cross,len,dot} from '../renderer/geometry.mjs'
import {both,rotate,dist} from './athlete.mjs'
export function box(m,c,dims,tilt,tone=132,r=12){
 const start=m.meshes.length
 m.block([0,0,0],dims,tone,r,.37)
 for(const o of m.meshes.slice(start))o.verts=o.verts.map(p=>add(c,rotate(p,tilt)))
}
export function bench(m,hip,lean=0,back=true,length=930,prone=false){
 m.group='support'
 const h=hip[2]-103,front=hip[1]+(prone?-1:1)*105,oa=[0,front,h-87]
 const pad=add(hip,rotate([0,prone?155:-156,0],lean))
 const top=add(pad,rotate(Z,lean),length-90)
 const rear=back?top[1]:front-420
 const floor=(y,z=35)=>[0,y,z]
 const post=(p,q,w=33)=>m.tube([p,q],[w,30],153,X,.45)
 const x1=front+(prone?-1:1)*110,x2=prone?Math.max(front+440,rear-110):Math.min(front-410,rear+110)
 post(floor(x1),floor(x2))
 for(const y of [x1,x2]){
   m.tube([[-235,y,34],[235,y,34]],[33,29],156,Z,.49)
   for(const s of both)m.block([s*219,y,33],[50,84,66],65,9,.47)
 }
 if(Math.abs(lean)<75) {
   box(m,[0,front,h-38],[320,402,76],0,99,23)
   post(floor(x1),oa)
   post(add(oa,Y,-142),add(oa,Y,145))
 }
 if(back){
   const y=prone?42:-42
   const frame=add(pad,rotate([0,y,0],lean))
   const end=add(frame,rotate(Z,lean),length-90)
   post(frame,end)
   post(floor(x2),add(frame,rotate(Z,lean),length*.63))
   if(Math.abs(lean)>=75)post(floor(x1),frame)
   box(m,add(pad,rotate(Z,lean),length/2-85),[303,72,length],lean,99,22)
 }else post(floor(x2),oa)
}
function wheel(m,c,axis,radius,half,tone,hex=false){
 const u=ortho(Math.abs(axis[2])<.96?Z:Y,axis),v=unit(cross(u,axis))
 const rows=[[-1,.87],[-.77,1],[.77,1],[1,.87]]
 m.skin(rows.map(([k,r])=>[...add(c,axis,k*half),r*radius,r*radius]),u,v,tone,1,hex?6:54,'rim')
 for(const s of both){
   const e=add(c,axis,s*half)
   m.rod(e,add(e,axis,s*2),radius*.78,tone+23)
   m.rod(add(e,axis,s*2),add(e,axis,s*5),Math.min(48,radius*.37),76)
 }
}
export function dumbbell(m,a,large=false){
 const {hand:c,rail:u}=a
 const p=d=>add(c,u,d)
 m.group='bar'
 m.rod(p(-111),p(111),16.5,155,'grip')
 for(const s of both){
   m.rod(p(s*62),p(s*88),23,108)
   wheel(m,p(s*104),u,large?104:84,35,79,true)
   m.rod(p(141*s),p(145*s),17,157)
 }
}
export function bar(m,arms,{radius=225,half=1100,ez=false}={}){
 const [a,b]=arms
 assert.ok(Math.abs(a.hand[1]-b.hand[1])<.01&&Math.abs(a.hand[2]-b.hand[2])<.01,'Bar skew')
 const c=[0,a.hand[1],a.hand[2]],p=x=>add(c,X,x)
 const inner=half*.60
 m.group='bar'
 if(ez){
   // Two fixed angled sections on each side share the same 198 mm bend.
   const d=unit(cross(X,arms[0].direction))
   const delta=58*Math.tan(Math.PI/10)
   const points=[p(-inner),...[-314,-198,-82,82,198,314].map(x=>add(p(x),d,Math.abs(x)===198?delta:-delta)),p(inner)]
   for(let j=1;j<points.length;j++)m.rod(points[j-1],points[j],15.5,175,'grip')
   for(const pt of points.slice(1,-1))m.oval(pt,[15.5,15.5,15.5],175)
 }else m.rod(p(-inner),p(inner),15,166,'grip')
 for(const a of arms){
   assert.ok(Math.abs(a.hand[0])+55<inner)
   m.rod(add(a.hand,a.rail,-61),add(a.hand,a.rail,61),16.5,103,'grip')
   const s=a.s
   m.rod(p(inner*s),p(s*(inner+27)),36,82)
   m.rod(p(s*(inner+25)),p(s*half),25,188)
   m.rod(p(s*(half-4)),p(s*(half+2)),25,92)
   m.rod(p(s*(half+2)),p(s*(half+4)),17,165)
   const count=radius>180?2:1
   for(let j=0;j<count;j++)wheel(m,p(s*(inner+60+j*57)),X,radius,25,j?100:77)
   m.rod(p(s*(inner+36+count*57)),p(s*(inner+58+count*57)),36,68)
 }
 return c
}
export function checkIron(m,sides=both){
 const grips=m.meshes.filter(x=>x.tag==='grip')
 const mean=p=>p.reduce((c,q)=>add(c,q,1/p.length),[0,0,0])
 for(const a of m.pose.arms.filter(a=>sides.includes(a.s))){
  assert.ok(grips.some(o=>{
    const p=mean(o.verts.slice(0,24)),q=mean(o.verts.slice(-24)),v=unit(sub(q,p))
    return len(cross(sub(a.hand,p),v))<.01&&dot(sub(a.hand,p),sub(a.hand,q))<0&&Math.abs(dot(v,a.rail))>.999
  }),'Missing grip')
  const fingers=m.meshes.filter(o=>o.tag==='finger').slice(a.s<0?0:5,a.s<0?5:10)
  for(const finger of fingers){
   const near=Math.min(...finger.verts.map(p=>len(cross(sub(p,a.hand),a.rail))))
   assert.ok(near>11&&near<17.5)
  }
 }
 if(sides.length===2)assert.ok(dist(...m.pose.arms.map(a=>a.hand))>98)
}

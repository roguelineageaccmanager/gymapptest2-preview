import assert from 'node:assert/strict'
import {Model,add,X,Z,sub,unit,dot} from '../../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,blend,swing,moveMeshes,dist,checkBody} from '../../library/athlete.mjs'
import {box,checkIron} from '../../library/iron.mjs'
import {enclosure} from '../mnac/tower.mjs'
export const variants=['mntp','mnxp']
export const hasDetail=false
export const views={full:{yaw:142,elevation:19,pad:1.074}}
const beam=(m,a,b,r=33)=>m.tube([a,b],[r,r*.82],142,X,.59)
const cap=(m,p,r=48)=>m.rod(add(p,Z,-20),add(p,Z,20),r,84)
function setup(id,t){
 const rear=id==='mnxp'
 const b=stance({hip:[0,0,rear?584:582],lean:rear?11:-12,foot:s=>({sole:[s*206,394,0],toe:[s*.19,1,0],kneePole:[s*224,410,765]})})
 const angle=rear?blend(-9,84,t):blend(77,-4,t)
 const joints=both.map(s=>{
   const U=[s*sin(angle),cos(angle),0],out=[s*cos(angle),-sin(angle),0]
   const F=rear?unit(add(U,Z,-.18)):unit(add(Z,U,.31))
   const a=swing(b,s,add(U,Z,rear?-.065:-.245),F,rear?Z:out,rear?s:-s)
   const pad=add(add(a.elbow,F,rear?82:83),out,rear?114:-82)
   const pivot=[a.S[0],a.S[1],rear?1713:274]
   return {a,out,U,F,pad,pivot}
 })
 return {rear,b,joints}
}
function machine(m,rear,joints,t){
 const tower=new Model()
 enclosure(tower,[0,0,0],t*147)
 moveMeshes(tower,([x,y,z])=>[x+(rear?1042:-1082),y+(rear?195:-165),z])
 if(!rear)moveMeshes(tower,([x,y,z])=>[-2164-x,y,z])
 m.meshes.push(...tower.meshes)
 const sign=rear?1:-1
 const cross=(p,q,r=45)=>m.tube([p,q],[r,r*.87],146,Z,.63)
 const mast=[0,sign*466,69],crossTop=rear?1260:1030,col=rear?1042:-1082
 m.group='base'
 cross([col,mast[1],69],mast)
 beam(m,mast,[0,-sign*240,69],48)
 m.block([0,-sign*214,27],[135,132,54],76)
 beam(m,[0,-sign*217,54],[0,-sign*23,441],49)
 beam(m,mast,[0,mast[1],crossTop],42)
 cross([col-sign*91,mast[1],crossTop],[0,mast[1],crossTop],55)
 m.group='support'
 m.rod([0,0,313],[0,0,456],46,165)
 m.rod([0,0,419],[0,0,449],64,85)
 box(m,[0,-sign*47,470],[354,415,76],-3*sign,89,29)
 if(rear){
   box(m,[0,208,998],[272,68,263],11,89,20)
   beam(m,[0,226,977],[0,461,977],23)
   beam(m,[0,464,1214],[0,364,1580],38)
   beam(m,[0,364,1580],[0,106,1667],34)
   cross([0,105,1670],joints[0].pivot)
   cross([0,105,1670],joints[1].pivot)
 }else{
   beam(m,[0,-421,81],[0,-159,416],43)
   beam(m,[0,-159,416],[0,-361,1338],32)
   for(const [z,r] of [[711,384],[1046,228],[1286,226]])box(m,[0,-156-(z-582)*.213,z],[z===711?322:243,85,r],-12,94,23)
   cross(joints[0].pivot,joints[1].pivot)
   beam(m,[0,-112,274],[0,-303,166],29)
   m.tube([[-1062,-478,70],[-1062,-123,91],[-1062,-63,150],[-1062,-63,417],[-1062,-105,493],[-1062,-279,493]],30,138,X,.88)
 }
 for(const {a,out,U,F,pad,pivot} of joints){
   m.group='joint'
   cap(m,pivot,rear?89:104)
   cap(m,add(pivot,Z,rear?39:-35),58)
   m.rod(add(pivot,Z,-57),add(pivot,Z,69),19,177)
   m.group='lever'
   if(rear){
     const root=add(pivot,Z,-38)
     const end=add(add(pad,Z,447),U,-32)
     const axis=unit(sub(end,pad))
     const p=d=>add(pad,axis,d)
     beam(m,root,end,25)
     m.rod(end,p(-147),25,119)
     cap(m,end,36)
     m.rod(p(-186),p(197),71,92,'roller')
     m.rod(p(-198),p(-185),53,151)
     m.rod(p(194),p(205),53,146)
   }else{
     const behind=add(pad,out,-68)
     const below=add(behind,F,-184)
     const hinge=add(pivot,Z,41)
     const edge=add(pad,U,357)
     const hook=add(a.hand,out,-145)
     m.tube([hinge,add(edge,Z,-642),add(edge,Z,-396),below,behind,add(behind,F,127),hook],[23,21],142,X,.75)
     const p=d=>add(pad,F,d)
     m.tube([p(-130),p(-115),p(115),p(130)],[38,97],89,out,.44,36,'pad')
     m.rod(add(pad,out,-99),add(pad,out,-33),37,125)
     m.group='bar'
     m.rod(hook,add(a.hand,out,94),16.5,91,'grip')
     m.rod(add(a.hand,out,90),add(a.hand,out,101),20,171)
   }
 }
}
export function scene(id,t){
 const m=new Model(),{b,joints,rear}=setup(id,t)
 machine(m,rear,joints,t)
 avatar(m,b,joints.map(j=>j.a),t,{head:rear?-7:4})
 checkBody(m)
 if(!rear)checkIron(m)
 const gaps=contactGaps(m,joints,rear)
 if(rear)moveMeshes(m,([x,y,z])=>[-x,-y,z])
 m.audit={gaps,machine:id.toUpperCase(),interface:rear?'rollers':'elbow pads and fixed rails',pivot:joints.map(j=>j.pivot),arms:joints.map(j=>j.a.flex)}
 return m
}
function contactGaps(m,joints,rear){
 const arms=m.meshes.filter(o=>o.group==='arm')
 return joints.map(({pad,U,F,out},i)=>{
   const points=arms[4*i+2].verts.map(v=>sub(v,pad))
   const axis=rear?unit(add([0,0,447],U,-32)):F
   const gap=points.filter(v=>Math.abs(dot(v,axis))<119).map(v=>{
     if(!rear)return dot(v,out)-38
     return dist(v,add([0,0,0],axis,dot(v,axis)))-71
   })
   return Math.min(...gap)
 })
}
export function validate(){
 return variants.map(id=>{
   const init=setup(id,0)
   let drift=0
   for(let j=0;j<=100;j++){
     const {joints,rear}=setup(id,j/100)
     for(const [i,{a,pad,pivot,F,out}] of joints.entries()){
       const origin=init.joints[i]
       const rad=dist(origin.pad,origin.pivot)
       drift=Math.max(drift,Math.abs(dist(pad,pivot)-rad))
       const lateral=sub(pad,a.elbow)
       assert.ok(Math.abs(dot(lateral,out)-(rear?114:-82))<.001)
       assert.ok(Math.abs(dot(lateral,F)-(rear?82:83))<.001)
       assert.ok(Math.abs(a.flex-origin.a.flex)<.001)
       assert.ok(dist(pivot,origin.pivot)<.001&&dist(a.S,origin.a.S)<.001)
     }
   }
   assert.ok(drift<.001)
   const gaps=[0,.25,.5,.75,1].flatMap(t=>scene(id,t).audit.gaps)
   assert.ok(gaps.every(n=>n<0&&n>-3.5),'Pad clearance '+gaps)
   return {id,samples:101,drift,compression:gaps.map(n=>-n)}
 })
}

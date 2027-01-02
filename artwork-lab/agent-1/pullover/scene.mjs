import assert from 'node:assert/strict'
import {Model,add,sub,dot,mul,cross,unit,mix,len,rad,X,Y,Z,spline} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {checkArms,checkFingers} from '../../studies/pulldowns/quality.mjs'
import {shoes,supportHead} from '../../studies/mg50/shoes.mjs'
import {tilt,pad,beam,close,dist} from '../../studies/mg50/parts.mjs'
import {sleeve} from '../rows/wheel.mjs'
export const variants=['MG90']
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','bar','link','lever']}}
export const detailTime=()=>.61
const seat=442,hip=[0,0,seat+103],lean=-12,sides=[-1,1]
const up=tilt(90-lean),front=tilt(-lean)
const spine=(h,d=0)=>add(add(hip,up,h),front,d)
const back=spine(704,-156),S=spine(548),ex=(p,x)=>add(p,X,x)
export function assembly(t){
 const a=53-118*t,u=tilt(a),n=tilt(a-90),f=tilt(a+71)
 const E=add(S,u,Math.sqrt(322**2-51**2)),H=add(E,f,334)
 const hands=sides.map(s=>({s,hand:ex(H,248*s),elbow:ex(E,248*s),rail:X,palm:1,pole:ex(E,248*s)}))
 const feet=sides.map(s=>({sole:[s*189,452,0],toe:unit([s*.14,1,0]),normal:Z}))
 const pose=solveSeated({hands,feet,hip,lean,t})
 const axis=[0,-346,714],dir=tilt(-132-82*t),load=add(axis,dir,492)
 return {hands,pose,u,n,f,E,H,axis,load,dir}
}
const shaft=(m,p,r,w,t)=>m.rod(ex(p,-w/2),ex(p,w/2),r,t)
function frame(m){
 m.group='base'
 for(const s of sides){
  const at=(x,y,z)=>[x*s,y,z],x=469*s
  m.tube(spline([at(469,432,53),at(469,-661,53),at(438,-812,53),at(309,-848,53),at(0,-848,53)]),[34,45],149,X,.54)
  for(const [w,y] of [[469,396],[313,-843]])m.block(at(w,y,15),[96,105,30],74,9)
  m.tube(spline([at(469,-486,59),at(456,-454,427),at(449,-346,714),at(407,-230,953),ex(S,400*s)]),[37,49],146,X,.43)
  shaft(m,ex(S,402*s),64,127,99)
  shaft(m,ex(S,402*s),34,139,172)
  shaft(m,ex(S,402*s),16,145,80)
  for(let i=0;i<3;i++)shaft(m,at(462,-460,337-i*44),10,98,202)
 }
 m.tube([[-473,-486,70],[473,-486,70]],[47,51],134,Z,.6)
 m.tube([[-468,143,64],[468,143,64]],[39,42],146,Z,.6)
 m.tube(spline([[0,143,60],[0,62,307],[0,-187,423],spine(730,-219)]),[41,46],147,X,.61)
 beam(m,[0,-487,78],spine(347,-219),76,73,137)
 beam(m,[0,-85,seat-111],[0,155,seat-111],102,58,115)
 shaft(m,[0,133,seat-105],14,211,89)
 shaft(m,[91,133,seat-105],18,52,207)
 m.group='saddle'
 pad(m,[0,26,seat-42],Y,350,318,84,96)
 m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>[x,y,z-.09*Math.max(0,y-33)])
 pad(m,spine(271,-156),up,302,567,84,98)
 pad(m,back,up,274,265,84,96)
}
const offset=63
function drive(m,o){
 const {hands,axis,dir,load,E,H,u,n,f}=o
 for(const s of sides){
  const at=(p,x)=>ex(p,x*s)
  m.group='drive'
  const pivot=at(axis,478),end=at(load,478)
  shaft(m,pivot,102,146,101)
  shaft(m,pivot,69,150,122)
  shaft(m,at(axis,546),24,19,205)
  beam(m,pivot,end,68,88,158)
  shaft(m,end,45,158,89)
  sleeve(m,at(load,566),mul(X,s),dir,313,0,'disc')
  const cam=at(S,479)
  shaft(m,cam,74,48,98)
  shaft(m,cam,48,59,131)
  shaft(m,cam,29,69,176)
  const belt=unit(cross(X,sub(S,axis)))
  for(const j of sides)m.rod(add(cam,belt,j*100*82/118),add(pivot,belt,j*100),6,73)
  m.group='lever'
  const elbow=at(E,371),side=at(H,360)
  m.tube(spline([at(S,368),add(elbow,u,-79),add(elbow,u,42),add(side,f,-61),side]),[27,34],152,X,.52)
  m.group='link'
  const padP=add(add(E,u,-83),n,offset+31)
  pad(m,at(padP,261),u,124,190,62,94)
  pad(m,at(add(padP,n,39),261),u,122,176,17,75)
  const root=at(add(padP,n,49),227)
  shaft(m,ex(root,s*61),16,181,137)
  m.rod(ex(root,s*142),elbow,21,145)
  m.group='bar'
  shaft(m,at(H,248),16.5,177,86)
  m.meshes.at(-1).tag='rail-grip'
  m.rod(at(H,336),side,18,150)
  m.rod(at(H,325),at(H,344),20,102)
  m.rod(at(H,154),at(H,164),19,159)
 }
 shaft(m,H,16,319,150)
}
export function scene(v,t){
 const m=new Model(),o=assembly(t)
 frame(m);drive(m,o);drawSeated(m,o.pose)
 supportHead(m,hip,lean,back,84);shoes(m,o.pose)
 m.audit={machine:v,contacts:o.hands.map(l=>l.hand),plateDiameter:450}
 return m
}
export function gap(m,o){
 const ds=m.meshes.filter(p=>p.group==='arm').flatMap(p=>p.verts).map(p=>sub(p,o.E)).filter(d=>Math.abs(dot(d,o.u)+83)<84)
 return offset-Math.max(...ds.map(d=>dot(d,o.n)))
}
export function validate(){
 let prev,maxStep=0
 const first=assembly(0)
 for(let i=0;i<=100;i++){
  const o=assembly(i/100),{hands,pose}=o
  maxStep=Math.max(maxStep,checkArms(pose,hands,prev?.pose).step)
  for(const [j,l] of hands.entries()){
   close(dist(l.elbow,pose.arms[j].elbow),0)
   close(dist(l.hand,pose.arms[j].S),dist(first.hands[j].hand,pose.arms[j].S))
  }
  close(dist(o.load,o.axis),492)
  if(prev)assert(o.load[2]>prev.load[2])
  prev=o
 }
 for(const t of [0,.25,.5,.61,.75,1]){
  const m=scene('MG90',t),o=assembly(t)
  checkFingers(m)
  const verts=g=>m.meshes.filter(p=>p.group===g).flatMap(p=>p.verts)
  close(Math.min(...verts('shin').map(p=>p[2])),0)
  close(Math.min(...verts('shorts').map(p=>p[2]+.09*Math.max(0,p[1]-33))),seat,.5)
  close(Math.min(...m.meshes.filter(p=>p.group==='body')[1].verts.map(p=>dot(sub(p,hip),front))),-114,.01)
  close(gap(m,o),0,.1)
  for(const p of verts('body')){
    const d=sub(p,o.E)
    if(Math.abs(dot(d,o.u)+83)<95&&Math.abs(dot(d,o.n)-94)<31)assert(Math.abs(p[0])<199)
    assert(len(cross(sub(p,o.H),X))>18)
  }
  for(const s of sides){
   const wheel=m.meshes.filter(p=>p.tag==='disc').flatMap(p=>p.verts).filter(p=>p[0]*s>0)
   close(Math.max(...wheel.map(p=>len(cross(sub(p,o.load),X)))),225)
   assert(Math.min(...wheel.map(p=>p[2]))>100)
  }
 }
 return {MG90:{samples:101,meshChecks:6,maxStep,plateDiameter:450,loadRiseMm:prev.load[2]-first.load[2]}}
}

import assert from 'node:assert/strict'
import {Model,add,X,Z,sub,len,dot,cross} from '../../renderer/geometry.mjs'
import {forward,stance,both,reachTo,avatar,checkBody,rotate} from '../../library/athlete.mjs'
import {sleeve} from '../rows/wheel.mjs'
export const variants=['close','wide']
export const views={detail:{groups:['handle','forearm','hand']}}
export const detailTime=()=>.31
const pivot=[0,-1305,65]
function rig(v,t){
 const wide=v==='wide',angle=10.25+t*12.6
 const axis=forward(angle),up=forward(90+angle)
 const pt=(d,x=0,h=0)=>add(add(add(pivot,axis,d),X,x),up,h)
 const b=stance({x:218,dy:-312,height:816,lean:68-5*t,turn:9,reach:22-40*t})
 const hands=both.map(s=>pt(1550,s*(wide?350:127),56))
 const arms=both.map((s,i)=>reachTo(b,s,hands[i],wide?X:axis,wide?1:-s,add(b.S(s),[s*(wide?520:90),-540,110]),28))
 return {angle,axis,up,pt,b,arms,hands}
}
export function scene(v,t){
 const {axis,up,pt,b,arms,hands,angle}=rig(v,t),m=new Model()
 const a=(x,y,h)=>[x,pivot[1]+y,h]
 m.group='base'
 m.block(a(0,0,13),[306,244,26],81,11)
 for(const s of both){
  for(const d of [-81,81])m.rod(a(s*118,d,25),a(s*118,d,34),12,143)
  m.block(a(s*44,1,50),[12,91,67],118,4)
  m.rod(a(s*50,0,65),a(s*56,0,65),16,153)
  m.rod(a(s*56,0,65),a(s*60,0,65),9,90)
 }
 m.rod(a(54,0,65),a(-54,0,65),11,175)
 m.group='bar'
 m.rod(pt(0),pt(224),33,96)
 m.rod(pt(198),pt(231),37,60)
 m.rod(pt(223),pt(1464),15,166)
 m.rod(pt(1414),pt(1442),33,112)
 m.rod(pt(1441),pt(1850),24.8,187)
 m.group='handle'
 m.rod(pt(1492),pt(1667),34,75)
 m.rod(pt(1492),pt(1504),36,150)
 m.rod(pt(1658),pt(1670),36,146)
 // Both grips are on the same welded offset yoke. The middle clears the shaft.
 for(const s of both){
  const k=(x,d,h=56)=>pt(d,s*x,h)
  m.tube([k(0,1650,0),k(68,1650,18),k(110,1650,50),k(127,1650),k(204,1650),k(249,1550),k(441,1550)],18,117)
  m.rod(k(127,1440),k(127,1650),15,124)
  m.rod(k(127,1450),k(127,1638),16,67,'grip')
  m.rod(k(127,1439),k(127,1450),18,155)
  m.rod(k(270,1550),k(432,1550),18,66,'grip')
  m.rod(k(431,1550),k(443,1550),19,159)
 }
 m.group='load'
 sleeve(m,pt(1876),axis,up,233,.33,'disc')
 m.rod(pt(1954),pt(1984),32,82)
 avatar(m,b,arms,t,{head:-8})
 m.audit={pivot,hands,barAngle:angle,plateCenter:pt(1920),plateDiameter:450,visualPlateKg:20,spacingMm:v==='close'?254:700}
 return m
}
export function contact(v,t){
 const m=scene(v,t)
 // Rotate the isolated assembly as one rigid object for the inset.
 // Present the complete forearm and grip pair on the same local plane.
 for(const [k,part] of [['meshes','verts'],['lines','path']])for(const o of m[k]){
  if(o.group==='arm'&&Math.max(...o[part].map(p=>p[2]))<m.pose.arms[0].elbow[2]+53)o.group='forearm'
  if(views.detail.groups.includes(o.group))o[part]=o[part].map(p=>rotate(p,-56))
 }
 return m
}
function inspect(v){
 let kneeGap=Infinity,minPlate=Infinity,wrist=0,maxStep=0,previous
 for(let i=0;i<=100;i++){
  const t=i/100,{pt,b,axis,arms,hands}=rig(v,t)
  for(const [k,o] of arms.entries()){
   const hand=hands[k]
   assert(len(sub(o.hand,hand))<1e-5)
   assert(Math.abs(dot(o.rail,v==='wide'?X:axis))>.999)
   assert(o.flex<130&&o.flex>10)
   wrist=Math.max(wrist,o.bend)
   const {knee}=b.legs[k]
   for(const p of [hand,pt(1450,127*o.s,56),pt(1550,270*o.s,56)])kneeGap=Math.min(kneeGap,len(sub(p,knee))-96)
  }
  if(previous)maxStep=Math.max(maxStep,len(sub(previous,arms[0].elbow)))
  previous=arms[0].elbow
  if(i%10)continue
  const m=scene(v,t)
  checkBody(m)
  const plates=m.meshes.filter(o=>o.tag==='disc').flatMap(o=>o.verts)
  minPlate=Math.min(minPlate,...plates.map(p=>p[2]))
  assert(Math.abs(Math.max(...plates.map(p=>len(cross(sub(p,pt(1920)),axis))))-225)<.02)
  const grips=m.meshes.filter(o=>o.tag==='grip')
  for(const o of arms){
   const grip=grips.find(g=>g.verts.every(p=>Math.abs(dot(sub(p,o.hand),o.rail))<112)&&Math.min(...g.verts.map(p=>len(cross(sub(p,o.hand),o.rail))))<19)
   assert(grip)
   const fingers=m.meshes.filter(g=>g.tag==='finger'&&g.verts[0][0]*o.s>0)
   assert.equal(fingers.length,5)
   for(const g of fingers)assert(Math.min(...g.verts.map(p=>len(cross(sub(p,o.hand),o.rail))))<20)
  }
 }
 assert(kneeGap>0&&minPlate>0&&maxStep<25&&wrist<=28.01,JSON.stringify({kneeGap,minPlate,maxStep,wrist}))
 return {samples:101,meshChecks:11,kneeGap,minPlate,wrist,maxStep}
}
export const validate=()=>Object.fromEntries(variants.map(v=>[v,inspect(v)]))

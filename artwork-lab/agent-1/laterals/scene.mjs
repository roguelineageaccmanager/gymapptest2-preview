import assert from 'node:assert/strict'
import {Model,add,sub,dot,mul,cross,unit,mix,len,rad,X,Y,Z,spline} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {checkArms,checkFingers} from '../../studies/pulldowns/quality.mjs'
import {shoes,supportHead} from '../../studies/mg50/shoes.mjs'
import {tilt,pad,beam,close,dist} from '../../studies/mg50/parts.mjs'
import {enclosure} from '../mnac/tower.mjs'
export const variants=['both','single']
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','bar','link','roller']}}
export const detailTime=()=>.51
const seat=493,hip=[0,0,seat+103],lean=-8,up=tilt(90-lean),front=tilt(-lean),sides=[-1,1]
const spine=(h,d=0)=>add(add(hip,up,h),front,d)
const back=spine(704,-156)
function lever(s,t){
 const a=(14+t*72)*rad,radial=add(mul(X,s*Math.sin(a)),up,-Math.cos(a))
 const normal=add(mul(X,s*Math.cos(a)),up,Math.sin(a))
 const S=add(spine(548),X,s*197)
 const p=(u,n,f)=>add(add(add(S,radial,u),normal,n),front,f)
 const pivot=p(0,0,-289),elbow=p(322,0,0)
 const hand=p(322,0,334),rail=mul(radial,-1)
 return {s,pivot,p,normal,radial,elbow,hand,rail,palm:-s,pole:elbow}
}
export function assembly(v,t){
 const hands=sides.map(s=>lever(s,s===-1&&v==='single'?0:t))
 const feet=sides.map(s=>({sole:[s*185,428,0],toe:unit([s*.14,1,0]),normal:Z}))
 return {hands,pose:solveSeated({hands,feet,hip,lean,t})}
}
const shaft=(m,p,axis,length,r,tone)=>m.rod(add(p,axis,-length/2),add(p,axis,length/2),r,tone)
function frame(m,t){
 const tower=new Model()
 enclosure(tower,[0,0,0],t*207)
 for(const o of tower.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>[-805-x,-60-y,z])})
 m.group='base'
 const crossbar=spine(548,-289),rear=[0,-394,55]
 for(const pt of [[0,142,14],[0,-392,14],[-805,332,13],[-805,-444,13]])m.block(pt,[112,95,28],68,12)
 m.tube(spline([[0,145,54],rear,[0,-397,266],crossbar]),[43,38],149,X,.55)
 m.tube([rear,[-805,-392,55]],[42,37],146,Z,.52)
 m.tube([[0,-394,597],[-805,-392,597]],[39,39],139,Z,.55)
 const axle=sides.map(s=>add(crossbar,X,197*s))
 m.tube(axle,[48,47],137,Z,.55)
 beam(m,[0,-376,694],spine(700,-225),79,74,153)
 beam(m,spine(72,-209),spine(700,-209),73,60,143)
 m.tube([[0,146,54],[0,60,seat-68]],[44,41],136,X,.5)
 beam(m,[0,-105,seat-105],[0,175,seat-105],97,47,114)
 shaft(m,[0,156,seat-120],X,202,18,98)
 for(const s of sides)shaft(m,[s*94,156,seat-120],X,27,22,203)
 for(let i=0;i<5;i++)shaft(m,[0,103-i*12,111+i*50],X,93,7,79)
 m.group='pad'
 pad(m,[0,39,seat-43],Y,348,335,86,94)
 const cushion=m.meshes.at(-1)
 cushion.verts=cushion.verts.map(([x,y,z])=>[x,y,z-.26*Math.max(0,y-12)])
 pad(m,spine(273,-156),up,297,575,84,94)
 pad(m,back,up,270,258,84,95)
 m.group='base'
 for(const s of sides){
   const pulley=[s*295,-395,618]
   m.tube([[0,-394,597],add(pulley,front,-33)],[20,19],133,Z,.51)
   shaft(m,add(pulley,front,-16),front,78,15,103)
   shaft(m,pulley,front,52,68,85)
   shaft(m,pulley,front,60,30,177)
   m.rod([s*197,-405,1130],pulley,5,55)
 }
 m.rod([-298,-402,611],[-723,-323,1291],5,66)
}
export const padOffset=45
function moving(m,l){
 const {s,p,pivot,normal,radial,hand,rail}=l
 m.group='lever'
 shaft(m,pivot,front,133,61,97)
 shaft(m,pivot,front,141,32,167)
 shaft(m,pivot,front,147,15,73)
 m.tube(spline([pivot,p(212,101,-289),p(310,133,-289),p(324,131,-239),p(324,131,75)]),[22,25],155,normal,.53)
 shaft(m,p(-66,0,-309),radial,159,27,108)
 shaft(m,p(-141,0,-309),front,71,41,97)
 m.group='roller'
 const surface=(width,height,depth,n,tone,tag)=>{
   const section=[[-.5,.75,.66],[-.46,.94,.88],[-.40,1,1],[.40,1,1],[.46,.94,.88],[.5,.75,.66]]
   m.skin(section.map(([d,w,h])=>[...p(320+width*d,n,43),w*height/2,h*depth/2]),front,normal,tone,.50,36,tag)
 }
 surface(200,206,64,padOffset+32,95,'elbow-pad')
 surface(184,198,17,padOffset+70,77,'backing')
 m.group='link'
 m.tube(spline([p(321,131,45),p(329,131,142),p(365,104,224),p(420,59,296),p(419,0,334)]),17,155)
 shaft(m,p(395,71,259),radial,86,11,101)
 shaft(m,p(366,71,259),front,94,12,190)
 m.group='bar'
 m.rod(add(hand,rail,-101),add(hand,rail,101),16.5,91,'rail-grip')
 for(const d of [-99,99])shaft(m,add(hand,rail,d),rail,11,18,167)
}
export function contact(v,t){
 const {hands,pose}=assembly(v,t),m=new Model()
 frame(m,t)
 for(const h of hands)moving(m,h)
 drawSeated(m,pose)
 supportHead(m,hip,lean,back,84)
 shoes(m,pose)
 m.audit={machine:'MNKC',contacts:hands.map(l=>l.hand),pivots:hands.map(l=>l.pivot),stationYaw:0}
 return m
}
export function scene(v,t){
 return contact(v,t)
}
export function padGap(m,l) {
 const points=m.meshes.filter(o=>o.group==='arm').flatMap(o=>o.verts).map(p=>sub(p,l.elbow)).filter(d=>Math.abs(dot(d,front)-43)<90&&Math.abs(dot(d,l.radial))<80)
 return padOffset-Math.max(...points.map(d=>dot(d,l.normal)))
}
export function validate(){
 const results={}
 for(const v of variants){
  const first=assembly(v,0)
  let prev,maxStep=0,maxPadCompression=0
  for(let i=0;i<=100;i++){
   const {pose,hands}=assembly(v,i/100)
   maxStep=Math.max(maxStep,checkArms(pose,hands,prev).step)
   for(const [j,l] of hands.entries()){
    close(dist(l.elbow,pose.arms[j].elbow),0)
    close(dot(mul(cross(l.rail,front),l.palm),l.normal),1)
    close(dist(l.hand,l.pivot),dist(first.hands[j].hand,l.pivot))
    if(v==='single'&&j===0)close(dist(l.hand,first.hands[j].hand),0)
    else if(prev)assert(l.elbow[2]>prev.arms[j].elbow[2])
   }
   prev=pose
  }
  for(const t of [0,.25,.5,.51,.75,1]){
   const m=contact(v,t)
   checkFingers(m)
   const verts=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
   const towerEdge=Math.max(...verts('frame').map(p=>p[0]))
   for(const g of ['lever','arm','bar','link','roller','hand'])assert.ok(Math.min(...verts(g).map(p=>p[0]))>towerEdge+20)
   close(Math.min(...verts('shin').map(p=>p[2])),0)
   close(Math.min(...verts('shorts').map(p=>p[2]+.26*Math.max(0,p[1]-12))),seat,.5)
   close(Math.min(...m.meshes.filter(o=>o.group==='body')[1].verts.map(p=>dot(sub(p,hip),front))),-114,.01)
   for(const l of assembly(v,t).hands){
    const gap=padGap(m,l)
    assert.ok(gap>=-2.1&&gap<.1,'elbow pad gap '+gap)
    maxPadCompression=Math.max(maxPadCompression,-gap)
   }
  }
  results[v]={samples:101,meshChecks:6,maxStep,maxPadCompression}
 }
 return results
}

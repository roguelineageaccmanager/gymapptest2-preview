import assert from 'node:assert/strict'
import {Model,X,Y,Z,rad,add,sub,mul,dot,cross,unit,mix,len,spline} from '../../renderer/geometry.mjs'
import {drawSeated} from '../../character/articulated.mjs'
import {shoes,supportHead} from '../../studies/mg50/shoes.mjs'
import {pad,beam,tilt,dist,close,rnd} from '../../studies/mg50/parts.mjs'
import {checkArms,checkFingers} from '../../studies/pulldowns/quality.mjs'
import {enclosure} from '../mnac/tower.mjs'
import {sides,hip,seat,assembly} from './pose.mjs'
import {full,detail} from '../rows/camera.mjs'
export const variants=['chest','one','shoulder']
export const views={full,detail:{...detail,groups:['body','arm','bar','hand','pad','link']}}
export const detailTime=()=>.53
export const fitGroup=v=>v==='shoulder'?'MNEC':'MNFC'
function bracket(m,p,axis,r){
 m.rod(add(p,axis,-28),add(p,axis,24),r,98)
 m.rod(add(p,axis,24),add(p,axis,29),r*.55,200)
 m.rod(add(p,axis,29),add(p,axis,31),r*.18,81)
}
function frame(m,a,t){
 const {high,single,up,front}=a
 const b=(z,d=0)=>add(add(hip,up,z),front,d)
 const post=high?-681:-500,upper=high?1110:1410
 // Open side facing the viewer. The stack is mounted behind the far arm.
 const tower=[-744,-135,0],layer=new Model()
 const rise=t*(single?116:232)
 enclosure(layer,[0,0,0],rise)
 for(const o of layer.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>add(tower,[-x,-y,z]))})
 m.group='base'
 m.tube(spline([[0,171,47],[0,-315,47],[0,post+41,47],[0,post,82],[0,post,560],[0,post+20,upper-141],[0,post+55,upper-51],[0,post+139,upper]]),[46,41],142,X,.6)
 for(const [x,y] of [[0,165],[0,post],[-741,212],[-744,-498]])m.block([x,y,13],[117,101,26],65,9)
 m.tube([[0,post,265],[-744,-489,265]],[50,44],138,Z,.7)
 m.tube([[0,26,71],[-740,86,71]],[32,46],151,Z,.65)
 m.tube([[0,167,42],b(29,-55)],[41,37],149,X,.55)
 beam(m,b(-85,-157),b(748,-157),93,84,135)
 beam(m,b(289,-159),[0,post+4,802],77,73,154)
 beam(m,[0,-55,seat-90],[0,132,seat-90],150,58,112)
 m.rod([-102,33,seat-107],[102,33,seat-107],14,91)
 m.rod([92,33,seat-107],[92,146,seat-97],14,109)
 m.rod([92,109,seat-100],[92,170,seat-95],18,202)
 for(let i=0;i<5;i++)m.rod([43,133-i*15,113+43*i],[49,133-i*15,113+43*i],7,72)
 m.group='pad'
 pad(m,[0,35,seat-46],Y,355,321,92,96)
 m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>[x,y,z-Math.max(0,y-33)*.10])
 pad(m,b(272,-156),up,304,580,84,98)
 pad(m,b(705,-156),up,279,267,84,94)
 m.group='frame'
 const top=high?[0,-627,1129]:[0,-152,1431]
 m.tube(spline([[0,post+90,upper-19],mix([0,post+90,upper-19],top,.5),top]),[52,49],122,X,.6)
 const bearing=high?[295,-627,1129]:[400,-152,1431]
 m.tube(sides.map(s=>[s*bearing[0],bearing[1],bearing[2]]),[48,39],137,Z,.58)
 m.rod([0,post+128,upper],[-690,-351,high?1094:1268],22,136)
 m.rod([0,post+128,upper+14],[-679,-351,high?1119:1291],5,60)
 if(!high){
   m.rod([0,-160,1450],[0,-160,1492],72,89)
   m.rod([0,-160,1490],[0,-160,1499],45,161)
 }
 return {back:b(705,-156),rise}
}
function moving(m,hand,high){
 const {s,inside,outside,pivot,axis,map}=hand
 m.group='lever'
 if(!high){
   const z=s===1?29:-28
   const hinge=add(pivot,axis,z)
   m.rod(add(pivot,axis,-145),add(pivot,axis,z+64),24,123)
   bracket(m,add(hinge,axis,59),axis,26)
   m.tube(spline([hinge,map([15,-168,1550+z]),map([360,-138,1550+z]),map([473,-127,1541+z]),map([505,-127,1482+z]),map([506,-127,1325]),map([503,-127,1268]),map([535,-127,1100]),map([527,-127,1010])]),23,153)
   const top=map([527,-127,1021]),end=map([514,-127,830])
   m.group='link';m.rod(top,end,22,93);m.rod(end,mix(end,top,.061),27,187)
   bracket(m,map([525,-127,973]),X,19)
   m.rod(outside,add(outside,X,13*s),22,108)
   m.rod(add(hinge,axis,-40),map([-264,-177,1488]),13,100)
 }else{
   bracket(m,pivot,mul(X,s),54)
   m.tube(spline([pivot,map([388,-633,1141]),map([496,-578,1120]),map([523,-464,1018]),map([511,-332,935]),map([474,7,939]),map([449,78,972]),outside]),26,143)
   m.tube(spline([pivot,map([416,-626,1172]),map([500,-550,1184]),map([491,-326,1175]),map([467,-208,1157])]),21,128)
   m.rod(map([512,-448,1000]),map([468,-209,1156]),19,139)
   m.group='link';m.rod(outside,map([448,65,991]),23,128)
 }
 m.group='bar'
 m.rod(inside,outside,16.5,121,'rail-grip')
 for(const e of [0,.965])m.rod(mix(inside,outside,e),mix(inside,outside,e+.035),19,72)
}
export function scene(v,t){
 const m=new Model(),a=assembly(v,t)
 const {back,rise}=frame(m,a,t)
 for(const lever of a.hands)moving(m,lever,a.high)
 drawSeated(m,a.pose)
 const recline=supportHead(m,hip,a.lean,back,84)
 m.group='shin';shoes(m,a.pose)
 m.audit={machine:fitGroup(v),contacts:a.hands.map(o=>o.hand),pivots:a.hands.map(o=>o.pivot),loadRiseMm:rise,recline:rnd(recline),flex:a.pose.arms.map(o=>rnd(o.flex))}
 return m
}
export function validate(){
 const results={}
 for(const v of variants){
  const first=assembly(v,0)
  let prev,maxStep=0
  for(let i=0;i<=100;i++){
   const a=assembly(v,i/100)
   const {step}=checkArms(a.pose,a.hands,prev)
   maxStep=Math.max(step,maxStep)
   for(const [j,g] of a.hands.entries()){
    close(dist(g.pivot,g.hand),dist(first.hands[j].pivot,first.hands[j].hand))
    close(dist(g.inside,g.outside),dist(first.hands[j].inside,first.hands[j].outside))
    if(a.single&&j===0)close(dist(g.hand,first.hands[j].hand),0)
    else if(prev)assert(g.hand[a.high?2:1]>prev.arms[j].hand[a.high?2:1])
   }
   prev=a.pose
  }
  for(const t of [0,.25,.5,.53,.75,1]){
    const m=scene(v,t);checkFingers(m)
    const verts=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
    close(Math.min(...verts('shin').map(p=>p[2])),0)
    close(Math.min(...verts('shorts').map(p=>p[2]+Math.max(0,p[1]-33)*.10)),seat,.5)
    close(Math.min(...verts('body').map(p=>dot(sub(p,hip),first.front))),-114,1)
  }
  results[v]={samples:101,meshChecks:6,maxElbowStep:rnd(maxStep)}
 }
 return results
}

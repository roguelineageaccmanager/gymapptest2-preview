// Selection Upper Back, MN1P. Illustration in millimetres.
import assert from 'node:assert/strict'
import {Model,add,sub,dot,cross,len,mul,unit,rad,mix,spline,X,Y,Z} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {both,forward,rotate,eye,checkBody,dist} from '../../library/athlete.mjs'
import {close,rnd,beam,pad} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {enclosure} from '../mnac/tower.mjs'
export const variants=['row']
export const views={full:{yaw:65,elevation:32},detail:{yaw:28,elevation:61,groups:['body','arm','hand','bar','link','pad']}}
export const detailTime=()=>.43
const seat=414,hip=[0,0,seat+103],lean=8,along=rotate(Z,lean),normal=rotate(Y,lean)
const feet=both.map(s=>({sole:[s*194,432,0],normal:Z,toe:unit([s*.14,1,0]),kneePole:[s*225,415,545]}))
function mechanism(s,t){
 const a=55*t
 const pivot=[s*147,278,777],axis=unit([0,.17,1])
 const turn=q=>eye(q,axis,-s*a)
 const p=(x,y,z)=>add(pivot,turn(sub([s*x,y,z],pivot)))
 const rail=turn(unit([1,s*.431,-s*.21]))
 const hand=p(356,697,980)
 const grip={hand,rail,palm:1,pole:[s*620,-60,1060],wristLimit:25}
 return {s,p,a,pivot,axis,grip,hand,rail}
}
export function assembly(v,t){
 const levers=both.map(s=>mechanism(s,t))
 const pose=solveSeated({hip,lean,feet,hands:levers.map(o=>o.grip),reach:33-55*t,drop:16+6*t,t})
 return {levers,pose}
}
export function scene(v,t){
 assert(variants.includes(v))
 const {levers,pose}=assembly(v,t)
 const m=new Model()
 const rise=levers[0].a*rad*142
 frame(m,rise)
 for(const a of levers)handle(m,a)
 drawSeated(m,pose)
 shoes(m,pose)
 m.audit={degrees:levers[0].a,pivots:levers.map(a=>a.pivot),contacts:pose.arms.map(a=>a.hand),loadRiseMm:rise,wristBend:pose.arms.map(a=>a.bend),elbowFlex:pose.arms.map(a=>a.flex)}
 return m
}
const padCenter=add(add(hip,along,345),normal,168.10627)
const tower=[-814,332,0]
function frame(m,rise){
 const shroud=new Model()
 enclosure(shroud,[0,0,0],rise)
 for(const o of shroud.meshes)m.meshes.push({...o,group:'stack',verts:o.verts.map(([x,y,z])=>add(tower,[-x,-y,z]))})
 m.group='base'
 const bow=(ps,w,h,c=144,axis=X)=>m.tube(spline(ps),[w/2,h/2],c,axis,.56)
 bow([[0,37,43],[0,676,43],[0,739,82],[0,740,236],[0,740,704],[0,723,744],[0,667,742],[0,279,710]],95,71)
 for(const y of [65,731])m.block([0,y,14],[128,112,28],64,9)
 for(const z of [218,697])m.tube([[-814,719,z],[0,735,z]],[47,50],148,Y,.52)
 m.tube([[0,59,23],[0,244,804]],[53,44],153,X,.58)
 m.tube([[0,98,120],[0,146,304]],[25,44],84,X,.59)
 for(let i=0;i<6;i++)m.rod([45,88+9*i,108+i*40],[56,88+9*i,108+i*40],6,76)
 m.rod([-73,134,313],[76,134,313],16,124)
 m.rod([71,134,313],[82,134,313],13,181)
 beam(m,[0,-135,338],[0,147,338],92,58,139)
 m.group='seat'
 pad(m,[0,5,seat-42],Y,329,313,84,104)
 m.group='frame'
 m.rod([0,382,790],add(padCenter,normal,29),30,127)
 beam(m,[0,380,713],[0,380,792],64,51,122)
 m.tube([[-151,267,709],[151,267,709]],[35,31],124,Y,.4)
 m.group='pad'
 pad(m,add(padCenter,normal,48),along,149,198,23,70)
 pad(m,padCenter,along,174,227,80,97)
 m.group='frame'
 // The linkage is partly enclosed. Use a short visible return section.
 m.rod([-34,731,747],[34,731,747],53,83)
 m.rod([34,731,747],[39,731,747],16,185)
 for(const s of both){
  m.rod([s*136,269,708],[s*136,269,725],31,142)
  m.tube([[s*115,285,708],[s*83,521,781],[s*40,725,776]],4,51)
 }
}
function handle(m,l){
 const {pivot,axis,p,hand,s,rail}=l
 const pin=d=>add(pivot,axis,d),bar=d=>add(hand,rail,s*d)
 m.group='link'
 m.rod(pin(-86),pin(92),35,110)
 m.rod(pin(88),pin(95),32,74)
 m.rod(pin(-76),pin(-50),41,93)
 m.tube(spline([pin(41),p(150,370,833),p(151,549,863),p(156,635,895),p(194,650,923)]),29,151,X)
 m.tube(spline([p(194,650,923),p(202,653,973),p(222,647,1002),bar(-96)]),14,161,X)
 m.group='bar'
 m.rod(bar(-100),bar(100),16.5,91,'grip')
 for(const d of [-100,100])m.rod(bar(d-5),bar(d+5),18,155)
}


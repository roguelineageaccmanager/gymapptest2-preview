// See docs/exercise-art/catalog.csv and assignment rows 128, 25 and 177.
// The bar passes anterior to the forehead before the head comes through.
// On the inclined pad the sternum stays supported while the scapulae retract.
// For the RDL, preserve the stance foot and swing the free leg from its hip.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mix,dot,unit} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing} from './athlete.mjs'
import {dumbbell} from './agent2-iron.mjs'
import {bar,box,checkIron} from './iron.mjs'
import {guard} from './agent2-gate.mjs'
export const entries=guard([
 {id:'overhead press',view:{yaw:143,elevation:11}},
 {id:'chest supported row',view:{yaw:63,elevation:19}},
 {id:'single leg dumbbell rdl',view:{yaw:111,elevation:11}}
])
// PG04 layout, fitted to the rig's sternum height. Offset box beams,
// short seat, adjustment post, hinge, wheels and front transport handle.
// https://www.technogym.com/en-US/product/adjustable-bench_PG04.html
export function chestPad(m,b,length=560,width=264,distance=125){
 const up=rotate(Z,b.lean),n=rotate(Y,b.lean),point=(z,d)=>add(add(b.hip,up,z),n,d)
 m.group='support'
 const low=Math.max(-380,(516-b.hip[2]+distance*sin(b.lean))/cos(b.lean))
 const padLength=545-low
 box(m,point(545-padLength/2,distance+36),[width,72,padLength],b.lean,95,23)
 box(m,point(545-padLength/2,distance+92),[121,42,padLength-42],b.lean,152)
 box(m,point(545-padLength/2,distance+117),[78,25,padLength-57],b.lean,85)
 const hinge=point(low+38,distance+95),front=hinge[1]-352,rear=front+1210
 const p=(y,z,x=0)=>[x,y,z]
 const beam=(a,b,w=37,t=130)=>m.tube([a,b],[w,33],t,X,.37)
 const pivot=(pt,r,w)=>{m.rod(add(pt,X,-w),add(pt,X,w),r,73)
  for(const s of both)m.rod(add(pt,X,w*s),add(pt,X,(w+7)*s),r*.66,180)}
 const z=hinge[2]-84
 box(m,p(hinge[1]-207,hinge[2]+25),[296,318,74],-4,92,22)
 box(m,p(hinge[1]-201,hinge[2]-24),[151,301,38],-4,148)
 beam(p(front,72),p(front,z+52))
 beam(p(front,76),p(hinge[1]+280,76))
 beam(p(hinge[1]+50,76),p(hinge[1]+25,z))
 beam(p(front,z+26),p(hinge[1]+21,z+14))
 beam(p(hinge[1],z),p(rear,176))
 beam(p(rear,192),p(rear,58))
 beam(p(hinge[1],z),hinge,29)
 pivot(hinge,34,101)
 m.tube([p(front-12,130),p(front-90,130),p(front-90,z-32),p(front-12,z-32)],13,67)
 for(const [y,w] of [[front,161],[rear,230]]){
   m.block(p(y,58),[w*2,76,80],130,11)
   for(const s of both)m.block(p(y,31,s*w),[51,90,62],69,11)
 }
 const lock=point(low+padLength*.53,distance+119)
 const fulcrum=p(hinge[1]+270,77)
 beam(fulcrum,lock,49,111)
 pivot(fulcrum,41,62)
 pivot(lock,26,67)
 for(const s of both){
   m.rod(p(rear-8,43,s*153),p(rear-8,43,s*190),43,61)
   m.rod(add(lock,X,s*65),add(lock,X,s*114),12,168)
 }
 assert(Math.abs(dot(sub(point(440,distance),b.hip),n)-distance)<.01)
}
export function scene({id},t){
 const m=new Model()
 let b,arms
 if(id==='overhead press'){
   b=stance({x:166,lean:-6*(1-t),drop:-27*t})
   const h=76+558*t,y=139-116*t+46*sin(180*t)
   arms=both.map(s=>reachTo(b,s,[s*298,y,b.S(s)[2]+h],X,1,add(b.S(s),[s*220,270,-450]),22))
   const center=bar(m,arms,{radius:171})
   if(h<340)assert(center[1]-b.S(1)[1]>135)
 }else if(id==='chest supported row'){
   b=stance({lean:51,hip:[0,0,842],x:220,step:0,drop:33-58*t,reach:18-30*t,
     foot:s=>({sole:[s*222,-336,0],toe:Y,kneePole:[s*300,366,502]})})
   chestPad(m,b)
   arms=both.map(s=>{
     const S=b.S(s),hand=mix(add(S,[s*99,4,-639]),[s*338,342,902],t)
     const a=reachTo(b,s,hand,X,1,add(S,[s*340,-515,150]),26)
     a.rail=eye(a.rail,a.direction,s*90)
     return a
   })
   for(const a of arms)dumbbell(m,a)
 }else if(id==='single leg dumbbell rdl'){
   const lean=78*t,hip=[0,-292*t,935-88*t],swingAngle=11+lean*.9
   b=stance({hip,lean,foot:s=>{
     if(s>0)return {sole:[68,0,0],toe:Y,kneePole:[82,430,480]}
     const normal=rotate(Z,swingAngle)
     const ankle=add(add(hip,X,-94),normal,-848)
     return {sole:add(ankle,normal,-76),toe:rotate(Y,swingAngle),normal,kneePole:add(hip,rotate(Y,swingAngle),550)}
   }})
   arms=both.map(s=>swing(b,s,[s*.20,-.08-.12*t,-1],[s*.12,.16-.29*t,-1],Y,-s))
   for(const a of arms)dumbbell(m,a,true)
   assert.equal(b.legs[1].sole[2],0)
 }else throw Error(id)
 avatar(m,b,arms,t,{head:-Math.min(28,b.lean*.42)})
 checkIron(m)
 return m
}

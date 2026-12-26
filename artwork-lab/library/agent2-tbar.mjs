// Catalogue "t bar row", inner/outer pair per docs/exercise-art/grips.csv.
// All contacts are on one permanent 4-rail attachment. No assignment aliases.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,unit,cross} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,dist} from './athlete.mjs'
import {checkIron,box} from './iron.mjs'
import {guard} from './agent2-gate.mjs'
export function anchor(m,p,axis,len=2200,plate=1980,r=225,handle=false){
 const q=d=>add(p,axis,d)
 m.group='support'
 m.block(add(p,Z,26-p[2]),[372,328,52],115,14)
 m.rod([p[0],p[1],50],p,44,85)
 m.oval(p,[55,55,55],93)
 m.rod(p,q(256),34,134)
 m.rod(q(253),q(plate-78),15,166,'grip')
 m.group='bar'
 m.rod(q(plate-125),q(plate-81),32,82)
 m.rod(q(plate-90),q(handle?plate+110:len),24,176)
 if(handle)m.rod(q(plate+110),q(len),16.5,102,'grip')
 for(const i of [-1,1]){
  const h=plate+i*27
  m.rod(q(h-25),q(h+25),r,84)
  m.rod(q(h+i*25),q(h+i*28),r*.82,104)
  m.rod(q(h+i*28),q(h+i*33),49,65)
 }
 m.rod(q(plate+63),q(plate+92),31,71)
 return q
}
export const config=(position=null)=>({id:'t bar row',position,view:{yaw:position?125:114,elevation:position?31:16,center:position?[0,-425,391]:undefined,size:position?2086:undefined}})
export const entries=guard([config()])
export function scene({position},t){
 const m=new Model(),b=stance({hip:[0,-302,821],lean:69,x:252,turn:25,drop:27-45*t})
 const tilt=11.2+12.1*t,u=rotate(Y,-tilt),n=rotate(Z,-tilt)
 const pivot=[0,-1330,81],q=anchor(m,pivot,u,2100,1906,179)
 const mid=add(q(1610),n,58),p=(x,y)=>add(add(mid,X,x),u,y)
 m.rod(q(1480),q(1724),30,99)
 for(const j of [-1,1]){
   const y=j*102
   m.rod(q(1610+y),p(0,y),19,110)
   m.rod(p(-329,y),p(329,y),17,128)
 }
 for(const x of [-320,-102,102,320]){
   m.rod(p(x,-109),p(x,109),16.5,72,'grip')
   for(const j of [-1,1])m.rod(p(x,j*79),p(x,j*92),21,163)
 }
 const w=position==='wide'?320:102
 const arms=both.map(s=>reachTo(b,s,p(s*w,0),u,-s,add(b.S(s),[s*(w>150?425:118),-455,338]),29))
 avatar(m,b,arms,t,{head:-23})
 checkIron(m)
 assert(Math.abs(dist(arms[0].hand,arms[1].hand)-2*w)<.001)
 assert(Math.abs(dist(pivot,q(1906))-1906)<.001)
 return m
}

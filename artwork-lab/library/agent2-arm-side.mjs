import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize} from './agent2-arm-support.mjs'
import {flatPad} from './agent2-arm-support.mjs'
export const entries=guard([
 record(45,108,23),record(111,118,20,{incline:true}),record(167,139,27,{low:true})
])
export function scene({cfg:c},t){
 const m=new Model(),angle=c.incline?22:0,tilt=9.4
 // Solve in the athlete's anatomical coordinates. A rigid rotation puts
 // the left shoulder and outer thigh on the bench, right shoulder up.
 const offset=178,origin=[0,0,c.incline?772:651]
 const toWorld=p=>{
  const [x,y,z]=eye(p,Y,tilt)
  return add(origin,rotate([y,z,x],-angle))
 }
 const b=stance({hip:[0,0,0],foot:s=>({sole:[s*94+(s>0?54:132),22+s*28,-922],normal:Z,toe:Y,kneePole:[s*94+60,144,-416]})})
 const arms=both.map(s=>{
   if(s<0)return reachTo(b,s,[-103,13,763],Z,-1,[-166,359,824],24)
   if(c.incline){
     const u=blend(4,94,t)+angle+tilt
     return swing(b,s,[sin(u),.34-.31*t,-cos(u)],[sin(u-10),.29-.26*t,-cos(u-10)],Y,-s)
   }
   const a=blend(c.low?-13:0,c.low?71:82,t)
   return swing(b,s,[.025,.074,-1],[sin(a),cos(a),.04],Z,1)
 })
 finalize(m,b,arms,t,{held:[1]})
 moveMeshes(m,toWorld)
 // Keep solved joint landmarks and load checks in the rendered coordinates.
 for(const a of arms){
  for(const k of ['S','elbow','wrist','hand'])a[k]=toWorld(a[k])
  for(const k of ['direction','rail'])a[k]=sub(toWorld(a[k]),origin)
 }
 for(const l of b.legs){
  for(const k of ['hip','knee','ankle','sole','heel','tip'])l[k]=toWorld(l[k])
  for(const k of ['toe','normal'])l[k]=sub(toWorld(l[k]),origin)
 }
 m.pose.hip=origin
 const z=origin[2]-offset
 if(!angle)flatPad(m,0,z,1886,396)
 else{
  const at=(d,h)=>add(origin,rotate([0,d,h],-angle))
  m.group='support'
  box(m,at(0,-offset-35),[364,1900,70],-angle,94,22)
  box(m,at(0,-offset-94),[83,1816,54],-angle,154)
  const feet=[]
  for(const s of both){
   const q=at(s*688,-offset-94),foot=[0,q[1],34]
   m.tube([foot,q],[36,31],153,X,.45)
   m.block(foot,[581,86,62],151)
   for(const k of both)m.block(add(foot,X,k*267),[54,92,68],66)
   feet.push(foot)
  }
  m.tube(feet,[35,29],151,X,.45)
 }
 assert(Math.abs(dot(sub(arms[0].S,origin),rotate(Z,-angle))+offset-73)<3)
 checkIron(m,[1])
 return m
}

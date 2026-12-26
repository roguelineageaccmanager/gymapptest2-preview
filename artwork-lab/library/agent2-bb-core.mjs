// Local helpers for the assigned barbell studies. Coordinates are in millimetres.
// Guide steps and canonical IDs at js/domain/exercise-guide-data.js and docs/exercise-art/catalog.csv.
import assert from 'node:assert/strict'
import {add,X,Z,mix,sub} from '../renderer/geometry.mjs'
import {stance,avatar,both,blend,cos,sin,reachTo,rotate,moveMeshes} from './athlete.mjs'
import {bar,checkIron} from './iron.mjs'
import {guard} from './agent2-gate.mjs'

export const family=sets=>guard(sets.map(([id,yaw,elevation,c={}])=>({id,view:{yaw,elevation},...c})))
export const phase=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)))
export function foot(x,y,z,angle,kneePole,turn=0){
 const f=[sin(turn),cos(turn),0]
 return {sole:add([x,y,z+205*sin(angle)],f,205*(1-cos(angle))),normal:add([0,0,cos(angle)],f,sin(angle)),toe:add([0,0,-sin(angle)],f,cos(angle)),kneePole}
}
export function splitLegs(x,k,d=0){
 return s=>s===1?foot(x,404*k,d,0,[x+41,600,655],7):
   foot(-x,-801*k,d,58*k,[-x-35,260,125],-6)
}
// The shaft is defined before selecting a wrap. Vary hand locations on that shaft.
export function mount(m,b,t,center,span,pole,{head=-Math.min(27,b.lean*.53),radius=225,half=1100,palm=1,limit=28}={}){
 const arms=both.map(s=>reachTo(b,s,add(center,X,s*span),X,palm,add(b.S(s),[s*pole[0],pole[1],pole[2]]),limit))
 bar(m,arms,{radius,half})
 avatar(m,b,arms,t,{head})
 checkIron(m)
 for(const a of arms)assert(Math.abs(a.hand[0]-span*a.s)<.001)
 m.pose.shaft=center
 return m
}
export function back(b,low=false){
 return add(b.hip,rotate([0,low?-120:-95,low?512:578],b.lean))
}
export function rack(b){
 return add(b.S(1),[-197,20,66])
}
export function overhead(b,w,y){
 const S=b.S(1),dy=y-S[1]
 return [0,y,S[2]+Math.sqrt((w>440?644:649)**2-(w-197)**2-dy**2)]
}
// The bar clears the head on the chosen side, then travels over the shoulder line.
export function pressPath(b,w,start,k,behind=false){
 const S=b.S(1),y=S[1]-b.reach[1],end=overhead(b,w,b.hip[1]+13)
 const clear=[0,y+(behind?-132:190),S[2]+374]
 return k<.55?mix(start,clear,k/.55):mix(clear,end,(k-.55)/.45)
}
// Replace a local bar-axis frame with a rigid orientation in the world.
// Used for one-hand and straddle lifts. Only the steel moves.
export function axialBar(m,c,axis,offsets,radius=225,half=1100){
 const a=both.map((s,i)=>({s,hand:[offsets[i]??0,0,0],rail:X}))
 bar(m,a,{radius,half})
 if(offsets.length===1)m.meshes.splice(m.meshes.findLastIndex(o=>o.tag==='grip'),1)
 moveMeshes(m,([x,y,z])=>add(c,[axis[0]*x-axis[1]*y,axis[1]*x+axis[0]*y,z]),['bar'])
}
export function stepBlock(m,x,y,h,width,length){
 m.group='support'
 m.block([x,y,h/2],[width-20,length-20,h-22],149,15)
 m.block([x,y,h-12],[width,length,24],83,9)
 m.block([x,y,11],[width,length,22],112,8)
}

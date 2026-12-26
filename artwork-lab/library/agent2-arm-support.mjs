import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,checkIron} from './iron.mjs'
import {dumbbell} from './agent2-iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {FREE_EXERCISES} from '../../vendor/free-exercise-db.js'
// The row index is checked against the exact locked assignment digest at import.
// Exercise descriptions identify the contacts and the phase of the movement.
// No pixels from the historical guide or its sources are used in these scenes.
export function record(i,yaw,elevation,cfg={}){
 const row=rows[i]
 const f=FREE_EXERCISES.find(s=>s.name.toLowerCase()===row.name.toLowerCase()||s.name.toLowerCase()===row.id)
 return {i,id:row.id,view:{yaw,elevation},cfg,reference:f?'vendor/free-exercise-db.js#'+f.sourceId:'js/domain/exercise-guide-data.js#'+row.id}
}
export function finalize(m,b,arms,t,{held=both,barbell,head=0,large=false}={}){
 if(barbell)bar(m,arms,barbell)
 else for(const a of arms)if(held.includes(a.s))dumbbell(m,a,large)
 avatar(m,b,arms,t,{head})
 checkIron(m,held)
 if(barbell)assert(Math.abs(arms[0].hand[0]+arms[1].hand[0])<.001)
 return m
}
// Technogym Flat Bench Pure (PG14), inspired by the rounded deck,
// inset beam, paired rollers and opposite carry loop. Higher/longer
// variants give clearance for the hanging-arm and side-lying studies.
// https://www.technogym.com/en-US/product/flat-bench_PG14.html
export function seat(m,b){
 flatPad(m,b.hip[1]-371,b.hip[2]-103,1187,310)
}
// Padded bench. Length lies across the athlete in kneeling/crossbench poses.
export function flatPad(m,cy,h,length,width,across=false){
 m.group='support'
 const at=(d,z,x=0)=>across?[d,cy+x,z]:[x,cy+d,z]
 const dim=(d,w,h)=>across?[d,w,h]:[w,d,h]
 m.block(at(0,h-34),dim(length,width,68),95,26,.36)
 m.block(at(0,h-96),dim(length-86,74,56),154,10)
 for(const s of both){
  const q=s*length*.365
  m.tube([at(q,34),at(q,h-96)],[38,31],157,across?Y:X,.46)
  m.block(at(q,34),dim(78,470,61),150,11)
  for(const k of both){
   m.block(at(q,30,k*214),dim(92,56,60),66,10)
   if(s<0){
    m.rod(at(q-38,43,k*162),at(q-38,43,k*197),42,71)
    m.rod(at(q-38,43,k*160),at(q-38,43,k*199),17,163)
   }
  }
  if(s>0)m.tube([at(q,h-104),at(q+72,h-104),at(q+92,h-124),at(q+92,h-219),at(q+72,h-242),at(q,h-242)],14,70)
 }
}



import assert from 'node:assert/strict'
import {dot,sub,len} from '../../renderer/geometry.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {checkHands,close,rnd,tilt} from '../../studies/mg50/parts.mjs'
import {station} from './station.mjs'
export const variants=['MNBC','MNCC']
export const fitGroup=v=>v
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['arm','hand','body','drive','strap']}}
export const detailTime=()=>.45
export function scene(v,t){
 assert(variants.includes(v))
 return station(v,t)
}
export const contact=scene
export function validate(){
 const report={}
 for(const v of variants){
  const fixed=m=>m.meshes.filter(o=>o.group==='base').map(o=>o.verts)
  const base=fixed(scene(v,0))
  let rise=-1,maxBend=0,shoulderGap=0
  for(let i=0;i<=16;i++){
   const m=scene(v,i/16),{roller,back,rollerRadius,selectorRiseMm}=m.audit
   checkBody(m)
   assert(selectorRiseMm>rise);rise=selectorRiseMm
   assert.deepEqual(fixed(m),base)
   for(const a of m.pose.arms)maxBend=Math.max(maxBend,a.bend)
   const select=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
   const shorts=select('shorts')
   close(Math.min(...shorts.map(p=>p[2])),519)
   close(Math.min(...shorts.map(p=>dot(sub(p,back),tilt(7))-44)),0)
   const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
   assert.equal(soles.length,2)
   for(const [j,l] of m.pose.legs.entries()){
    for(const u of [10,137]){
     const gap=p=>Math.hypot(dot(sub(p,l.sole),l.toe)-u,dot(sub(p,l.sole),l.normal)+24)-24
     close(Math.min(...soles[j].verts.map(gap)),0,1e-3)
    }
   }
   if(v==='MNCC'){
    close(Math.min(...select('body').map(p=>Math.hypot(p[1]-roller[1],p[2]-roller[2])-rollerRadius)),0)
   }else{
    checkHands(m)
    if(i===0||i===16){
     const surface=select('body').concat(select('arm'))
     const straps=m.meshes.filter(o=>o.group==='strap'&&o.tone===96)
     assert.equal(straps.length,2)
     for(const s of straps){
      const x=s.verts[0][0]
      const b=surface.filter(p=>Math.abs(p[0]-x)<55)
      const gap=Math.min(...s.verts.map(p=>Math.min(...b.map(q=>len(sub(p,q))))))
      assert(gap<6)
      shoulderGap=Math.max(shoulderGap,gap)
     }
    }
   }
  }
  report[v]={samples:17,maxWristDeg:rnd(maxBend),rollerGapMm:v==='MNCC'?0:undefined,maxShoulderVertexGapMm:v==='MNBC'?rnd(shoulderGap):undefined,seatGapMm:0,footrestGapMm:0,selectorRiseMm:rise}
 }
 return report
}

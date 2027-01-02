import assert from 'node:assert/strict'
import {add,dot,sub,len,X,Y,Z,mul,unit,rad} from '../../renderer/geometry.mjs'
import {moveMeshes,checkBody} from '../../library/athlete.mjs'
import {checkHands,close,rnd} from '../../studies/mg50/parts.mjs'
import {station} from './frame.mjs'
import {axis,up} from './pose.mjs'
export const variants=['MN4P']
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['plate','shin']}}
export const detailTime=()=>.4
export function scene(v,t){
 assert(variants.includes(v))
 return station(t)
}
export function contact(v,t){
 const m=scene(v,t),{center,normal,rising}=m.audit
 const shin=m.meshes.filter(o=>o.group==='shin')
 assert.equal(shin.length,6)
 const included=new Set(shin.slice(4))
 m.meshes=m.meshes.filter(o=>o.group==='plate'||included.has(o))
 const shoe=m.lines.filter(o=>o.group==='shin').slice(14)
 m.lines=m.lines.filter(o=>o.group==='plate').concat(shoe)
 moveMeshes(m,p=>[dot(sub(p,center),X),-dot(sub(p,center),rising),dot(sub(p,center),normal)])
 return m
}
export function validate(){
 let rise=-1,axleGap=Infinity,edge=Infinity,maxBend=0,ankleMin=180,ankleMax=0
 const base=m=>m.meshes.filter(o=>o.group==='base').map(o=>o.verts)
 const fixed=base(station(0))
 for(let i=0;i<=20;i++){
  const m=station(i/20),{normal,rising,center,support,knee,selectorRiseMm}=m.audit
  assert(selectorRiseMm>rise);rise=selectorRiseMm
  checkBody(m);checkHands(m)
  assert.deepEqual(base(m),fixed)
  for(const a of m.pose.arms)maxBend=Math.max(maxBend,a.bend)
  const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
  assert.equal(soles.length,2)
  const l=m.pose.legs[1],ankle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
  ankleMin=Math.min(ankleMin,ankle);ankleMax=Math.max(ankleMax,ankle)
  for(const p of [l.sole,l.tip,l.heel])close(dot(sub(p,center),normal),0)
  let hits=0
  for(const p of soles[1].verts){
   const d=sub(p,center),gap=dot(d,normal)
   assert(gap>-1e-5)
   if(gap<1e-5)hits++
   edge=Math.min(edge,111-Math.abs(d[0]),187.5-Math.abs(dot(d,rising)))
  }
  assert(hits>=8)
  const b=m.meshes.filter(o=>o.group==='body').flatMap(o=>o.verts)
  const torso=b.filter(p=>Math.abs(p[0])<154&&Math.abs(dot(sub(p,support),axis))<144)
  close(Math.min(...torso.map(p=>dot(sub(p,support),up))),0)
  const legs=m.meshes.filter(o=>o.group==='leg'||o.group==='shin').flatMap(o=>o.verts).filter(v=>v[0]<0)
  close(Math.min(...legs.filter(v=>v[1]>-154&&v[1]<175).map(v=>v[2])),knee)
  const ax=add(center,normal,-158)
  axleGap=Math.min(axleGap,...legs.map(p=>Math.hypot(p[1]-ax[1],p[2]-ax[2])-24))
 }
 assert(edge>25&&axleGap>0&&maxBend<20&&ankleMin>60&&ankleMax<120,JSON.stringify({axleGap,edge,maxBend}))
 return {samples:21,treadMarginMm:rnd(edge),chestGapMm:0,supportKneeGapMm:0,axleToRestingLegMm:rnd(axleGap),maxWristDeg:rnd(maxBend),ankleDeg:[rnd(ankleMin),rnd(ankleMax)]}
}

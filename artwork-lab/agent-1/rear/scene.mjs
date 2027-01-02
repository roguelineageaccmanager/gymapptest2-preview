import assert from 'node:assert/strict'
import {dot,sub,len,X,Y,Z,mul,unit,rad} from '../../renderer/geometry.mjs'
import {moveMeshes,checkBody} from '../../library/athlete.mjs'
import {checkHands,close,rnd} from '../../studies/mg50/parts.mjs'
import {station,dir,perp} from './frame.mjs'
export const variants=['MG40']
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
 // Same local tread-plane convention as the frozen leg press study.
 moveMeshes(m,p=>[dot(sub(p,center),X),-dot(sub(p,center),rising),dot(sub(p,center),normal)])
 return m
}
export function validate(){
 let rise=-1,railGap=Infinity,edge=Infinity,loadGap=Infinity,maxBend=0,ankleMin=180,ankleMax=0
 const base=m=>m.meshes.filter(o=>o.group==='base').map(o=>o.verts)
 const fixed=base(station(0))
 for(let i=0;i<=24;i++){
  const m=station(i/24),{plateCenter:disc,normal,rising,center,support}=m.audit
  assert(disc[2]>rise);rise=disc[2]
  checkBody(m);checkHands(m)
  assert.deepEqual(base(m),fixed)
  for(const a of m.pose.arms)maxBend=Math.max(maxBend,a.bend)
  const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
  assert.equal(soles.length,2)
  close(Math.min(...soles[0].verts.map(p=>p[2])),0)
  const l=m.pose.legs[1],ankle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
  ankleMin=Math.min(ankleMin,ankle);ankleMax=Math.max(ankleMax,ankle)
  for(const p of [l.sole,l.tip,l.heel])close(dot(sub(p,center),normal),0)
  let hits=0
  for(const p of soles[1].verts){
   const d=sub(p,center),gap=dot(d,normal)
   assert(gap>-1e-5)
   if(gap<1e-5)hits++
   edge=Math.min(edge,226.5-Math.abs(d[0]),206.5-Math.abs(dot(d,rising)))
  }
  assert(hits>=8)
  const d=p=>dot(sub(p,support),perp)
  const body=m.meshes.filter(o=>['body','arm','shorts','leg'].includes(o.group)).flatMap(o=>o.verts)
  const torso=body.filter(p=>Math.abs(p[0])<189&&Math.abs(dot(sub(p,support),dir)-27)<243)
  close(Math.min(...torso.map(d)),0)
  const radius=p=>Math.hypot(p[1]-disc[1],p[2]-disc[2])
  const plate=m.meshes.filter(o=>o.tag==='disc')
  close(Math.max(...plate.flatMap(o=>o.verts.map(radius))),225)
  for(const o of m.meshes)if(o.group!=='lever')for(const v of o.verts)
   loadGap=Math.min(loadGap,Math.max(Math.abs(v[0]-disc[0])-29,radius(v)-225))
  if(i===0){
   const near=body.filter(p=>p[0]>=100&&p[1]>590&&p[2]>950)
   for(const o of m.meshes)if(o.group==='grip'&&o.verts.length>100)for(const p of o.verts)
    if(p[0]>160)for(const q of near)railGap=Math.min(railGap,len(sub(p,q)))
  }
 }
 assert(edge>25&&railGap>0&&loadGap>0&&maxBend<20&&ankleMin>60&&ankleMax<120,JSON.stringify({railGap,edge,loadGap,maxBend}))
 return {samples:25,visualPlateKg:20,diameterMm:450,treadMarginMm:rnd(edge),chestGapMm:0,handleToArmMm:rnd(railGap),loadClearanceMm:rnd(loadGap),maxWristDeg:rnd(maxBend),ankleDeg:[rnd(ankleMin),rnd(ankleMax)]}
}

import assert from 'node:assert/strict'
import {add,sub,dot,len} from '../../renderer/geometry.mjs'
import {moveMeshes,checkBody} from '../../library/athlete.mjs'
import {checkHands,close,rnd} from '../../studies/mg50/parts.mjs'
import {station} from './deadlift.mjs'
import {map} from './pose.mjs'
export const variants=['MG87']
export const fitGroup=v=>v
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['arm','hand','handle','body']}}
export const detailTime=()=>.6
const turn=([x,y,z])=>[-x,-y,z]
export function scene(v,t){
 assert(variants.includes(v))
 const m=station(t)
 // The near 20 kg disc occludes the contact with the lower grip from the other side.
 moveMeshes(m,turn)
 const p=m.pose
 p.hip=turn(p.hip)
 for(const a of p.arms)for(const k of ['S','elbow','wrist','hand','direction','rail'])a[k]=turn(a[k])
 for(const l of p.legs)for(const k of ['hip','knee','ankle','heel','sole','tip','normal','toe'])l[k]=turn(l[k])
 m.audit.stationYaw=180
 m.audit.plateCenters=m.audit.plateCenters.map(turn)
 m.audit.pivot=turn(m.audit.pivot)
 return m
}
export const contact=scene
export function validate(){
 let rise=-1,railGap=Infinity,cushionGap=Infinity,loadGap=Infinity,maxBend=0
 const base=m=>m.meshes.filter(o=>o.group==='base').map(o=>o.verts)
 const fixed=base(station(0))
 for(let i=0;i<=30;i++){
  const m=station(i/30),h=m.audit.plateCenters[0][2]
  assert(h>rise);rise=h
  checkBody(m);checkHands(m)
  assert.deepEqual(base(m),fixed)
  for(const a of m.pose.arms)maxBend=Math.max(maxBend,a.bend)
  const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
  assert.equal(soles.length,2)
  for(const s of soles)close(Math.min(...s.verts.map(p=>p[2])),0)
  const pt=map(m.audit.leverAngleDeg),a=pt([221,-147,404]),b=pt([221,77,404]),d=sub(b,a),c=pt([0,-485,325])
  for(const o of m.meshes)if(!['base','yoke','handle'].includes(o.group))for(const v of o.verts){
   const p=[Math.abs(v[0]),v[1],v[2]]
   railGap=Math.min(railGap,len(sub(p,add(a,d,Math.max(0,Math.min(1,dot(sub(p,a),d)/dot(d,d))))))-17)
   cushionGap=Math.min(cushionGap,Math.hypot(p[1]-c[1],p[2]-c[2])-44)
  }
  for(const center of m.audit.plateCenters){
   const radius=p=>Math.hypot(p[1]-center[1],p[2]-center[2])
   const plate=m.meshes.filter(o=>o.tag==='disc'&&o.verts[0][0]*center[0]>0)
   close(Math.max(...plate.flatMap(o=>o.verts.map(radius))),225)
   for(const o of m.meshes)if(o.group!=='yoke')for(const v of o.verts)
    loadGap=Math.min(loadGap,Math.max(Math.abs(v[0]-center[0])-29,radius(v)-225))
  }
 }
 assert(railGap>0&&cushionGap>0&&loadGap>0&&maxBend<20,JSON.stringify({railGap,cushionGap,loadGap,maxBend}))
 return {samples:31,visualPlateKg:20,diameterMm:450,unusedHandleMinMm:rnd(railGap),cushionMinMm:rnd(cushionGap),plateMinMm:rnd(loadGap),maxWristDeg:rnd(maxBend)}
}

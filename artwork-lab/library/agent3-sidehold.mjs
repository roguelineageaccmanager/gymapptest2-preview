// Both ankle centres and the base forearm stay fixed. Rig coordinates in mm.
// In the upright rig X is the side facing up. Turn onto the mat at the end.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,rad,unit,cross,ortho} from '../renderer/geometry.mjs'
import {avatar,both,swing,dist,moveMeshes,eye} from './athlete.mjs'
import {solveLeg} from '../character/articulated.mjs'
import {openHands} from './agent3-pressups.mjs'
import {open} from './agent3-flexarms.mjs'
import {batch,finish,close,xyz} from './agent3-contact.mjs'

export const entries=batch([
 ['side plank','sidehold',149,12,'Keep the lower forearm and outer edge of the bottom foot on the mat. Lift the hips into line with the shoulders and stacked feet.']
])
const world=([x,y,z])=>[-z,y,x]
const height=pts=>Math.min(...pts.map(p=>p[2]))
export function scene(e,t){
 const m=new Model()
 const h=194+187*t
 // The two 869 mm legs converge from 188 mm hip spacing to 114 mm shoe spacing.
 let z=936,pelvis=0
 for(let j=0;j<12;j++){
   z=76+Math.sqrt(869**2-(h-114)**2-(94*Math.cos(pelvis)-57)**2-(94*Math.sin(pelvis))**2)
   pelvis=Math.asin((h-114)*(94*Math.cos(pelvis)-57)/((z-76)*94))
 }
 const P=[h,0,z],direction=eye(X,Y,pelvis/rad)
 const legs=both.map(s=>solveLeg(add(P,direction,94*s),s,{
   sole:[114+s*57,0,0],toe:Y,normal:Z
 }))
 for(const l of legs)close(l.flex,0,.001)

 // Solve the lower shoulder at the intersection of the upper arm and torso arcs.
 const E=[46,0,1484]
 let headward=1480,incline=0
 for(let j=0;j<10;j++){
   const lift=E[0]+Math.sqrt(322**2-(headward-E[2])**2)
   headward=z+Math.sqrt(548**2+197**2-(lift-h)**2)
   incline=(Math.asin((lift-h)/Math.hypot(548,197))+Math.atan2(197,548))/rad
 }
 const body=v=>add(P,eye(v,Y,incline))
 const b={hip:P,legs,lean:0,reach:0,drop:0,S:s=>body([197*s,0,548])}
 const base=swing(b,-1,sub(E,b.S(-1)),[-13,Math.sqrt(267**2-13**2),0],Z,1,0,[-25,62,0])
 close(dist(base.elbow,E))
 // Let the relaxed upper hand curve over the front of the hip.
 const W=body([207-t*3,5,121]),S=b.S(1),axis=unit(sub(W,S)),k=dist(W,S)
 const along=(322**2-267**2+k**2)/(2*k)
 const elbow=add(add(S,axis,along),ortho(eye([1,-.71,0],Y,incline),axis),Math.sqrt(322**2-along**2))
 const hand=eye([-.405,.68,-.65],Y,incline),rail=cross(hand,eye([1,.6,0],Y,incline))
 const top=swing(b,1,sub(elbow,S),sub(W,elbow),rail,1,0,hand)
 const arms=[base,top]
 avatar(m,b,arms,t)
 const turn=v=>body(sub(v,P))
 moveMeshes(m,turn,['body'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(turn)
 open(m,[top])
 moveMeshes(m,world)
 for(const i of [...legs,...arms])for(const [k,v] of Object.entries(i))if(Array.isArray(v))i[k]=world(v)
 m.pose.hip=world(P)
 const palm=new Model()
 openHands(palm,[base],{width:197,plank:true})
 m.meshes.push(...palm.meshes)
 m.lines.push(...palm.lines)
 const belt=xyz(m,['shorts']).filter(p=>dist(p,top.hand)<118)
 let contact=Infinity
 for(const o of m.meshes.filter(o=>o.group==='hand').slice(0,6))for(const p of o.verts)for(const v of belt)
    contact=Math.min(contact,dist(p,v))
 assert.ok(contact<4.2,'hand to hip '+contact)
 const forearm=m.meshes.find(o=>o.group==='arm'&&o.verts.length===1312)
 assert.ok(height(forearm.verts)>-7)
 for(const v of forearm.verts)v[2]=Math.max(0,v[2])
 close(height(forearm.verts))
 close(height(xyz(palm,['hand'])))
 const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
 const lower=height(soles[0].verts),upper=height(soles[1].verts)
 close(lower)
 close(upper,Math.max(...soles[0].verts.map(v=>v[2])))
 const pad=xyz(m,['arm','hand','shin','shorts','leg']).filter(v=>v[2]<3)
 assert.ok(pad.every(([x,y])=>Math.abs(x+980)<1078&&Math.abs(y-76)<409))
 m.group='frame'
 m.block([-980,76,-6],[2170,838,12],211,5,.16)
 return finish(m,{elbow:base.elbow,wrist:base.wrist,lower,upper,incline,contact})
}

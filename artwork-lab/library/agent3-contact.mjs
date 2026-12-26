import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {solveLeg} from '../character/articulated.mjs'
import {freeLeg,barFrame,bandHandle} from './agent3-pilot.mjs'
import {equipment,openHands} from './agent3-pressups.mjs'
import {box,dumbbell,bar} from './iron.mjs'

export const close=(a,b=0,tol=.001)=>assert.ok(Math.abs(a-b)<tol,'contact '+a+' vs '+b)
export const xyz=(m,g)=>m.meshes.filter(o=>g.includes(o.group)).flatMap(o=>o.verts)
export function finish(m,extra={}){
 const b=m.pose
 const floor=Math.min(...xyz(m,['body','leg','shorts','shin','arm','hand']).map(v=>v[2]))
 assert.ok(floor>-3,'Floor '+floor)
 m.audit={hands:b.arms.map(a=>a.hand),knees:b.legs.map(l=>l.knee),feet:b.legs.map(l=>l.sole),hip:b.hip,floor,...extra}
 return m
}
export function batch(defs){
 return defs.map(([id,kind,yaw,elevation,support,opts])=>({id,kind,view:{yaw,elevation},support,...opts}))
}
export function torso(hip,lean,legs,drop=0){
 return {hip,lean,legs,drop,reach:0,S:s=>add(add(hip,X,s*197),rotate(Z,lean),548).map((v,i)=>i===2?v-drop:v)}
}
export function footIK(b,s,sole,pitch,pole,turn=0){
 return solveLeg(add(b.hip,X,s*94),s,{sole,toe:forward(pitch,turn),normal:forward(pitch+90,turn),kneePole:pole})
}
export function wrap(m,b,arms,t,head=0){
 // Rig body at local neutral and transform it into its final orientation, leaving limbs in world space.
 const a=b.lean
 avatar(m,{...b,lean:0},arms,t,{head})
 const tf=p=>add(b.hip,rotate(sub(p,b.hip),a))
 moveMeshes(m,tf,['body'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(tf)
 m.pose.lean=a
}
export function flat(b,s,W,pole=[s*.6,-1,.27],normal=Z,direction=Y){
 const S=b.S(s),v=sub(W,S),k=len(v),axis=unit(v)
 const d=(322**2-267**2+k*k)/(2*k)
 assert.ok(k<589&&k>55,'wrist reach '+k)
 const E=add(add(S,axis,d),ortho(pole,axis),Math.sqrt(322**2-d*d))
 const palm=add(mul(direction,Math.sqrt(67**2-63**2)),normal,-63)
 const a=swing(b,s,sub(E,S),sub(W,E),X,1,0,palm)
 close(dist(a.wrist,W))
 return a
}
export function frame(m,y=0,sign=1,shift=0){
 const f=new Model()
 barFrame(f)
 moveMeshes(f,([x,v,z])=>[x,sign*v+y,z+shift])
 m.meshes.push(...f.meshes)
 m.lines.push(...f.lines)
}
export function webbing(m,a,g,rail=X){
 const q=add(g,ortho(sub(a,g),rail),128)
 m.group='cable'
 m.rod(a,q,10,69,'webbing')
 m.oval(a,[24,24,24],77)
 m.oval(q,[15,15,15],87)
 for(const s of both)m.rod(add(g,rail,72*s),q,8,80)
 m.rod(add(g,rail,-74),add(g,rail,74),16.5,91,'grip')
 return {anchor:a,hand:g,span:dist(a,g)}
}
export function cradle(m,sole,s,anchor){
 const c=add(sole,Y,51)
 m.group='cable'
 const q=add(c,Z,160)
 m.rod(q,anchor,10,65)
 m.oval(anchor,[24,24,24],79)
 m.oval(q,[17,17,17],98)
 m.tube([add(q,X,-3),add(c,[0,76,15]),add(c,[0,73,-54]),add(c,[0,54,-69]),add(c,[0,-40,-69]),add(c,[0,-51,-57]),add(c,[0,-51,45]),add(q,X,3)],[22,7],74,X,.53)
 return {anchor,sole,span:dist(q,anchor)}
}
export const rackReference='https://www.technogym.com/en-IE/product/olympic-half-rack_PG10.html'

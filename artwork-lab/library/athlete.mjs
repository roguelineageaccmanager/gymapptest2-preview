// Forward and inverse kinematics share the approved seated figure. Millimetres.
import assert from 'node:assert/strict'
import {Model,add,sub,dot,len,mul,X,Y,Z,rad,unit,cross,ortho} from '../renderer/geometry.mjs'
import {arm,leg} from '../character/figure.mjs'
import {solveArm,solveLeg,drawSeated} from '../character/articulated.mjs'
export const both=[-1,1]
export const sin=a=>Math.sin(a*rad),cos=a=>Math.cos(a*rad)
export const forward=(pitch,az=0)=>[sin(az)*cos(pitch),cos(az)*cos(pitch),sin(pitch)]
export const arc=(angle,az=0)=>forward(angle-90,az)
export const rotate=(p,a)=>[p[0],p[1]*cos(a)+p[2]*sin(a),p[2]*cos(a)-p[1]*sin(a)]
export const blend=(a,b,t)=>a+(b-a)*t
export const dist=(a,b)=>len(sub(a,b))
export const eye=(p,axis,theta)=>add(add(mul(p,cos(theta)),cross(axis,p),sin(theta)),axis,dot(axis,p)*(1-cos(theta)))
export function moveMeshes(m,fn,groups){
 for(const o of m.meshes)if(!groups||groups.includes(o.group))o.verts=o.verts.map(fn)
 for(const o of m.lines)if(!groups||groups.includes(o.group))o.path=o.path.map(fn)
}
const choose=(v,s)=>typeof v==='function'?v(s):v
export function stance({x=148,dy=0,base=0,height,lean=0,turn=9,shift=0,step=0,knee=0,reach=0,drop=0,spread=0,foot,hip}={}){
 const feet=both.map(s=>foot?foot(s):{sole:[s*x,s*step,base],toe:forward(0,s*turn),kneePole:[s*(x+35),405+s*step,620+knee]})
 const hips=hip||[shift,dy,height??base+76+Math.sqrt(865**2-(x-94)**2-(Math.abs(dy)+step)**2)]
 const S=s=>add(add(hips,rotate(Z,lean),548),[s*(197+spread),choose(reach,s),-choose(drop,s)])
 return {hip:hips,lean,reach:both.map(s=>choose(reach,s)),drop:both.map(s=>choose(drop,s)),S,feet,legs:feet.map((f,i)=>solveLeg(add(hips,X,94*both[i]),both[i],f))}
}
export function reachTo(body,s,hand,rail=X,palm=1,pole,wristLimit=18){
 return solveArm(body.S(s),s,{hand,rail,palm,pole,wristLimit})
}
export function swing(body,s,U,F,rail=X,palm=1,roll=0,handAxis){
 const S=body.S(s),elbow=add(S,unit(U),322),wrist=add(elbow,unit(F),267),direction=unit(handAxis||F)
 const pivot=ortho(rail,direction)
 assert.ok(len(pivot)>.99,'Hand frame parallel')
 const axis=eye(pivot,direction,roll)
 const hand=add(wrist,direction,67)
 return {s,S,elbow,wrist,hand,rail:axis,palm,direction,flex:Math.acos(Math.max(-1,Math.min(1,dot(unit(U),unit(F)))))/rad,
 bend:Math.acos(Math.max(-1,Math.min(1,dot(direction,unit(F)))))/rad}
}
export const rest=(b,s)=>swing(b,s,[s*.18,-.045,-1],[s*.06,.135,-1],Y,-s)
export function avatar(m,b,arms,t,{head=0}={}){
 const {lean,hip,reach,drop,legs}=b
 const core=new Model()
 drawSeated(core,{lean,hip,reach,drop,legs:[],arms:[],t})
 if(head){
   const axis=rotate(Z,lean),pivot=add(hip,axis,568)
   moveMeshes(core,p=>{
    const d=sub(p,pivot),f=Math.min(1,Math.max(0,dot(axis,d)/84))
    return add(pivot,rotate(d,head*f*f*(3-2*f)))
   },['body'])
 }
 m.meshes.push(...core.meshes)
 m.lines.push(...core.lines)
 for(const l of legs)leg(m,l)
 for(const a of arms)arm(m,a)
 m.pose={hip,lean,legs,arms,t}
 return m
}
export function checkBody(m){
 const {arms,legs}=m.pose
 assert.equal(arms.length,2)
 assert.equal(legs.length,2)
 assert.equal(m.meshes.filter(o=>o.tag==='finger').length,10)
 const mm=(d,n)=>assert.ok(Math.abs(d-n)<.002,'bone length '+d+' expected '+n)
 for(const a of arms){
   mm(dist(a.S,a.elbow),322);mm(dist(a.elbow,a.wrist),267);mm(dist(a.wrist,a.hand),67)
   mm(len(a.rail),1);mm(dot(a.direction,a.rail),0)
   assert.ok(a.flex<=154&&a.bend<=34,'arm flexion '+a.flex.toFixed(2)+' wrist '+a.bend.toFixed(2))
 }
 for(const l of legs){
   mm(dist(l.hip,l.knee),434);mm(dist(l.knee,l.ankle),435);mm(dist(l.ankle,l.sole),76)
   assert.ok(l.flex<=158,'knee '+l.flex)
 }
 assert.ok(m.meshes.every(o=>o.verts.every(p=>p.every(Number.isFinite))))
}

// Flat configuration of the PG04 articulated bench used in the incline press-up.
import {avatar,both,swing,stance,rotate,moveMeshes,forward,dist,cos,sin,blend} from './athlete.mjs'
import {Model,add,sub,X,Y,Z,len,mul,unit,ortho,rad} from '../renderer/geometry.mjs'
import {equipment,openHands} from './agent3-pressups.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {recline} from './agent3-supine.mjs'
import assert from 'node:assert/strict'
const H=420
export const entries=[
 {id:'flat bench lying leg raise',kind:'raise',view:{yaw:114,elevation:15},support:'Head, back and pelvis on the long flat bench. Fingers curl over each edge. Legs rise together.'},
 {id:'flat bench leg pull in',kind:'pull',view:{yaw:-117,elevation:18},support:'Back on PG04 with both hands on the sides. Thighs fold in and knees bend.'},
 {id:'seated flat bench leg pull in',kind:'seated',view:{yaw:115,elevation:17},support:'Hands on both edges behind the pelvis. Bring the knees and torso closer while seated.'},
 {id:'seated tibialis raise',kind:'tibialis',view:{yaw:132,elevation:10},support:'Stay seated on the short pad with both heels planted and both forefeet rising.'},
 {id:'bench dip',kind:'dip',view:{yaw:117,elevation:10},support:'Both hands on the front edge of the flat back pad. Both heels stay on the ground.'}
]
export function pg04(m,across=false){
 const bench=new Model()
 equipment(bench,{bench:true,H},-95)
 // The long pad faces the head. For a dip, turn the bench across the athlete.
 moveMeshes(bench,([x,y,z])=>across?[x,y-354.5,z]:[-y,x-609,z])
 m.meshes.push(...bench.meshes)
}
const low=o=>Math.min(...o.verts.map(p=>p[2]))
const near=(x,v=0,tol=.01)=>assert.ok(Math.abs(x-v)<tol,'Support '+x+' vs '+v)
function solve(b,s,W,pole){
 const v=sub(W,b.S(s)),d=len(v),axis=unit(v)
 const a=(322**2-267**2+d*d)/(2*d)
 assert.ok(d<589&&d>55,'Bench reach '+d)
 const E=add(add(b.S(s),axis,a),ortho(pole,axis),Math.sqrt(322**2-a*a))
 const F=sub(W,E)
 const arm=swing(b,s,sub(E,b.S(s)),F,X,1,0,unit(add(unit(F),[0,0,-1],.46)))
 near(dist(arm.wrist,W))
 return arm
}
function grip(m,arms,mode){
 // Form one wrist-to-palm transition then wrap the phalanges around the bench edge.
 const local=arms.map(a=>({...a,wrist:[a.s*220,0,H+63]}))
 openHands(m,local,{H,width:220})
 const horizontal=mode==='dip'
 moveMeshes(m,([x,y,z])=>{
   const s=Math.sign(x),a=arms[s>0?1:0],w=a.wrist
   const x0=x-s*220,h=z-H
   const d=horizontal?68:154.5-Math.abs(w[0])
   const ang=Math.max(0,Math.min(1,(y-d+20)/40))*Math.PI/2
   const p=Math.min(y,d-20)+Math.sin(ang)*(26+h),q=y<d-20?h:(26+h)*Math.cos(ang)-26-Math.max(0,y-d-20)
   return horizontal?[w[0]+x0,w[1]+p,H+q]:[w[0]+s*p,w[1]-s*x0,H+q]
 },['hand'])
 for(const o of m.meshes.filter(o=>o.group==='hand'&&o.tag!=='finger')){
   assert.ok(o.verts.some(([x,y,z])=>Math.abs(z-H)<.02&&(horizontal?y<-207:Math.abs(x)<149)),'palm seat')
 }
}
function lying(m,k,t){
 const hip=[0,0,117],u=k==='raise'?6+84*t:4+106*t,v=k==='raise'?1+84*t:0
 const b={hip,lean:0,reach:0,drop:0,S:s=>[197*s,-548,117]}
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(u),forward(v),k==='raise'?69+80*t:72))
 const arms=both.map(s=>solve(b,s,[s*117,-105,55],[s*1,-.1,-.04]))
 avatar(m,b,arms,t)
 recline(m,hip,0,0)
 moveMeshes(m,p=>add(p,Z,H))
 for(const o of [...b.legs,...arms])for(const key of ['hip','knee','ankle','sole','tip','heel','S','elbow','hand','wrist'])
   if(o[key])o[key]=add(o[key],Z,H)
 m.pose.hip=add(hip,Z,H)
 grip(m,arms,k)
 const head=low(m.meshes.filter(o=>o.group==='body')[1])
 near(head,H)
 return {head,wrists:arms.map(a=>a.wrist),knees:b.legs.map(l=>l.knee)}
}
function dip(m,t){
 const z=468-249*t,hip=[0,805-Math.sqrt(869**2-(z-69)**2),z]
 const lean=blend(-6,11,t),pitch=Math.asin((69-z)/869)/rad
 const b={hip,lean,reach:0,drop:0,S:s=>add(add(hip,X,197*s),rotate(Z,lean),548)}
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(pitch),forward(pitch),90))
 const arms=both.map(s=>solve(b,s,[s*229,-268,483],[s*.38,-1,0]))
 avatar(m,b,arms,t)
 grip(m,arms,'dip')
 const feet=b.legs.map(l=>l.heel)
 for(const p of feet){near(p[2]);near(p[1],881)}
 const clear=Math.min(...m.meshes.filter(o=>o.group==='shorts').flatMap(o=>o.verts.map(p=>p[1]+200)))
 assert.ok(clear>0,'Dip clearance')
 return {feet,wrists:arms.map(a=>a.wrist),clear}
}
function seated(m,t){
 const hip=[0,0,H+103],lean=-44+31*t
 const b={hip,lean,reach:0,drop:0,S:s=>add(add(hip,X,197*s),rotate(Z,lean),548)}
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(-4+59*t),forward(-12-9*t),61-21*t))
 const arms=both.map(s=>solve(b,s,[s*109,-206,H+63],[s*.38,-1,0]))
 avatar(m,b,arms,t)
 grip(m,arms,'seated')
 const seat=low(m.meshes.find(o=>o.group==='shorts'))
 near(seat,H)
 return {seat,wrists:arms.map(a=>a.wrist),hips:hip}
}
function tibialis(m,t){
 const a=26*t,toe=forward(a),normal=forward(90+a),hip=[0,40,H+103]
 const b=stance({hip,foot:s=>({sole:add([s*136,439,0],toe,69),toe,normal,kneePole:[s*163,660,935]})})
 const arms=both.map(s=>swing(b,s,[s*.22,.12,-1],[-s*.52,1,-.26],Z,-s))
 avatar(m,b,arms,t)
 for(const l of b.legs)near(l.heel[2])
 const seat=low(m.meshes.find(o=>o.group==='shorts'))
 near(seat,H)
 return {seat,heels:b.legs.map(l=>l.heel),tips:b.legs.map(l=>l.tip)}
}
export function scene({kind:k},t){
 const m=new Model()
 m.audit=k==='dip'?dip(m,t):k==='seated'?seated(m,t):k==='tibialis'?tibialis(m,t):lying(m,k,t)
 pg04(m,k==='dip')
 return m
}

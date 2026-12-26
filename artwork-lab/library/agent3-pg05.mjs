// Technogym Pure Strength Lower Back Bench, PG05. Photographic reference in machine-types.html.
// This is an illustration, not fabrication geometry. Support coordinates are fitted to the lab athlete.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,unit,spline,mix,len} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,stance,moveMeshes,dist} from './athlete.mjs'
import {box} from './iron.mjs'
export const entries=[
 {id:'45 degree back extension',view:{yaw:65,elevation:16},support:'PG05 split pads under the upper thighs. Both shoes on the inclined plate and lower calves against rollers. Hinge to alignment.'},
 {id:'back extension',view:{yaw:-62,elevation:17},support:'Use the inclined bench seen in the assigned pair. Straighten at the hip with planted shoes and stationary ankle rolls.'},
 {id:'hyperextensions (back extensions)',view:{yaw:114,elevation:15},reverse:true,support:'Guide order starts aligned and folds over the split cushion. Both ankles stay secured.'}
]
const N=rotate(Z,45),F=rotate(Y,45),O=[0,0,222]
const pt=(x,u,v)=>add(add(add(O,X,x),F,u),N,v)
const relative=p=>[p[0],dot(sub(p,O),F),dot(sub(p,O),N)]
const fixedHip=pt(0,0,941)
const feet=s=>({sole:pt(s*121,0,0),toe:F,normal:N,kneePole:pt(s*141,391,503)})
const posture=stance({hip:fixedHip,foot:feet})
const rollerU=-93,rollerV=177,radius=62
const padU=106
function equipment(m){
 m.group='frame'
 const beam=(p,q,w=66,d=54,tone=156)=>m.tube([p,q],[w/2,d/2],tone,X,.36,20)
 // Twin cross-feet and a swept return to the telescoping strut.
 for(const [y,width] of [[-176,526],[869,678]]){
   m.block([0,y,56],[width,93,64],149,9,.36)
   for(const s of both)m.block([s*(width/2-34),y,19],[70,92,38],72,7)
 }
 const elbow=pt(0,192,503)
 m.tube(spline([[0,869,81],[0,669,81],[0,570,99],[0,517,161],elbow],4),[39,30],152,X,.42)
 beam([0,-176,70],pt(0,163,1),72,61)
 beam(pt(0,163,-6),pt(0,192,665),67,63,131)
 beam(pt(0,173,118),pt(0,192,704),96,96,164)
 beam(pt(0,192,528),pt(0,192,819),76,69,117)
 for(const s of both){
   const x=s*48
   m.rod(pt(x,194,365),pt(s*69,194,365),25,95)
   m.rod(pt(x,194,490),pt(s*66,194,490),17,97)
 }
 m.group='support'
 // Sloped, continuous footplate with a central bracket rising behind both heels.
 box(m,pt(0,47,-8),[494,389,16],45,123,6)
 for(const s of both){
   for(const u of [-43,6,55,104,153])box(m,pt(s*125,u,1),[147,9,2],45,87,1)
 }
 beam(pt(0,-125,-1),pt(0,174,-1),65,52,136)
 beam(pt(0,-119,-1),pt(0,rollerU,rollerV),59,46,134)
 m.rod(pt(-225,rollerU,rollerV),pt(225,rollerU,rollerV),19,159)
 for(const s of both){
   const sections=[[29,.77],[37,.97],[46,1],[190,1],[204,.96],[211,.76]]
   m.skin(sections.map(([x,k])=>[...pt(x*s,rollerU,rollerV),radius*k,radius*k]),F,N,86,.95,36,'ankle-pad')
   m.rod(pt(s*209,rollerU,rollerV),pt(s*222,rollerU,rollerV),34,173)
   m.rod(pt(s*220,rollerU,rollerV),pt(s*225,rollerU,rollerV),13,92)
   // Individually tapered pads. Their top lip stops below the hip crease.
   const rows=[[536,56,22],[549,74,40],[584,81,48],[740,86,57],[789,87,70],[814,84,78],[843,75,66],[854,55,39]]
   m.skin(spline(rows.map(([v,w,h])=>[...pt(s*97,padU+h,v),w,h]),3),X,F,94,.48,40,'thigh-pad')
   box(m,pt(s*96,211,695),[160,26,281],45,120,7)
   const start=pt(s*111,211,738),grip=add(start,X,s*166)
   m.tube([start,add(grip,X,-38*s),grip,add(grip,Y,221)],16,119)
   m.rod(add(grip,Y,36),add(grip,Y,242),21,72)
   m.rod(add(grip,Y,240),add(grip,Y,247),22,128)
   // The two empty low plate holders at the head end.
   m.rod([s*262,869,82],[s*262,869,121],34,153)
   m.rod([s*262,869,120],[s*262,869,152],117,113)
   m.rod([s*262,869,152],[s*262,869,158],91,132)
   m.oval([s*262,869,156],[28,28,21],180)
 }
}
export function scene(e,t){
 const m=new Model(),u=e.reverse?1-t:t,lean=45+(1-u)*(e.reverse?55:59)
 const b={...posture,lean:0,S:s=>add(fixedHip,[197*s,0,548])}
 // Arms folded across the chest in two different planes.
 const armLocal=both.map(s=>swing(b,s,[-s*.055,.65,-.79],[-s,-.095,.42+.19*s],Z,-s))
 avatar(m,b,armLocal,t)
 const hinge=(p,a)=>add(fixedHip,rotate(sub(p,fixedHip),a))
 moveMeshes(m,p=>hinge(p,lean),['body','arm','hand'])
 for(const obj of m.meshes.filter(o=>o.group==='shorts').slice(0,2))obj.verts=obj.verts.map(p=>hinge(p,45))
 m.pose.lean=lean
 m.pose.arms=armLocal.map(a=>({...a,S:hinge(a.S,lean),elbow:hinge(a.elbow,lean),wrist:hinge(a.wrist,lean),hand:hinge(a.hand,lean),direction:rotate(a.direction,lean),rail:rotate(a.rail,lean)}))
 const shins=m.meshes.filter(o=>o.group==='shin'&&o.tone===255)
 const rollerGap=Math.min(...shins.flatMap(o=>o.verts.map(p=>{const [x,v,w]=relative(p);return Math.hypot(v-rollerU,w-rollerV)-radius})))
 const shorts=m.meshes.filter(o=>o.group==='shorts').slice(2)
 const padGap=padU-Math.max(...shorts.flatMap(o=>o.verts.map(relative).filter(([x,v,w])=>w>552&&w<840).map(p=>p[1])))
 equipment(m)
 for(const l of m.pose.legs){
   for(const p of [l.heel,l.tip,l.sole]){
     const [x,v,w]=relative(p)
     assert.ok(Math.abs(w)<.01&&Math.abs(x)<182&&v>=-70&&v<=206)
   }
 }
 assert.ok(rollerGap>=-4&&rollerGap<=0,'Roller gap '+rollerGap)
 assert.ok(padGap>=-4&&padGap<=0,'Thigh pad gap '+padGap)
 m.audit={lean,rollerGap,padGap,hip:fixedHip,plates:m.pose.legs.map(l=>l.sole)}
 return m
}

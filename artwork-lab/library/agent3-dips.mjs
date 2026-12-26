// Bodyweight dip station. Structural reference PA11, see checkpoint for product photo.
// Positive Y faces the open side. Neutral grips remain fixed through every pose.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {box} from './iron.mjs'
const H=1285,W=282
export const entries=[
 {id:'dips',view:{yaw:126,elevation:13},lean:30,flex:94,flare:88,support:'Hands stay on the ends of the PA11 dip rails. Lean forward and let the elbows flare slightly. Knees remain folded.'},
 {id:'triceps dip',view:{yaw:118,elevation:12},lean:4,flex:74,flare:8,support:'Fixed neutral wraps. Upright torso, elbows close, feet clear of the steps.'},
 {id:'parallel bar dip',view:{yaw:-139,elevation:15},lean:16,flex:77,flare:42,support:'Lower on the same pair of horizontal grips with flexion just past a right angle. Keep the legs clear.'},
 {id:'weighted dip',view:{yaw:137,elevation:13},lean:19,flex:92,flare:43,load:true,support:'The hands stay fixed. A waist belt and sling carry a disc forward of the bent knees.'}
]
function pa11(m){
 m.group='frame'
 const back=-794,post=-481
 for(const s of both){
   const p=(y,z)=>[s*W,y,z]
   m.rod(p(-923,97),p(149,97),39,143)
   for(const y of [-865,122]){
     const q=add(p(y,96),X,s*154*(y<0?1:0))
     if(y<0)m.rod(p(-789,97),q,38,151)
     m.rod([q[0],y,9],q,36,140)
     m.rod([q[0],y,0],[q[0],y,21],40,75)
   }
   for(const y of [back,post])m.rod(p(y,99),p(y,H),35,159)
   m.rod(p(-205,103),p(-205,431),30,149)
   m.block(p(-310,427),[153,407,31],137,10,.35)
   m.block(p(-310,444),[149,401,12],95,5,.31)
   for(let j=0;j<6;j++)m.block(p(-162-57*j,450),[122,6,3],79,1)
   m.rod(p(-789,H),p(-215,H),40,152)
   m.rod(p(-254,H),p(-204,H),45,112)
   m.rod(p(-267,H+20),p(-267,1532),17,84)
   m.rod(p(-267,1527),p(-267,1539),20,89)
   m.block(p(-562,H+53),[178,421,74],94,21,.39,'elbow-pad')
   m.group='bar'
   m.rod(p(-224,H),p(114,H),16.5,73,'dip-rail')
   m.rod(p(103,H),p(124,H),24,103)
   m.group='frame'
 }
 for(const z of [94,863])m.rod([-W,-794,z],[W,-794,z],35,154)
 m.rod([0,-794,856],[0,-810,1276],31,155)
 box(m,[0,-756,1212],[321,85,593],-6,95,24)
}
export function belt(m,b){
 const c=add(b.hip,rotate(Z,b.lean),70)
 m.group='support'
 const at=m.skin([[-51,166,121],[-38,171,126],[33,171,126],[47,166,121]].map(([h,w,r])=>[...add(c,rotate(Z,b.lean),h),w,r]),X,rotate(Y,b.lean),54,.82,40)
 const wheel=add(c,[0,180,-438])
 for(const s of both){
   const edge=at(.5,90-s*57)
   m.rod(edge,add(wheel,X,s*24),8,126)
 }
 m.rod(add(wheel,X,-24),add(wheel,X,24),155,86,'load')
 for(const s of both){
   m.rod(add(wheel,X,s*22),add(wheel,X,s*28),119,116)
   m.rod(add(wheel,X,s*28),add(wheel,X,s*33),43,175)
   m.rod(add(wheel,X,s*32),add(wheel,X,s*36),21,55)
 }
 return wheel
}
export function scene(e,t){
 const m=new Model()
 pa11(m)
 const lean=5+(e.lean-5)*t
 const dx=85+e.flare*t,dy=9+62*t,theta=6+(e.flex-6)*t
 const norm=Math.sqrt(322**2-dx**2)
 const shoulderY=norm*sin(theta)-dy
 const shoulderZ=H+67+Math.sqrt(267**2-(e.flare*t)**2-dy**2)+norm*cos(theta)
 const hip=add([0,shoulderY,shoulderZ],rotate(Z,lean),-548)
 const b={hip,lean,reach:0,drop:0,S:s=>[197*s,shoulderY,shoulderZ]}
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,arc(e.load?-4:3),arc(-91),-110,s*3))
 const arms=both.map(s=>swing(b,s,[s*dx,-norm*sin(theta),-norm*cos(theta)],
   [-s*e.flare*t,dy,-Math.sqrt(267**2-(e.flare*t)**2-dy**2)],Y,-s,0,[0,0,-1]))
 avatar(m,b,arms,t,{head:-.25*lean})
 for(const a of arms)assert.ok(dist(a.hand,[W*a.s,0,H])<.001,'Fixed grips')
 if(t===1&&e.id==='triceps dip')assert.ok(Math.abs(arms[0].flex-90)<1)
 if(t===1&&e.id==='parallel bar dip')assert.ok(arms[0].flex>90&&arms[0].flex<100)
 const wheel=e.load?belt(m,b):null
 const floor=Math.min(...m.meshes.filter(o=>o.group==='shin').flatMap(o=>o.verts.map(p=>p[2])))
 const padGap=Math.min(...m.meshes.filter(o=>o.group==='body').flatMap(o=>o.verts.map(p=>p[1]+673)))
 const postGap=Math.min(...m.meshes.filter(o=>o.group==='arm').flatMap(o=>o.verts.map(([x,y,z])=>
   Math.hypot(Math.abs(x)-W,y+267,Math.max(0,z-1539,H-z))-18)))
 assert.ok(floor>0&&padGap>0&&postGap>0,'PA11 clearance '+[floor,padGap,postGap])
 const stepGap=W-76.5-Math.max(...m.meshes.filter(o=>o.group==='shin').flatMap(o=>o.verts.map(p=>Math.abs(p[0]))))
 assert.ok(stepGap>0,'Shoe enters step')
 m.audit={hands:arms.map(a=>a.hand),elbows:arms.map(a=>a.elbow),floor,padGap,postGap,stepGap,wheel}
 return m
}

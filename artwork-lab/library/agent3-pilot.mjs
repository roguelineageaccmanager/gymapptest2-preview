// Three pilot scenes. Dimensions in millimetres. See the pinned exercise guides and shipped pairs.
import assert from 'node:assert/strict'
import {Model,add,sub,mul,len,unit,cross,dot,ortho,mix,spline,X,Y,Z} from '../renderer/geometry.mjs'
import {stance,avatar,swing,reachTo,both,rotate,moveMeshes,arc,forward,sin,cos,dist} from './athlete.mjs'

export const entries=[
 {id:'glute bridge',view:{yaw:114,elevation:16},support:'Both soles, palms, scapulae and head on mat. Pelvis leaves mat.'},
 {id:'hanging knee raise',view:{yaw:144,elevation:6},support:'Fixed straight bar. Both hands pronated. Knees travel up together.'},
 {id:'lateral raise with bands',view:{yaw:163,elevation:9},support:'Continuous band trapped by both midfeet. Paired handles follow the hands.'}
]
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const bottom=o=>Math.min(...o.verts.map(p=>p[2]))
const near=(x,ref=0,eps=.01)=>assert.ok(Math.abs(x-ref)<eps,'Contact '+x+' vs '+ref)

// Relax the two wraps on the mat. Keep the rig wrist and use its skin loft, thumb and four digit widths.
export function palms(m,arms){
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 m.group='hand'
 for(const {s,wrist:w,direction:d,rail:r} of arms){
   const u=mul(r,s),p=(x,y,z)=>add(add(w,u,x),d,y).map((v,i)=>i===2?z:v)
   const rows=[[-10,28,25],[8,30,22],[33,40,19],[60,42,16],[78,40,14],[87,36,12]]
   m.skin(spline(rows.map(([y,b,h])=>[...p(0,y,h),b,h])),u,Z,255,.77)
   for(let j=0;j<4;j++){
     const x=10*(2*j-3),l=[74,82,77,62][j]
     m.tube(spline([[74,11],[88,10],[94+l*.45,9],[79+l,8],[85+l,3]].map(([y,b])=>
       [...p(x*(1+(y-74)*.002),y,Math.max(b,8)),b])),10,255,u,.88,16,'finger')
   }
   m.tube(spline([[24,-24,16],[43,-36,15],[63,-48,12],[88,-57,10],[96,-58,4]].map(([y,x,b])=>
     [...p(x,y,Math.max(b,9)),b])),11,255,Z,.94,18,'finger')
   m.line([p(-31,34,26),p(-28,53,24),p(-22,70,23)],4)
 }
}
export function freeLeg(hip,s,thigh,shin,footPitch=0,turn=0){
 const knee=add(hip,unit(thigh),434),ankle=add(knee,unit(shin),435)
 const toe=forward(footPitch,turn),normal=forward(footPitch+90,turn),sole=add(ankle,normal,-76)
 return {s,hip,knee,ankle,sole,normal,toe,heel:add(sole,toe,-69),tip:add(sole,toe,205),
  flex:Math.acos(Math.min(1,Math.max(-1,dot(unit(thigh),unit(shin)))))*180/Math.PI}
}
export function bridge(t,single=false){
 const m=new Model(),angle=24*t,P=[0,-548,117],hip=add(P,rotate(Z,-90-angle),-548)
 const b=stance({hip,foot:s=>({sole:[s*152,345,0],toe:forward(0,s*7),kneePole:[s*202,360,1220]})})
 if(single){
   b.legs[0]=freeLeg(add(hip,X,-94),-1,arc(117),arc(12),-18)
 }
 b.S=s=>add(P,X,197*s)
 const arms=both.map(s=>swing(b,s,[s*.25,1,-.195],[s*.165,1,-.121],X,1,0,[s*.165,1,-.075]))
 avatar(m,b,arms,t)
 // Rotate the rigid pelvis with the spine. Blend into the fixed shoulder bed and neutral neck.
 moveMeshes(m,p=>{
    const v=sub(p,hip),z=v[2],d=sub(v,[0,0,548])
    const q=add(P,rotate(d,-90-angle*(1-smooth((z-276)/183))))
    q[2]-=smooth((z-553)/128)*(117-37.929745921848806)
    if(z>310)q[2]-=2.72641033116*smooth((z-310)/100)*(1-smooth((z-490)/54))
    q[2]=Math.max(0,q[2])
    return q
 },['body'])
 // The two core shorts meshes were made upright. Leg cuffs are already in world space.
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(p=>add(hip,rotate(sub(p,hip),-90-angle)))
 palms(m,arms)
 m.group='base'
 m.block([0,-165,-7],[795,1670,14],213,6,.145,'mat')
 const body=m.meshes.filter(o=>o.group==='body'),hands=m.meshes.filter(o=>o.group==='hand')
 const head=bottom(body[1]),scapula=bottom(body[0])
 near(head)
 near(scapula)
 for(const i of [0,6])near(bottom(hands[i]))
 for(const l of b.legs.slice(single?1:0))near(l.sole[2])
 const skinMin=Math.min(...m.meshes.filter(o=>o.group!=='base').map(bottom))
 assert.ok(skinMin>-.5,'Excess compression on mat')
 m.audit={scapula,head,skinMin,hipHeight:hip[2],palms:[bottom(hands[0]),bottom(hands[6])],feet:b.legs.map(l=>l.sole)}
 return m
}
// Technogym Pure Strength PG10 Olympic Half Rack with A0000910 straight pull-up accessory.
// PG10 envelope 1406 x 1260 x 2363. Contact height, slot rhythm and rail offsets illustrative.
// No barbell, safety arms, or knee assist in a bodyweight setup.
export function barFrame(m,H=2290){
 m.group='frame'
 const depth=410
 for(const s of both){
   const x=s*584,pt=(y,z)=>[x,y,z]
   m.block(pt(-133,54),[90,1406,68],144,8,.35,'runner')
   for(const y of [-776,512])m.block(pt(y,15),[88,99,30],72,8,.38)
   m.block(pt(0,1220),[82,96,2286],137,6,.34,'front-post')
   m.block(pt(depth,1218),[62,68,2278],162,6,.32,'rear-post')
   m.block(pt(205,H+13),[80,443,88],139,7,.35)
   m.tube([pt(-345,81),pt(-24,356)],[33,36],154,X,.38,16)
   m.block(pt(-44,1150),[86,44,1540],208,7,.32,'index-rail')
   for(let z=459;z<1900;z+=78)m.block([x-s*8,-66,z],[30,9,38],85,4,.5,'slot')
   m.block(pt(-73,1458),[84,36,163],111,6)
   m.tube([pt(-89,1500),pt(-89,1388),pt(-181,1388),pt(-207,1444)],[34,17],80,X,.46,20,'hook')
   m.block(pt(0,H),[90,124,104],143,7,.39)
   m.rod([s*526,0,H],[s*552,0,H],29,94,'flange')
 }
 m.block([0,503,54],[1140,76,68],146,8,.37,'rear-tie')
 m.block([0,depth,H+11],[1150,80,89],153,7,.32,'header')
 m.group='bar'
 m.rod([-544,0,H],[544,0,H],16.5,72,'crossbar')
}
export function hanging(t,kind='knee'){
 const m=new Model(),H=2290,W=294,b=stance({hip:[0,-72,1100],base:195,drop:-19})
 barFrame(m,H)
 // Face out of the half rack, keeping both hands visible in the open bay.
 moveMeshes(m,([x,y,z])=>[x,-y,z])
 const arms=both.map(s=>reachTo(b,s,[s*W,0,H],X,1,add(b.S(s),[s*490,110,-100])))
 b.legs=both.map(s=>{
   const thigh=5+100*t,shin=1+9*t
   return freeLeg(add(b.hip,X,s*94),s,arc(thigh),arc(shin),-34+12*t,s*4)
 })
 avatar(m,b,arms,t)
 for(const a of arms)near(dist(a.hand,[a.s*W,0,H]))
 m.audit={grips:arms.map(a=>a.hand),knees:b.legs.map(l=>l.knee),clearance:Math.min(...m.meshes.filter(o=>o.group==='shin').map(bottom))}
 assert.ok(m.audit.clearance>20)
 return m
}
// Tube handle and two webbing legs meet the tension line at one eye. No floating cord ends.
export function bandHandle(m,a,anchor){
 const {hand:h,rail:r}=a
 const eye=add(h,ortho(sub(anchor,h),r),106)
 m.group='bar'
 m.rod(add(h,r,-65),add(h,r,65),16,81,'handle')
 for(const s of both){
   const edge=add(h,r,s*64)
   m.tube([edge,mix(add(h,r,s*80),eye,.4),eye],[8,5],92,null,.7)
 }
 m.oval(eye,[11,11,12],68)
 m.group='cable'
 m.rod(anchor,eye,7.6,64,'band')
 return {anchor,eye,hand:h,span:dist(eye,anchor)}
}
export function underfoot(m,x=143,y=54){
 m.group='cable'
 const K=x+66
 // Flattened section directly under the sole. The exit lies outside the shoe.
 m.tube([[-K,y,10],[-K+7,y,2],[-K+20,y,-1],[K-20,y,-1],[K-7,y,2],[K,y,10]],[9,1],78,Y,.65)
 return s=>[s*K,y,10]
}
export function lateral(t){
 const b=stance({x:143,turn:5}),m=new Model(),anchor=underfoot(m)
 const arms=both.map(s=>swing(b,s,arc(9+88*t,82*s),arc(5+88*t,66*s),Y,-s))
 const lines=arms.map(a=>bandHandle(m,a,anchor(a.s)))
 avatar(m,b,arms,t)
 for(const [i,l] of b.legs.entries()){
   near(l.sole[2])
   near(dist(arms[i].hand,lines[i].hand))
   assert.ok(lines[i].span>630)
 }
 m.audit={lines,feet:b.legs.map(l=>l.sole)}
 return m
}
export function scene({id},t){
 switch(id){
 case 'glute bridge':return bridge(t)
 case 'hanging knee raise':return hanging(t)
 case 'lateral raise with bands':return lateral(t)
 default:throw Error('Unlisted pilot '+id)
 }
}

// Gym Tracker Preview handoff. Source poses from getExerciseGuide and the assignment's shipped pairs.
// All linear dimensions in mm. Positive Y is forward. Reuse the pilot's 2290 mm high crossbar.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z} from '../renderer/geometry.mjs'
import {avatar,both,rotate,arc,reachTo,dist,blend,moveMeshes} from './athlete.mjs'
import {barFrame,freeLeg} from './agent3-pilot.mjs'
const H=2290
const poses=[
 ['toes to bar','toes',289,157,-6,'Both hands pronated. Draw both feet up together to touch the crossbar between the hands.'],
 ['hanging pike','pike',272,158,-4,'Both hands pronated. Begin in a knee tuck and bring both shins close to the crossbar.'],
 ['hanging leg raise','leg',292,143,3,'Both hands pronated on the crossbar. Keep the knees nearly straight and bring the legs to horizontal.'],
 ['chin up','chin',179,158,-7,'Close supinated hands on the crossbar. Draw the elbows down alongside the rib cage.'],
 ['pull up','pull',294,-18,-7,'Pronated hands on the same crossbar. The upper chest approaches the rail.'],
 ['wide grip pull up','wide',420,-18,-7,'Wider pronated hands on the same crossbar. Upper arms spread out.'],
 ['mixed grip chin','mixed',211,158,-7,'Fixed bar. Right palm toward athlete and left palm facing away. Underhand elbow closer to the body.'],
 ['scapular pull up','scap',280,-15,-9,'Fixed pronated grips and straight elbows. Scapular depression alone raises the body.'],
 ['dead hang','hold',239,159,-9,'Static pronated hang with both feet free. Both frames show the hold.'],
 ['neutral grip pull up','neutral',236,24,21,'Fixed parallel rails welded to the crossbar. Palms face each other.'],
 ['gironda sternum chins','sternum',202,19,-7,'Shoulder width supinated hands. Lean back and raise the sternum to the bar.'],
 ['gorilla chin/crunch','crunch',245,155,8,'Both hands supinated. Start with folded knees, drawing knees and torso upward together.'],
 ['side to side chins','side',386,-7,7,'Wide fixed overhand grip. Alternate between left and right contractions, passing through a central hang.']
]
export const entries=poses.map(([id,kind,width,yaw,elevation,support])=>({
 id,kind,width,view:{yaw,elevation},support,...(kind==='hold'?{still:true}:{})
}))
const gap=(m,group,filter=()=>true)=>{
 let closest=Infinity
 for(const o of m.meshes.filter(o=>o.group===group&&filter(o)))for(const [,y,z] of o.verts)
   closest=Math.min(closest,Math.hypot(y,H-z)-16.5)
 return closest
}
export function scene({kind:k,width:W,view},t){
 const m=new Model()
 const neutral=k==='neutral',leg=k==='leg',scap=k==='scap',stern=k==='sternum'
 const crunch=k==='crunch',side=k==='side',chin=k==='chin',hold=k==='hold'
 const pike=k==='pike',toes=k==='toes',high=pike||toes
 const u=high||leg||scap||hold?0:side?Math.abs(2*t-1):t
 const under=s=>chin||stern||crunch||(k==='mixed'&&s===1)
 const shift=side?154*(2*t-1)*u:0
 const handY=neutral?-153:0
 const rail=neutral?Y:X,grip=s=>[W*s,handY,H]
 barFrame(m,H)
 const front=Math.abs(view.yaw)>90
 if(front)moveMeshes(m,([x,y,z])=>[x,-y,z])
 if(neutral)for(const s of both){
    m.rod([W*s,0,H],[W*s,-259,H],16.5,72,'parallel')
    m.rod([W*s,-251,H],[W*s,-270,H],19,98)
    m.rod([W*s,-24,H],[W*s,0,H],23,94)
 }
 const lean=high?(pike?-49:-26)*t:stern?blend(-17,-46,u):leg?-5*t:scap||hold?-1:chin?-4-3*u:crunch?-3-8*u:-13-8*u
 const drop=scap?blend(-31,34,t):blend(-20,8,u)
 const startY=neutral?64:scap||hold?44:leg||crunch||chin?70:stern?181:138
 const depth=high?blend(70,pike?510:439.12,t):blend(startY,stern?243:chin||k==='mixed'||crunch?178:neutral?155:side?165:141,u)+72*Math.sin(Math.PI*u)
 const startZ=Math.sqrt((scap||hold?654.5:651)**2-(W-197)**2-startY**2)
 const rise=high?Math.sqrt(651**2-(W-197)**2-depth**2):blend(startZ,crunch?182:chin?60:stern?-26:side?46:neutral?65:0,u)
 const S=[shift,handY-depth,H-rise]
 const hip=add(add(S,Z,drop),rotate(Z,lean),-548)
 const b={hip,lean,drop,reach:0,S:s=>add(S,X,s*197)}
 b.legs=both.map(s=>{
   const thigh=high?blend(pike?90:1,pike?170:159,t):leg?1+89*t:crunch?2+121*t:stern?13+29*t:scap||hold?3:12
   const shin=high?blend(0,pike?163:155,t):leg?0+89*t:crunch?-88+89*t:stern?7+30*t:scap||hold?-3:neutral?-34:-15
   const pitch=high?blend(-30,150,t):leg?-12+76*t:crunch?-118+94*t:stern?-32+32*t:scap||hold?-15:neutral?-54:-34
   return freeLeg(add(hip,X,s*94),s,arc(thigh),arc(shin),pitch,high?0:3*s)
 })
 const arms=both.map(s=>{
    const palm=neutral?s:under(s)?-1:1
    const pole=add(b.S(s),[s*(under(s)?109:neutral?149:397),under(s)?173:94,-468])
    return reachTo(b,s,grip(s),rail,palm,pole,under(s)?15:22)
 })
 avatar(m,b,arms,t,{head:stern?-15*u:crunch?9*t:-4*u})
 for(const a of arms){
   assert.ok(dist(a.hand,grip(a.s))<.001)
   assert.ok(W+48<526)
   if(neutral)assert.ok(a.hand[1]+48<0&&a.hand[1]-48>-251)
 }
 const floor=Math.min(...m.meshes.filter(o=>o.group==='shin').map(o=>Math.min(...o.verts.map(p=>p[2]))))
 const bar=gap(m,'body')
 const footGap=gap(m,'shin')
 const rear = front?-1:1
 const beam=(y0,z0,w,h)=>{
   let mm=Infinity
   for(const o of m.meshes)if(!['frame','bar'].includes(o.group))for(const [,y,z] of o.verts)
     mm=Math.min(mm,Math.max(Math.abs(y-y0)-w,Math.abs(z-z0)-h))
   return mm
 }
 const header=beam(rear*410,H+11,40,44.5),tie=beam(rear*503,54,38,34)
 const frame=539-Math.max(...m.meshes.filter(o=>o.group==='arm').map(o=>Math.max(...o.verts.map(p=>Math.abs(p[0])))))
 m.audit={grips:arms.map(a=>a.hand),palms:arms.map(a=>a.palm),shoulders:arms.map(a=>a.S),elbows:arms.map(a=>a.elbow),knees:b.legs.map(l=>l.knee),floor,bar,frame,footGap,header,tie}
 assert.ok(bar>=0&&frame>0,`Clearance ${bar} / ${frame}`)
 assert.ok(header>0&&tie>0,'Frame intersects athlete')
 assert.ok(footGap>=0,'Shoe passed through bar')
 if(toes&&t===1)assert.ok(footGap<0.25,'Toes too far from bar')
 if(pike&&t===1)assert.ok(footGap<50,'Shins too far from bar')
 if(scap)assert.ok(arms.every(a=>a.flex<7))
 assert.ok(floor>20,'shoe clearance '+floor)
 return m
}

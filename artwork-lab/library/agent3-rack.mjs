// Accessory setups for the assigned PG10-inspired fixed frame. Millimetres.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mix,unit,len,dot} from '../renderer/geometry.mjs'
import {avatar,both,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,stance,rest} from './athlete.mjs'
import {barFrame,freeLeg} from './agent3-pilot.mjs'
import {belt} from './agent3-dips.mjs'
const H=2290
export const entries=[
 {id:'weighted chin up',kind:'chin',w:163,view:{yaw:162,elevation:-4},support:'Supinated hands fixed on the bar. The belt and suspended disc travel with the pelvis.'},
 {id:'weighted pull up',kind:'pull',w:225,view:{yaw:201,elevation:-4},support:'Pronated shoulder-width grip. A waist belt supports the hanging disc clear of both legs.'},
 {id:'band assisted pull up',kind:'band',w:320,view:{yaw:147,elevation:-3},support:'Closed loop choked around the middle of the bar. The right knee shortens the two spans as the body rises.'},
 {id:'wide grip rear pull up',kind:'rear',w:420,view:{yaw:13,elevation:-6},support:'Wide pronated grip with the head forward of the fixed rail at the top.'},
 {id:'v bar pullup',kind:'v',w:112,view:{yaw:159,elevation:-5},support:'Inward palms on both low handles. The V attachment hooks over the centre of the straight bar.'},
 {id:'single arm dead hang',kind:'hold',w:107,view:{yaw:154,elevation:1},still:true,support:'One fixed pronated grip and both feet lightly supported on the step, following the written hold.'}
]
function vHandle(m,w,h){
 m.group='bar'
 for(const s of both){
   const a=[s*w,0,h]
   m.rod(add(a,Y,-104),add(a,Y,104),16.5,72,'vgrip')
   for(const d of both){
     const u=add(a,Y,91*d)
     m.rod(add(u,Y,-9),add(u,Y,9),21,121)
     m.rod(u,[0,36*d,H+25],13,130)
   }
 }
 m.rod([0,-37,H+25],[0,37,H+25],11,124)
}
const pts=(m,g)=>m.meshes.filter(o=>g.includes(o.group)).flatMap(o=>o.verts)
function assist(m,knee){
 m.group='cable'
 // Wrap the central bar. Join both legs under the shin immediately behind the kneecap.
 const anchor=[0,10,H-40],seat=add(knee,[0,-32,0])
 const collar=Array.from({length:25},(_,j)=>[0,21*sin(j*15),H+21*cos(j*15)])
 m.tube(collar,[25,5],69,X,.43)
 m.tube([[-16,-12,H-17],[0,10,H-45],[16,18,H-17]],[12,7],70,X,.6)
 const loop=Array.from({length:19},(_,j)=>add(seat,[-58*cos(j*10),0,-62*sin(j*10)]))
 m.tube(loop,[15,6],66,Y,.49)
 const torso=pts(m,['body','shorts'])
 const lines=both.map((s,i)=>{
   const start=add(anchor,X,s*10),end=loop[i*18],u=unit(sub(end,start))
   m.tube([start,end],[15,6],66,Y,.48)
   let clearance=1000
   for(const p of torso){
     const delta=sub(p,start),d=dot(delta,u)
     if(d>0&&d<dist(start,end))clearance=Math.min(clearance,len(add(delta,u,-d))-15)
   }
   assert.ok(clearance>0,'band crosses torso '+clearance)
   return {anchor:start,eye:end,span:dist(start,end),clearance}
 })
 const under=loop[9]
 let gap=Infinity
 for(const p of pts(m,['shin','leg']))if(Math.abs(p[0]-under[0])<22&&Math.abs(p[1]-under[1])<17)gap=Math.min(gap,p[2]-under[2])
 assert.ok(gap>=-7&&gap<=12,'knee loop gap '+gap)
 return {lines,seat,knee,gap}
}
export function scene({kind:k,w,view},t){
 const m=new Model(),rear=k==='rear',band=k==='band',chin=k==='chin',v=k==='v',hold=k==='hold'
 barFrame(m,H)
 const reverse=view.yaw>90
 if(reverse)moveMeshes(m,([x,y,z])=>[x,-y,z])
 const h=v?H-157:H
 if(v)vHandle(m,w,h)
 if(hold)t=0
 const depth0=rear?-156:band?214:hold?69:chin?106:v?88:218
 const depth=blend(depth0,rear?-145:band?217:v?230:chin?175:160,t)+(rear?-28:band?12:chin||v?48:19)*Math.sin(Math.PI*t)
 const rise=blend(Math.sqrt(650**2-(w-197)**2-depth0**2),v?34:chin?49:rear?21:8,t)
 const lean=rear?4:band?-3:hold?-4:chin?-7:v?-17:-21+11*t
 const drop=hold?[-1,-30]:blend(-18,10,t),S=[0,-depth,h-rise]
 const hip=add(add(S,Z,hold?-30:drop),rotate(Z,lean),-548)
 const b={hip,lean,drop,reach:0,S:s=>add(S,X,s*197)}
 if(hold){
   b.S=s=>add(add(S,X,s*197),Z,s===1?0:-29)
   const z=hip[2]-930
   m.group='support'
   m.block([0,72,z/2],[624,412,z],134,12,.42)
   m.block([0,72,z-11],[630,420,22],81,6,.45)
   b.legs=stance({hip,base:z,x:124,turn:5}).legs
   for(const l of b.legs)assert.ok(Math.abs(l.sole[2]-z)<.001)
 }else b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,arc(band?(s>0?32:4):rear?-5:v?15:-6,band?s*12:0),
     arc(band?-90:rear?-12:v?-67:-53),band?-106:rear?-28:v?-65:-56,s*4))
 const grip=s=>[w*s,0,h]
 const arms=both.map(s=>hold&&s===-1?rest(b,s):reachTo(b,s,grip(s),v?Y:X,chin?-1:v?s:1,
    add(b.S(s),[s*(chin?109:v?127:390),rear?-63:115,-456]),v?25:20))
 avatar(m,b,arms,t,{head:rear?6:band?-6:-5*t})
 for(const a of arms)if(!(hold&&a.s===-1))assert.ok(dist(a.hand,grip(a.s))<.001)
 const wheel=['chin','pull'].includes(k)?belt(m,b):null
 let discGap=null
 if(wheel){
   discGap=Infinity
   for(const [x,y,z] of pts(m,['leg','shin']))discGap=Math.min(discGap,Math.max(Math.abs(x)-36,Math.hypot(y-wheel[1],z-wheel[2])-155))
   assert.ok(discGap>0&&wheel[2]>155,'disc clearance '+discGap)
 }
 const extra=band?assist(m,b.legs[1].knee):{}
 const floor=Math.min(...pts(m,['shin']).map(p=>p[2]))
 const barGap=Math.min(...pts(m,['body']).map(([,y,z])=>Math.hypot(y,z-H)-16.5))
 const sideGap=539-Math.max(...pts(m,['arm']).map(([x])=>Math.abs(x)))
 assert.ok(barGap>0&&floor>0&&sideGap>0,'frame clearance '+[barGap,floor,sideGap])
 const behind=reverse?-1:1
 let frameGap=Infinity
 for(const [,y,z] of pts(m,['body','leg','shin','arm']))for(const [cy,cz,w,d] of [[410,H+11,40,44.5],[503,54,38,34]]){
   frameGap=Math.min(frameGap,Math.max(Math.abs(y-behind*cy)-w,Math.abs(z-cz)-d))
 }
 assert.ok(frameGap>0,'Frame intersects athlete '+frameGap)
 m.audit={frameGap,hands:arms.map(a=>a.hand),knees:b.legs.map(l=>l.knee),wheel,discGap,barGap,sideGap,floor,...extra}
 return m
}

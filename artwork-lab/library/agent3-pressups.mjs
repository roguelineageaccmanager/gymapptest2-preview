// Support heights and contacts in mm. Positive Y runs from the shoes towards the head.
import assert from 'node:assert/strict'
import {Model,add,sub,mul,len,unit,dot,ortho,spline,X,Y,Z,rad} from '../renderer/geometry.mjs'
import {avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {solveLeg} from '../character/articulated.mjs'
const rail={rail:true,H:580,low:263,yaw:121,elevation:21}
const poses=[
 ['push up',{width:292,yaw:121,elevation:9},'Palms outside shoulders and both toes planted. Chest lowers between the arms.'],
 ['wide push up',{width:457,flare:1.04,offset:-76,yaw:143,elevation:17},'Wide palm centres and both toes fixed. Elbows travel outward.'],
 ['close grip push up',{width:135,flare:.35,offset:-146,low:201,yaw:127,elevation:11},'Hands inside shoulder width. Both toes stay down as elbows track beside ribs.'],
 ['diamond push up',{width:86,flare:.39,offset:-160,low:218,yaw:148,elevation:8,diamond:true},'Index fingers and thumbs meet in front of the sternum. Both toes support the lower body.'],
 ['deficit push up',{width:320,blocks:true,H:139,low:97,offset:-88,yaw:124,elevation:11},'One palm per riser. Chest lowers below the two platforms, toes on floor.'],
 ['incline push up',{width:252,H:420,bench:true,offset:44,low:231,yaw:111,elevation:20},'Both palms on the near side of a bench. Toes stay on the floor.'],
 ['incline push up close grip',{...rail,width:104,flare:.48,low:285},'Two close overhand wraps on the fixed horizontal bar. Toes on floor.'],
 ['incline push up medium',{...rail,width:211,flare:.55},'Shoulder-width overhand contacts on the same fixed horizontal bar. Toes on floor.'],
 ['incline push up wide',{...rail,width:378,flare:1.05},'Wide overhand contacts on the fixed horizontal bar. Toes on floor.'],
 ['incline push up reverse grip',{...rail,width:211,flare:.19,reverse:true},'Shoulder-width underhand wraps on the fixed bar. Toes on floor.'],
 ['decline push up',{width:457,flare:1.02,offset:-76,low:228,box:true,B:265,yaw:117,elevation:10},'Toes stay on the box. Hands stay wide on the floor as the chest descends.'],
 ['mountain climber',{width:230,offset:-35,climber:true,yaw:124,elevation:18},'Palms fixed. Alternate knee drives, with the opposite shoe supported.'],
 ['plank',{width:197,plank:true,yaw:116,elevation:17},'Static hold on the forearms and toes. Elbow directly under each shoulder.']
]
export const entries=poses.map(([id,cfg,support])=>({id,cfg,support,view:{yaw:cfg.yaw||118,elevation:cfg.elevation||19},still:!!cfg.plank}))
const near=(x,y,tol=.001)=>assert.ok(Math.abs(x-y)<tol,'Support '+x+' vs '+y)
const minZ=o=>Math.min(...o.verts.map(p=>p[2]))

export function equipment(m,c,y){
 const {width:w,H,B}=c
 m.group='frame'
 if(c.rail){
   // Static frame and shaft shared by all four rail grips.
   for(const s of both){
     const x=s*575
     m.block([x,y,321],[61,64,562],160,8,.35)
     m.block([x,y,603],[64,69,18],80,6)
     m.block([x,y,41],[74,623,51],157,7,.35)
     for(const j of both)m.block([x,y+269*j,19],[85,94,38],78,6,.35)
     m.rod([s*550,y,H],[s*521,y,H],28,90)
   }
   m.group='bar'
   m.rod([-544,y,H],[544,y,H],16.5,73,'shaft')
 }
 if(c.box){
   m.block([0,5,B/2-9],[575,413,B-18],168,9,.21)
   m.block([0,5,B-10],[585,423,20],90,7,.24)
 }
 if(c.blocks)for(const s of both){
   m.block([s*w,y+65,H/2-7],[203,312,H-14],158,12,.27)
   m.block([s*w,y+65,H-9],[209,317,18],85,6,.28)
 }
 if(c.bench){
   // Technogym PG04 reference in machine-types.html. Split pads set flat.
   // Place both hands on the longer back pad, clear of the seat joint.
   const C=y+95
   m.block([0,C,H-32],[868,309,64],94,15,.24)
   m.block([636,C,H-32],[356,309,64],94,15,.27)
   m.block([0,C,H-77],[850,161,32],117,6)
   m.block([636,C,H-77],[331,208,32],117,6)
   m.rod([446,C-120,H-79],[446,C+120,H-79],27,182)
   m.block([131,C,203],[1220,71,77],140,8,.24)
   m.block([453,C,70],[601,70,72],139,7)
   m.block([731,C,196],[70,71,272],146,8)
   m.block([-447,C,143],[62,70,194],146,7)
   m.tube([[367,C,75],[302,C,208]],[32,35],142,Y,.3)
   for(const s of both){
     m.block([176,C+66*s,201],[87,43,275],125,10,.26)
     m.rod([176,C+85*s,93],[176,C+93*s,93],17,183)
     m.rod([176,C+80*s,302],[176,C+128*s,302],12,177)
     for(const [x,length] of [[-447,510],[731,363]]){
       if(s===1)m.block([x,C,71],[85,length,72],143,7,.25)
       m.block([x,C+(length/2-26)*s,21],[84,52,42],72,6)
     }
   }
   m.tube([[757,C,124],[808,C,124],[821,C,140],[821,C,250],[808,C,265],[757,C,265]],12,78,Y)
 }
 if(c.plank)m.block([0,985,-6],[760,2200,12],211,5,.16)
}

// Solve the wrist at fixed height. The 67 mm distal landmark is on the loaded heel
// of the hand. The rest of the hand opens flat beyond it, unlike a bar wrap.
function flatArm(b,s,c,y){
 const {width:w,H=0,flare=.63}=c
 const W=[s*w,y,H+63],S=b.S(s),v=sub(W,S),k=len(v),axis=unit(v)
 const d=(322**2-267**2+k*k)/(2*k)
 const elbow=add(add(S,axis,d),ortho([s*flare,-1,.27],axis),Math.sqrt(322**2-d*d))
 const lateral=w<170?-59:w>350?39:0
 const handAxis=add(mul(forward(0,s*lateral),Math.sqrt(67**2-63**2)),Z,-63)
 const a=swing(b,s,sub(elbow,S),sub(W,elbow),X,1,0,handAxis)
 near(dist(a.wrist,W),0)
 near(a.hand[2],H)
 return a
}
export function openHands(m,arms,c){
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 m.group='hand'
 for(const {s,wrist:w} of arms){
   const H=c.H||0,angle=c.diamond?-17:c.width>365?18:c.width<160?-7:4
   const D=forward(0,s*angle),U=[s*cos(angle),-sin(angle),0]
   const pt=(x,y,z)=>add(add([w[0],w[1],H+z],D,y),U,x)
   const profile=[[-26,14,9],[-18,25,22],[0,31,31],[15,34,29],[38,41,20],[72,43,15],[88,38,12]]
   if(c.plank){profile[2][2]=23;profile[3][2]=21}
   m.skin(spline(profile.map(([y,r,z])=>[...pt(0,y,z),r,z])),U,Z,255,.82)
   const palm=m.meshes.at(-1)
   near(minZ(palm),H)
   for(let j=0;j<4;j++){
     const x=(j-1.5)*21,length=[162,171,166,151][j]
     const path=[[74,11],[93,10],[length-18,9],[length-6,8],[length,3]]
     m.tube(spline(path.map(([y,r])=>[...pt(x*(1+(y-74)*.0019),y,Math.max(8,r)),r])),10,255,U,.88,16,'finger')
   }
   m.tube(spline([[29,-24,16],[47,-39,15],[61,-55,13],[71,-62,10],[74,-65,5]]
     .map(([y,x,r])=>[...pt(x,y,Math.max(9,r)),r])),10,255,Z,.89,16,'finger')
   m.line([pt(-30,32,28),pt(-26,52,25),pt(-22,70,23)],4)
 }
 for(const o of m.meshes.filter(o=>o.group==='hand')){
   for(const p of o.verts){
     p[2]=Math.max(c.H||0,p[2])
     if(c.diamond&&p[0]*o.verts[0][0]<0)p[0]=0
   }
 }
}
function plankArm(b,s){
 const upper=[0,0,-1],fore=[0,Math.sqrt(267**2-13**2),-13]
 return swing(b,s,upper,fore,X,1,0,[0,62,-25])
}
export function scene({cfg:c},t){
 const m=new Model(),{width:w,H=0,B=0,offset=-103,low=185}=c
 const z0=B+205
 const shoulderY=z=>76+Math.sqrt(1417**2-(z-z0)**2)
 const high=c.plank?369:c.rail?H+Math.sqrt(645**2-(w-197)**2-160**2):H+63+Math.sqrt(585**2-(w-197)**2-offset**2)
 const z=c.plank||c.climber?high:high*(1-t)+(H+low)*t
 const y=c.rail?1260:shoulderY(high)+offset
 const legPitch=Math.asin((z-z0)/1417)/rad+(c.climber?5:0)
 const hip=add([0,76,z0],forward(legPitch),869)
 const pitch=Math.asin((z-hip[2])/548)/rad
 const S=s=>add(add(hip,X,s*197),forward(pitch),548)
 const legs=both.map(s=>{
   const drive=c.climber?Math.max(0,s*(1-2*t)):0
   if(drive>0){
     const toe=forward(-90+27*drive),normal=forward(27*drive)
     const tip=[s*94,665*drive,118*sin(180*drive)+137*drive]
     return solveLeg(add(hip,X,s*94),s,{sole:add(tip,toe,-205),normal,toe,kneePole:[s*152,1120,-640]})
   }
   const thigh=forward(-legPitch,180)
   const shin=forward(-legPitch,180)
   const l=freeLeg(add(hip,X,s*94),s,thigh,shin,-90)
   near(dist(l.tip,[s*94,0,B]),0)
   return l
 })
 const b={legs,hip,S,lean:0,reach:0,drop:0}
 const arms=both.map(s=>c.plank?plankArm(b,s):c.rail?reachTo(b,s,[s*w,y,H],X,c.reverse?-1:1,add(S(s),[500*s*c.flare,-500,99]),28):flatArm(b,s,c,y))
 avatar(m,b,arms,t,{head:c.box?-20:-10})
 const transform=p=>add(hip,rotate(sub(p,hip),90-pitch))
 moveMeshes(m,transform,['body'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(transform)
 if(!c.rail)openHands(m,arms,c)
 else for(const a of arms)near(dist(a.hand,[a.s*w,y,H]),0)
 const body=m.meshes.filter(o=>o.group==='body')
 const head=minZ(body[1]),chest=minZ(body[0])
 const shoe=m.meshes.filter(o=>o.group==='shin'&&o.tone===173).map(minZ)
 near(Math.min(...shoe),B)
 assert.ok(head>0&&chest>0,'Torso clearance '+[head,chest])
 if(c.bench||c.rail){
   const edge=c.rail?y-16.5:y-60
   const clearance=Math.min(...body[0].verts.filter(p=>p[1]>=edge).map(p=>p[2]-H))
   assert.ok(clearance>(c.rail?16.5:0),'Support clearance '+clearance)
 }
 if(c.plank){
   const lowers=m.meshes.filter(o=>o.group==='arm'&&o.verts.length===1312)
   assert.equal(lowers.length,2)
   for(const o of lowers){
     for(const p of o.verts)p[2]=Math.max(p[2],0)
     near(minZ(o),0)
   }
 }
 if(c.blocks&&t===1)assert.ok(chest<H-10,'Deficit depth')
 if(c.blocks||c.bench)for(const o of m.meshes.filter(o=>o.group==='hand'))for(const [x,g] of o.verts){
   assert.ok(c.blocks?Math.abs(Math.abs(x)-w)<100&&Math.abs(g-y-65)<155:Math.abs(x)<430&&Math.abs(g-y-95)<154,'Palm outside support')
 }
 if(c.diamond)for(const o of m.meshes.filter(o=>o.group==='hand'&&o.tag==='finger').filter((_,i)=>[0,4].includes(i%5))){
   near(Math.min(...o.verts.map(p=>Math.abs(p[0]))),0,.1)
 }
 const floor=Math.min(...m.meshes.map(minZ))
 assert.ok(floor>-.5,'Floor penetration '+floor)
 equipment(m,c,y)
 m.audit={hands:arms.map(a=>a.hand),wrists:arms.map(a=>a.wrist),elbows:arms.map(a=>a.elbow),shoe,head,chest,floor,pitch}
 return m
}

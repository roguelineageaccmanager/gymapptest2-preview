// Local MB82 station from the frozen library. All adjustments live here.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,sub,mul} from '../../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,blend,reachTo,rest,rotate,moveMeshes} from '../../library/athlete.mjs'
import {bench,box,checkIron} from '../../library/iron.mjs'
import {support} from '../../library/press.mjs'
import {sleeve} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {sleeve as wheel} from '../rows/wheel.mjs'
const sets=[
 ['smith machine bench press',{bench:true}],['smith machine close grip bench press',{bench:true,grip:372}],
 ['smith machine decline press',{bench:true,angle:-16}],['smith machine incline bench press',{bench:true,angle:30}],
 ['smith incline shoulder raise',{bench:true,angle:30,shrug:true,grip:550}],['jm press',{bench:true,jm:true,grip:392}],
 ['smith machine shoulder press',{seated:true,grip:719}],
 ['smith machine squat',{squat:true,lean:20,offset:170}],['chair squat',{squat:true,lean:3,offset:457}],
 ['smith machine hack squat',{squat:true,lean:-10,offset:519}],
 ['smith machine calf raise',{squat:true,calf:true}],['smith machine reverse calf raises',{squat:true,calf:true,toes:true}],
 ['smith single leg split squat',{squat:true,split:true,lean:11}],['smith machine pistol squat',{squat:true,pistol:true,lean:12}],
 ['lunge sprint',{squat:true,lunge:true,lean:9}],
 ['smith machine behind the back shrug',{shrug:true}],['smith machine upright row',{upright:true}],
 ['smith machine one arm upright row',{upright:true,single:true}],['smith machine bent over row',{row:true}],
 ['smith machine stiff legged deadlift',{stiff:true}],
 ['smith machine hang power clean',{clean:true}],['smith machine hip raise',{lift:true}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg}))
function frame(m,h,stop){
 m.group='support'
 const at=(s,y,z)=>[s*650,y,z]
 for(const s of both){
   const p=(y,z)=>at(s,y,z)
   m.rod(p(-1017,56),p(351,56),41,152)
   for(const y of [-997,311])m.rod(p(y,0),p(y,32),53,71)
   m.tube([p(-997,56),p(-795,1880),p(-780,1978),p(-747,2050),p(-690,2110),p(-609,2158),p(-489,2178),p(55,2178)],42,138,X,.79)
   m.rod(p(50,2178),p(62,2178),43,87)
   m.block(p(-231,1110),[130,168,2114],119,32,.45)
   m.block(p(-138,1107),[87,33,2034],85,13,.44)
   // Inner return on the fixed rack channel, clear of the moving shaft.
   const rim=z=>[s*578,-158,z]
   m.rod(rim(94),rim(454),16,139)
   m.group='brace'
   m.rod(rim(454),rim(696),16,139,'grip')
   m.group='support'
   m.rod(rim(696),rim(2121),16,139)
   m.rod(p(0,59),p(0,2157),17,202)
   for(const z of [113,2102])m.rod(p(0,z-42),p(0,z+42),31,86)
   for(let j=0;j<20;j++){
     const a=p(-118,218+j*94)
     m.rod(add(a,X,-49),add(a,X,49),12,196)
   }
   for(const z of [478,968,1458]){
     const y=-997+(z-56)*202/1824
     sleeve(m,d=>[s*d,y,z],649,935,'storage')
   }
   m.block(p(-58,stop),[89,168,71],136,11)
   m.rod(p(0,stop-35),p(0,stop+63),41,85)
   m.rod(p(0,stop+61),p(0,stop+76),45,163)
   m.group='moving'
   m.rod(p(0,h-106),p(0,h+106),37,87,'slider')
   for(const a of [-1,1])m.rod(p(0,h+a*76),p(0,h+a*100),39,150)
   m.block(p(-4,h),[106,97,76],131,16)
   const hook=p(-65,h+68)
   m.tube([p(0,h+4),hook,p(-84,h+57)],16,183,X,.64)
   wheel(m,[s*737,0,h],mul(X,s),Y,309,Math.PI/2,'plate')
   m.rod([s*811,0,h],[s*836,0,h],36,98,'collar')
   m.rod([s*829,0,h],[s*838,0,h],36,170,'collar')
   m.group='support'
 }
 for(const [y,z] of [[-982,65],[-793,1895],[0,2175]])m.rod(at(-1,y,z),at(1,y,z),35,140)
 m.group='bar'
 m.rod(at(-1,0,h),at(1,0,h),15,166,'grip')
}
function squatting(m,c,t){
 const lean=(c.lean||0)*t
 const rack=rotate([0,-102,579],lean)
 const dy=-rack[1]
 const forward=c.offset||(c.pistol?309:c.split?328:c.lunge?343:106)
 const heelBase=c.calf?124:0
 const ang=c.calf?c.toes?blend(7,-18,t):blend(-7,23,t):0
 const ledge=c.toes?-36:151
 const edge=ledge+(ang>0?24:-24)
 const z=heelBase+edge*sin(ang)/cos(ang)
 const tall=76+Math.sqrt(858**2-(forward-102)**2)
 const height=c.calf?z+tall+76*(cos(ang)-1):blend(c.split?845:c.lunge?804:tall,c.pistol?463:c.lunge?537:c.split?561:511,t)
 const foot=s=>{
   let sole=[s*157,forward,z],a=ang,pole=[s*239,forward+398,564]
   if(s<0&&c.pistol){
     a=-45-32*t
     const footZ=blend(266,352,t)
     const forwardReach=Math.sqrt(855**2-72**2-(height-footZ-76*cos(a))**2)
     sole=[-166,dy+forwardReach-76*sin(a),footZ]
     pole=[-171,625,1018]
   }
   if(s<0&&(c.split||c.lunge)){
     a=c.split?125:blend(47,68,t)
     sole=[-128,(c.split?-885:-566)+205*(1-cos(a)),(c.split?421:0)+205*sin(a)]
     pole=[-169,237,86]
   }
   return {sole,normal:[0,sin(a),cos(a)],toe:[a?0:s*.08,cos(a),-sin(a)],kneePole:pole}
 }
 if(c.calf){
   m.block([0,forward+ledge,57],[514,48,114],86,8)
   m.block([0,forward+ledge,119],[514,48,10],72,2)
   for(const y of [ledge-24,ledge+24])assert.ok(z-y*sin(ang)/cos(ang)>=heelBase-.001)
   assert.ok(edge/cos(ang)>=-69&&edge/cos(ang)<=205)
 }
 if(c.split){
   box(m,[0,-680,367],[698,280,80],0,83,21)
   for(const s of both)m.block([s*262,-680,164],[60,226,328],144)
 }
 const b=stance({hip:[0,dy,height],lean,foot})
 if(c.split||c.lunge){
   const q=b.legs[0].tip
   assert.ok(Math.abs(q[2]-(c.split?421:0))<.001)
   if(c.split)assert.ok(Math.abs(q[1]+680)<=140)
 }
 const hand=[0,0,height+rack[2]]
 const arms=both.map(s=>reachTo(b,s,add(hand,X,s*403),X,1,add(b.S(s),[s*298,-243,-468]),29))
 return {b,arms,h:hand[2],stop:c.calf?1226:688}
}
function pressing(m,c,t){
 const tilt=c.angle||0,lean=tilt-90,decl=tilt<0,z=decl?828:tilt?553:565
 const b=stance({hip:[0,0,z],lean,drop:c.shrug?16-64*t:0,foot:s=>({sole:decl?[s*168,456,z-269]:[s*248,355,0],toe:Y,kneePole:[s*271,400,1371]})})
 support(m,{angle:tilt},b)
 const gap=c.jm?-12:tilt?44:107
 const x=(c.grip||677)*.5
 const high=Math.sqrt(641**2-gap**2-(x-197)**2)
 const h=b.S(1)[2]+(c.shrug?high:blend(high,c.jm?206:tilt>0?95:158/cos(tilt),t))
 const y=b.S(1)[1]+gap
 const arms=both.map(s=>reachTo(b,s,[s*x,y,h],X,1,add(b.S(s),[s*(c.grip?248:551),c.grip?481:259,-124]),24))
 return {b,arms,h,y,stop:b.S(1)[2]-107-(c.shrug?64*t:0)}
}
function pulls(m,c,t){
 const lean=c.row?67:c.stiff?79*t:c.clean?43*(1-t):c.seated?-5:0
 const dy=c.row?-310:c.stiff?-192*t:c.clean?-307*(1-t):c.seated?-426:0
 const b=stance({dy,lean,height:c.row?813:c.stiff?blend(935,897,t):c.clean?blend(752,884,t):c.seated?572:934,
   x:151,reach:c.clean?108*t+42*t**18:0,drop:c.shrug?22-81*t:0})
 if(c.seated)bench(m,b.hip,lean,true,815)
 let y=0,h=0
 const arms=both.map(s=>{
   if(c.single&&s<0)return rest(b,s)
   const S=b.S(s)
   const x=c.seated?353:c.shrug?292:c.upright?c.single?351:190:c.clean?359:278
   y=c.shrug?-166:c.seated?-292:c.row?139:c.upright?223:c.clean?214:161
   const down=Math.sqrt(647**2-(x-197)**2-(y-S[1])**2)
   h=S[2]+(c.seated?blend(581,85,t):c.clean?blend(-down,82,t)-12*t**10:c.upright?blend(-down,c.single?-183:-81,t):c.row?blend(-down,-178,t):-down)
   // Keep the elbows behind the shaft on the pull, then roll them under it
   // with continuous poles. The catch and sprint are illustrative key poses.
   const pole=add(S,c.upright?[s*610,88,-12]:c.seated?[s*477,221,-381]:c.clean?[s*200,-295+760*t**4,35-270*t**3]:[s*228,-432,c.row?147:-131])
   return reachTo(b,s,[s*x,y,h],X,1,pole,32)
 })
 return {b,arms,h,y,stop:c.shrug?591:c.seated?754:c.upright?528:192}
}
function lift(m,t){
 const h=1505+t*106
 const b=stance({hip:[0,0,562+111*t],lean:-90-13.5*t,foot:s=>({sole:[s*131,32,h-15],normal:[0,0,-1],toe:Y,kneePole:[s*158,658,1223]})})
 support(m,{}, {hip:[0,0,565],lean:-90})
 const arms=both.map(s=>reachTo(b,s,[s*578,-126,575],Z,s,[s*561,-528,256],28))
 return {b,arms,h,y:32,stop:1165}
}
export function scene({cfg:c},t){
 const m=new Model()
 const {b,arms,h,y=0,stop}=c.squat?squatting(m,c,t):c.bench?pressing(m,c,t):c.lift?lift(m,t):pulls(m,c,t)
 avatar(m,b,arms,t,{head:c.bench?-7:c.lift?0:-b.lean*.32})
 shoes(m,m.pose)
 const transform=([x,v,z])=>c.shrug&&!c.bench?[-x,y-v,z]:[x,v-y,z]
 moveMeshes(m,transform)
 // Distances to visible surfaces also catch penetration that joint tests miss.
 const vertices=group=>m.meshes.filter(o=>o.group===group).flatMap(o=>o.verts)
 if(c.split){
   const gaps=vertices('shin').filter(([x])=>x<0).map(([,v,z])=>Math.max(z-407,327-z,v+540,-820-v))
   const min=Math.min(...gaps)
   assert.ok(min>=-1&&min<=1,'Rear foot and bench '+min)
 }
 if(c.lift){
   const gap=Math.min(...vertices('body').map(p=>p[2]))-447
   assert.ok(gap>=-3&&gap<=2,'Back contact '+gap)
 }
 if(c.angle>0&&!c.shrug){
   const gap=Math.min(...vertices('body').filter(p=>Math.abs(p[0])<190).map(([,v,z])=>Math.hypot(v,z-h)))-15
   assert.ok(gap>=-2&&(t<1||gap<16),'Chest clearance '+gap)
 }
 frame(m,h,stop)
 assert.ok(h>stop+175&&h<1983,'slide travel '+h+' stop '+stop)
 assert.equal(m.meshes.filter(o=>o.tag==='slider').length,2)
 if(!c.lift){
   for(const a of arms)if(!c.single||a.s===1){
     assert.ok(Math.abs(a.hand[1]-y)<.001&&Math.abs(a.hand[2]-h)<.001)
   }
 }else for(const l of b.legs)assert.equal(l.sole[2],h-15)
 // Test fingertips and rails in the same frame as the exported geometry.
 const direction=p=>sub(transform(p),transform([0,0,0]))
 const inWorld=(part,points,vectors)=>({...part,...Object.fromEntries(points.map(k=>[k,transform(part[k])])),...Object.fromEntries(vectors.map(k=>[k,direction(part[k])]))})
 m.pose={...m.pose,hip:transform(b.hip),arms:arms.map(a=>inWorld(a,['S','elbow','wrist','hand'],['direction','rail'])),legs:b.legs.map(l=>inWorld(l,['hip','knee','ankle','heel','sole','tip'],['normal','toe']))}
 checkIron(m,c.single?[1]:both)
 m.audit={shaftHeight:h,stopHeight:stop}
 return m
}

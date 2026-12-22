// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {open,send,reach,near,level} from './agent3-flexarms.mjs'
export const entries=[
 {"id":"ankle circles","k":1,"view":{"yaw":134,"elevation":12},"support":"Left hand on a fixed upright. Right shoe free as the ankle describes a small circle."},
 {"id":"calf stretch elbows against wall","k":4,"view":{"yaw":61,"elevation":8},"support":"Both forearms meet the wall. Heels remain on the floor under a forward lean."},
 {"id":"calf stretch hands against wall","k":5,"view":{"yaw":68,"elevation":10},"support":"Both palms brace against the wall. Rear heel stays grounded as the front knee bends."},
 {"id":"front leg raises","k":16,"view":{"yaw":126,"elevation":9},"support":"The left hand holds a fixed support. Right leg swings past the standing foot."},
 {"id":"one arm against wall","k":32,"view":{"yaw":207,"elevation":11},"support":"One bent arm against the wall. The feet stay planted as the torso inclines toward the support."},
 {"id":"single leg calf raise","k":55,"view":{"yaw":119,"elevation":10},"support":"The left hand steadies the torso. Right forefoot stays on the step as the heel lifts."},
 {"id":"standing elevated quad stretch","k":58,"view":{"yaw":119,"elevation":9},"support":"Left foot remains planted. The right toes rest on the flat bench behind the standing leg."},
 {"id":"standing gastrocnemius calf stretch","k":59,"view":{"yaw":116,"elevation":10},"support":"Right heel rests on a step. Left knee bends as the right hand reaches the raised toe."},
 {"id":"standing hip circles","k":61,"view":{"yaw":145,"elevation":12},"support":"Left hand supports the torso on a vertical grip. Bent right knee sweeps outward."},
 {"id":"standing hip flexors","k":62,"view":{"yaw":113,"elevation":8},"support":"Front foot flat and rear forefoot stays planted while the hips advance."},
 {"id":"standing soleus and achilles stretch","k":65,"view":{"yaw":111,"elevation":7},"support":"Staggered feet. Both heels remain planted as the knees bend."},
 {"id":"tibialis raise","k":70,"view":{"yaw":124,"elevation":11},"support":"Shoulder blades against the wall. Both heels pivot in place as the toes rise."}
]

import {waist} from './agent3-flextrunk.mjs'
import {equipment} from './agent3-pressups.mjs'
import {solveLeg} from '../character/articulated.mjs'
const foot=(x,y,z=0,a=0)=>({sole:[x,y,z],toe:forward(a),normal:forward(a+90),kneePole:[x,400,850]})
const stand=(hip,lean,feet)=>stance({hip,lean,foot:s=>feet[s<0?0:1]})
// Section of the PG10 upright with contrast indexing strip and low brace, as in the band family.
function post(m,p){
 const [x,y,z]=p
 m.group='frame'
 const q=(dy,h)=>[x,y+dy,h]
 m.block(q(103,756),[72,76,1512],133,7,.35)
 m.block(q(103,1514),[75,82,16],85,5)
 m.block(q(151,38),[92,561,62],145,8,.35)
 for(const d of [-81,376])m.block(q(d,13),[95,105,26],78,6,.41)
 m.tube([q(99,262),q(325,62)],[29,34],139,X,.4)
 m.block([x+37,y+103,728],[7,62,848],204,2)
 for(let h=355;h<1120;h+=74)m.block([x+42,y+102,h],[6,24,34],82,2)
 for(const d of [-142,142])m.rod(q(0,z+d),q(72,z+d),17,131)
 m.group='bar'
 m.rod(q(0,z-146),q(0,z+146),16.5,79)
}
const pad=(m,y,h=1800,w=745)=>{m.group='frame';m.block([0,y,h/2],[w,23,h],206,7,.3)}
const minima=(m,g,j=2)=>Math.min(...m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts.map(p=>p[j])))
function rack(m,k,t){
 const calf=k===55
 const lift=calf?104:0,a=calf?25*t:0,dx=calf?1:-1
 const foot0=foot(dx*109,186*(1-cos(a)),lift+186*sin(a),-a)
 const pivot=add(foot0.sole,foot0.toe,186)
 near(pivot[2],lift)
 const h=[-dx*35,foot0.sole[1]+76*sin(a),foot0.sole[2]+76*cos(a)+854]
 const b=stand(h,0,[foot(-109,0,lift+186*sin(a)),foot(109,0,lift+186*sin(a))])
 const p=[-465,269,calf?1210:1182]
 post(m,p)
 if(calf){m.group='frame';m.block([102,170,47],[351,218,94],157,9,.34);m.block([102,170,95],[363,224,18],89,6)}
 b.legs[calf?1:0]=solveLeg(add(h,X,dx*94),dx,foot0)
 const q=add(h,X,-dx*94),th=k===61?90+6*sin(180*t):k===16?-26+113*t:k===1?32:8
 const turn=k===61?4+69*t:0
 const sh=k===61?3:k===16?th-6:k===1?-32:-54
 const pitch=k===1?13*cos(t*180):k===16?Math.max(-8,th-10):k===61?-26:-72
 const path=a=>k===16?add(arc(a),X,.13+.24*cos(a)):arc(a,turn)
 const leg=freeLeg(q,-dx,path(th),path(sh),pitch,k===1?29*sin(180*t):turn)
 b.legs[calf?0:1]=leg
 const arms=[reachTo(b,-1,p,Z,-1,add(b.S(-1),[-214,52,-391]),30),waist(b,1)]
 send(m,b,arms,t,{ground:false,hands:false,audit:{pivot,grip:p}})
 near(dist(arms[0].hand,p),0)
 const gap=Math.min(leg.tip[2],leg.heel[2])
 assert.ok(gap>0,'free foot height '+gap)
 m.audit.gap=gap
 return m
}
function wall(m,k,t){
 if(k===70){
   const angle=26*t
   const F=s=>foot(s*126,69*(cos(angle)-1),69*sin(angle),angle)
   const b=stance({hip:[0,-305,873],lean:-13,foot:F})
   send(m,b,both.map(s=>rest(b,s)),t,{ground:false})
   const wallY=minima(m,'body',1)
   pad(m,wallY-11.5,1570,632)
   for(const l of b.legs){near(l.heel[2],0);near(l.heel[1],-69)}
   m.audit.wallY=wallY
   return m
 }
 if(k===32){
   const b=stance({shift:79*t,height:916})
   const mX=471
   m.group='frame';m.block([mX+12,181,904],[24,623,1808],208,8,.32)
   const S=b.S(1),y=141+t*64,x=mX-43
   const z=S[2]-Math.sqrt(322**2-(x-S[0])**2-y**2)
   const arms=[waist(b,-1),swing(b,1,sub([x,y,z],S),[0,0,1],Y,1)]
   send(m,b,arms,t,{audit:{wallX:mX}})
   near(arms[1].elbow[0]+43,mX)
   return m
 }
 const fore=k===4
 const dy=(fore?179:148)+72*t,lean=fore?13+5*t:13+7*t
 const step=fore?0:276
 const b=stand([0,dy,76+Math.sqrt(862**2-dy**2)],lean,[foot(-137,step),foot(137,0)])
 const wallY=fore?653:826
 pad(m,wallY+11.5)
 const arms=both.map(s=>{
   const S=b.S(s)
   if(fore){
     const y=wallY-45
     const e=[s*220,y,S[2]-Math.sqrt(322**2-(y-S[1])**2-23**2)]
     return swing(b,s,sub(e,S),[0,14,266.6],X,1)
   }
   const w=[s*245,wallY-23,1444],d=dist(S,w),axis=unit(sub(w,S)),h=(d*d+322**2-267**2)/(2*d)
   const elbow=add(add(S,axis,h),ortho([s*.88,0,-1],axis),Math.sqrt(322**2-h**2))
   return swing(b,s,sub(elbow,S),sub(w,elbow),X,1)
 })
 send(m,b,arms,t,{head:-lean,hands:false,audit:{wallY}})
 for(const a of arms){
   if(fore)near(a.elbow[1]+45,wallY)
   else near(a.wrist[1]+23,wallY)
 }
 open(m,arms.map(a=>({...a,direction:Z,rail:X,palm:1})))
 for(const o of m.meshes)if(o.group==='hand')for(const p of o.verts){
   p[1]=Math.min(wallY,p[1]+(wallY-(fore?wallY-31:wallY-23)-6)*Math.min(1,Math.max(0,(p[2]-arms[0].wrist[2])/60)))
 }
 return m
}
export function scene({k},t){
 const m=new Model()
 if([1,16,55,61].includes(k))return rack(m,k,t)
 if([4,5,32,70].includes(k))return wall(m,k,t)
 if(k===58){
   equipment(m,{bench:true,H:420},-677)
   const b=stand([0,32*t,921-26*t],3+4*t,[foot(-119,0),foot(118,-544,625,-90)])
   near(b.legs[1].tip[2],420)
   near(b.legs[0].sole[2],0)
   return send(m,b,both.map(s=>waist(b,s)),t,{ground:false,audit:{benchToe:b.legs[1].tip}})
 }
 if(k===59){
   m.group='frame'
   m.block([98,712,119],[339,302,238],152,10,.38)
   m.block([98,712,239],[348,312,18],88,5)
   const F=foot(117,696+69*cos(61),248+69*sin(61),61)
   const z=F.sole[2]+76*cos(61)+Math.sqrt(865**2-(F.sole[1]-76*sin(61))**2)
   const b=stand([0,0,z],49+24*t,[foot(-121,-88),F])
   near(b.legs[1].heel[2],248)
   const h=add(b.legs[1].tip,[0,-52,0])
   const arms=[reach(b,-1,add(b.legs[0].knee,[-38,69,219]),add(b.S(-1),[-227,-97,-355]),Y,1),
     reach(b,1,add(h,[0,-122*(1-t),330*(1-t)]),add(b.S(1),[255,-52,-341]),X,1)]
   return send(m,b,arms,t,{ground:false,audit:{heel:b.legs[1].heel}})
 }
 const a=k===62?21+13*t:0,step=k===62?327:208
 const F=foot(114,-step+171*(1-cos(a)),171*sin(a),-a)
 const b=stand([0,56*t,(k===62?857:884)-92*t],3,[foot(-114,step),F])
 near(b.legs[0].sole[2],0)
 near(add(F.sole,F.toe,171)[2],0)
 return send(m,b,both.map(s=>waist(b,s)),t,{ground:false,audit:{rear:F.sole}})
}

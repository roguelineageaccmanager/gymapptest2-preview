// Equipment-specific athletic drills. Outdoor Cycling uses an outdoor diamond
// frame and fixed contact points rather than an indoor exercise machine.
import {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg,draw,body,foot,legs,spec,clamp,from,ease,axis,sagittal,armDrive,lateral,airLeg} from './agent3-jump-motion.mjs'
import {openHands} from './agent3-pressups.mjs'
import {plyo,clearance} from './agent3-jump-step.mjs'
export const entries=[
 spec('balance board',145,15,'Both soles on the board. Arms extend sideways for balance.',{kind:'balance'}),
 spec('burpee',119,11,'Palms and toes support the plank. Gather the feet under the hips and jump upward.',{kind:'up'}),
 spec('burpee box jump over',62,11,'Palms and toes at the bottom of the burpee. Land with both soles on the box before descending.',{kind:'box'}),
 spec('burpee broad jump',107,10,'Rise from both palms and toes, load the legs and jump forward.',{kind:'broad'}),
 spec('jump rope',162,9,'The rope leaves both grips and clears the toes during the jump.',{kind:'rope'},1.11),
 spec('outdoor cycling',109,11,'Both grips on the handlebar. Feet on opposite pedals. Pelvis supported by the saddle.',{kind:'bike'})
]
function board(m,t){
 const z=155
 m.group='frame'
 m.oval([0,24,63],[135,135,63],94)
 m.rod([0,24,113],[0,24,z-8],356,114)
 m.rod([0,24,z-8],[0,24,z],350,73)
 const b=stance({base:z,x:195,lean:11,height:1037,dy:-73})
 const arms=both.map(s=>lateral(b,s,blend(12,89,t)))
 draw(m,b,arms,t,{extra:{deckTop:z}})
 for(const leg of b.legs)assert.ok(leg.tip[2]===z&&Math.hypot(leg.tip[0],leg.tip[1]-24)<346)
 return m
}
function rope(m,t){
 const lift=115*(1-t),b=body([0,0,928+lift],4)
 legs(b,s=>foot(s*97,0,lift,-15*(1-t),5*s))
 const arms=both.map(s=>swing(b,s,axis(2,s*25),axis(51,s*24),X,1))
 draw(m,b,arms,t,{hands:false})
 m.group='bar'
 const ends=arms.map(a=>{
   const axis=mul(a.rail,a.s)
   m.rod(add(a.hand,axis,-69),add(a.hand,axis,92),16.5,102)
   m.rod(add(a.hand,axis,79),add(a.hand,axis,103),20,73)
   return add(a.hand,axis,103)
 })
 const centre=mix(...ends,.5)
 const rho=centre[2]-32
 const points=Array.from({length:49},(_,j)=>{
   const a=j*180/48
   return add(add(centre,X,ends[0][0]*cos(a)),arc(180*t),rho*sin(a))
 })
 m.group='cable'
 m.tube(points,8,72,X,1,16,'rope')
 const slack=Math.min(...points.map(p=>p[2]))-8
 assert.ok(slack>0&&dist(points[0],ends[0])<.001&&dist(points.at(-1),ends[1])<.001)
 m.audit.endpoints=ends
 m.audit.bottom=slack
 return m
}
function bike(m,t){
 const axle=[0,0,292],rear=[0,-471,341],front=[0,651,341]
 m.group='frame'
 for(const wheel of [rear,front]){
   const at=(r,a)=>add(wheel,arc(a),r)
   m.tube(Array.from({length:61},(_,j)=>at(317,j*6)),24,81,X,1,24)
   m.tube(Array.from({length:61},(_,j)=>at(291,j*6)),8,157,X,1,16)
   m.rod(add(wheel,X,-62),add(wheel,X,62),26,116)
   for(let j=0;j<14;j++)m.rod(wheel,at(293,j*360/14+180*t),4,121)
 }
 const seat=[0,-262,929],stem=[0,491,840],head=[0,545,659],bars=[0,604,986],clamp=[0,-121,789]
 for(const [a,b,r] of [[axle,head,33],[stem,head,30],[clamp,stem,26],[axle,clamp,27],[clamp,seat,19],[stem,bars,20]]){
   m.rod(a,b,r,130)
   m.oval(a,[r,r,r],130)
 }
 for(const s of both){
   m.rod(add(front,X,s*47),head,22,121)
   m.rod(add(rear,X,s*45),clamp,14,145)
   m.rod(add(rear,X,s*45),axle,15,145)
 }
 m.oval(seat,[69,67,33],75)
 m.rod(add(bars,X,-274),add(bars,X,274),15,128)
 for(const s of both)m.rod(add(bars,X,s*172),add(bars,X,s*283),18,78)
 m.rod(add(axle,X,31),add(axle,X,60),98,94)
 m.rod(add(axle,X,61),add(axle,X,66),72,147)
 for(const j of both)m.rod(add(add(rear,X,41),Z,j*42),add(add(axle,X,53),Z,j*90),6,76)
 const b=body([0,-153,1054],44)
 const pedals=[]
 b.legs=both.map(s=>{
   const p=add(add(axle,X,s*119),arc(12+180*t),s*170)
   m.rod(add(axle,X,s*71),add(p,X,-s*48),15,96)
   m.block(p,[131,98,22],81,6,.35)
   pedals.push(p)
   const f=foot(s*119,p[1]-82,p[2]+11,0,0)
   return solveLeg(add(b.hip,X,s*94),s,f)
 })
 const arms=both.map(s=>reachTo(b,s,add(bars,X,226*s),X,1,add(b.S(s),[s*214,-413,-343])))
 draw(m,b,arms,t,{hands:false,extra:{pedals,seat}})
 for(const [i,l] of b.legs.entries())assert.ok(dist(add(l.sole,[0,82,-11]),pedals[i])<.001)
 let gap=1000
 for(const o of m.meshes)if(o.group==='shorts')for(const [x,y,z] of o.verts){
   const f=(x/69)**2+((y+262)/67)**2
   if(f<1)gap=Math.min(gap,z-929-33*Math.sqrt(1-f))
 }
 m.audit.seatGap=gap
 return m
}
function burpee(m,k,t){
 const box=k==='box',up=k==='up'
 const plank=from(t,0,.19),tuck=from(t,.19,.42),rise=from(t,.42,.68),jump=from(t,.68,1)
 const d=up?0:box?856:808
 const c=ease(jump)
 const endY=1107+d*c
 const shoulderZ=up?621:blend(238,621,plank)
 const h=blend(205+(shoulderZ-205)*869/1417,502,tuck)
 const hipY=blend(76+Math.sqrt(869**2-(h-205)**2),924,tuck)
 const angle=Math.acos((shoulderZ-h)/548)*180/Math.PI
 const lean=blend(angle,25,rise)+jump*(up?-25:box?-6:4)
 const hip=[0,blend(hipY,1089,rise)+d*c-(box?107:0)*jump,blend(h,929,rise)+(box?394*jump+127*sin(180*jump):up?310*jump*(2-jump):212*jump*(2-jump))]
 const b=body(hip,lean)
 if(jump&&!box){
   b.legs=both.map(s=>airLeg(b,s,blend(9,up?2:23,jump),blend(-10,up?-2:1,jump),-33*jump,4))
 }else{
   const z=box?500*ease(from(jump,0,.62))+190*sin(180*jump):0
   legs(b,s=>{
     const x=blend(94,159,tuck)*s
     const f=foot(x,endY*ease(tuck),z+108*sin(180*tuck),-90*(1-tuck),6*tuck*s)
     f.kneePole=[x,1310,-610+1510*ease(tuck)]
     return f
   })
 }
 const arms=both.map(s=>{
   if(t<=.42){
     const W=[s*282,1405,63],S=b.S(s),v=sub(W,S),k=dist(W,S),axis=unit(v)
     const d=(322**2-267**2+k*k)/(2*k)
     const elbow=add(add(S,axis,d),ortho([s*.72,-1,.27],axis),Math.sqrt(322**2-d*d))
     const a=swing(b,s,sub(elbow,S),sub(W,elbow),X,1,0,[0,Math.sqrt(67**2-63**2),-63])
     assert.ok(dist(a.wrist,W)<.01,'wrist unreachable '+k)
     return a
   }
   const u=from(t,.42,1)
   return sagittal(b,s,blend(31,up?155:78,u),blend(43,up?171:94,u),14,3)
 })
 draw(m,b,arms,t,{hands:t>.42,head:-lean*.22})
 if(t<=.42)openHands(m,arms,{width:282})
 if(box){
   const deck=plyo(m,0,2024)
   m.audit.minimumBoxGap=clearance(m,[deck])
 }
 return m
}
export function scene({kind:k},t){
 const m=new Model()
 if(k==='balance')return board(m,t)
 if(k==='rope')return rope(m,t)
 if(k==='bike')return bike(m,t)
 return burpee(m,k,t)
}

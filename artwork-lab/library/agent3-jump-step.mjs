// Floor, step and jump phases. Unbranded Technogym A0001693 box, PG04 bench.
// Positive Y forward. The lower training blocks use the same simplified padding.
import {assert,Model,add,X,Y,Z,blend,both,from,ease,sin,cos,mix,body,foot,legs,armDrive,airLeg,sagittal,draw,spec} from './agent3-jump-motion.mjs'
import {equipment} from './agent3-pressups.mjs'
export const entries=[
 spec('bench jump',112,10,'Two-foot jump over a flat bench. The tucked feet clear the near edge.',{kind:'bench'}),
 spec('bench sprint',115,9,'Push off the box with the right shoe. Drive the left knee and prepare to switch.',{kind:'sprint'}),
 spec('box jump',125,13,'Two-foot launch onto a padded box with both soles on top at landing.',{kind:'front',H:500,D:790}),
 spec('box skip',110,14,'One leg drives off the first box while the other knee lifts toward the next box.',{kind:'skip'}),
 spec('front box jump',106,10,'Load both legs on the floor and land on the 60 cm face with both knees bent.',{kind:'front',H:600,D:814}),
 spec('lateral box jump',173,10,'Take off with both feet to the right, land centrally on the short box.',{kind:'side',H:340,D:780}),
 spec('quick leap',120,12,'The first landing is on both flat feet. Knees remain flexed before the rebound.',{kind:'front',H:360,D:756}),
 spec('repeated box jump',65,14,'Face the box and land with both soles supported before the next jump.',{kind:'front',H:500,D:865}),
 spec('side to side box shuffle',165,13,'Left shoe on the box, then right shoe on the box. Outside shoe lands on the floor.',{kind:'shuffle'},1.34),
 spec('single leg push off',121,8,'Right shoe on the leading edge. Extend the working leg to drive upward. Return to the same foot.',{kind:'push'}),
 spec('single leg stride jump',198,9,'Left shoe on the box. Drive the outside knee upward as both feet leave the ground.',{kind:'stride'}),
 spec('stride jump crossover',208,10,'Left shoe on the box. Lift the free knee and travel across toward the opposite side.',{kind:'crossover'})
]
export function plyo(m,x,y,h=500,w=750,d=h===600?500:600){
 m.group='frame'
 m.block([x,y,h/2],[w,d,h],122,22,.20,'padded-box')
 for(const z of [21,h-21])m.block([x,y,z],[w+1,d+1,14],99,6,.19)
 return [x,y,h,w,d]
}
export function clearance(m,boxes){
 let gap=Infinity
 for(const [x,y,h,w,d] of boxes)
   for(const o of m.meshes)if(['shin','leg'].includes(o.group))for(const [a,b,z] of o.verts)
     gap=Math.min(gap,Math.max(Math.abs(a-x)-w/2,Math.abs(b-y)-d/2,z-h))
 assert.ok(gap>=-.001,'leg enters block '+gap)
 return gap
}
function jump(m,{kind:k,D,H},t,boxes){
 const bench=k==='bench',side=k==='side'
 if(bench){
   D=743;H=420
   equipment(m,{bench:true,H},D-95)
   boxes.push([115,D,H,1400,309])
 }else boxes.push(plyo(m,side?D:0,side?55:D,H,side?600:750,side?520:H===600?500:600))
 const v=from(t,0,.24),u=from(t,.24,1),p=ease(u),rise=sin(180*u)
 const z=bench?780*u*(2-u):H*ease(from(u,0,.64))+(side?257:222)*rise
 const h=bench?blend(725,930,v)+460*u*(2-u):blend(716,916,v)+(H-92)*u+130*rise
 const mid=side?0:blend(-154,-17,v)+D*p-127*p
 const lean=blend(32,bench?13:18,t)
 const b=body([side?D*p:0,mid,h],lean)
 legs(b,s=>foot((side?D*p:0)+s*170,side?0:D*p,z,0,6*s))
 const arms=both.map(s=>sagittal(b,s,blend(-65,bench?73:69,t),blend(-46,bench?88:89,t),side?22:14,3))
 return draw(m,b,arms,t,{extra:{deckTop:H,phase:t===0?'floor':t===1&&!bench?'landing':'takeoff'}})
}
function shuffle(m,t,boxes){
 const H=266,L=441,p=ease(t),v=4*t*(1-t)
 boxes.push(plyo(m,0,60,H,426,535))
 const b=body([blend(235,-235,p),-117,819+250*v],22-6*v)
 legs(b,s=>{
   const f=s===-1?t:1-t
   return foot(s*blend(0,L,ease(f)),0,H*(1-ease(from(f,.55,1)))+134*v,0,s*7)
 })
 const arms=both.map(s=>armDrive(b,s,s*(1-2*p)*.71))
 return draw(m,b,arms,t,{hands:false,extra:{deckTop:H}})
}
function stride(m,{kind:k},t,boxes){
 const side=k==='stride'||k==='crossover',skip=k==='skip',sprint=k==='sprint',work=side?-1:1
 const H=side?330:skip?365:500
 boxes.push(plyo(m,0,side?64:skip?200:227,H,side?505:skip?600:750,side?530:skip?532:600))
 if(skip)boxes.push(plyo(m,0,2250,H,600,532))
 const x=side?126:0,dx=side?blend(245,k==='stride'?108:-210,t):0
 const y=side?blend(-81,18,t):skip?blend(-224,758,t):blend(-236,sprint?42:-34,t)
 const h=blend(853,H+1115,t)+32*sin(180*t)
 const b=body([dx,y,h],blend(21,side?1:9,t),-18*t)
 const air=from(t,.45,1)
 b.legs=both.map(s=>{
   let f
   if(work===s){
     f=foot(side?x+(k==='stride'?0:-369*air):s*126,skip?482*air:0,H+(skip?340*air:air*161),-41*air,4*s)
   }else{
     const fy=side?0:-505
     const fwd=side?326:skip?956:sprint?396:33
     f=foot(side?blend(411,dx+151,ease(t)):s*132,blend(fy,fwd,ease(from(t,skip||side?0:.19,1))),(H+(k==='push'?304:557))*t+231*sin(180*t),-27*t,6*s)
   }
   return legsPartial(b,s,f)
 })
 const arms=both.map(s=>side?sagittal(b,s,blend(-43,151,t),blend(-17,164,t),11,3):armDrive(b,s,s*blend(-.77,.91,t)))
 return draw(m,b,arms,t,{hands:side,extra:{deckTop:H,driveLeg:work}})
}
import {solveLeg} from '../character/articulated.mjs'
function legsPartial(b,s,f){return solveLeg(add(b.hip,X,s*94),s,f)}
export function scene(e,t){
 const m=new Model(),boxes=[]
 if(['front','bench','side'].includes(e.kind))jump(m,e,t,boxes)
 else if(e.kind==='shuffle')shuffle(m,t,boxes)
 else stride(m,e,t,boxes)
 m.audit.minimumBoxGap=clearance(m,boxes)
 return m
}

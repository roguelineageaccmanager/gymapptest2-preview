// Foot strike, support exchange and knee drive. Wind Sprints is unresolved in the assignment.
import {assert,Model,add,sub,X,Y,Z,blend,both,from,ease,sin,cos,mix,body,foot,legs,armDrive,airLeg,sagittal,lateral,draw,spec,cone,solveLeg,swing,reachTo,axis,rotate,mul,moveMeshes} from './agent3-jump-motion.mjs'
import {openHands} from './agent3-pressups.mjs'
export const entries=[
 spec('carioca quick step',153,12,'Right foot crosses behind, then right knee leads. Weight passes to the left sole.',{kind:'quick'}),
 spec('fast skipping',127,10,'Alternate short step-hops, driving the free knee and opposite elbow.',{kind:'skip'}),
 spec('high knees',110,8,'Stand on one leg while driving the opposite knee to hip height, then switch.',{kind:'high'}),
 spec('linear 3 part start technique',113,11,'Right hand on the line. Drive off the front leg with the opposite knee forward.',{kind:'start'}),
 spec('linear acceleration wall drill',62,12,'Two palms remain on the wall as the support foot changes.',{kind:'wall'}),
 spec('moving claw series',115,10,'Knee drives forward while the opposite heel folds toward the glutes.',{kind:'claw'},1.32),
 spec('outdoor run',112,10,'Alternate strides on the flat lane with the forward arm opposite the knee.',{kind:'run'},1.28),
 spec('single leg butt kick',119,10,'One knee stays raised. The support leg folds back from the floor into flight.',{kind:'kick'}),
 spec('single cone sprint drill',144,14,'Keep the cone on the inside of a short turn and switch the leading foot.',{kind:'drill'}),
 spec('trail running/walking',115,10,'Alternating footfalls on an incline, knee and opposite arm moving forward.',{kind:'trail'},1.32)
]
function wall(t){
 const m=new Model(),y=1560
 const b=body([0,569,867],40)
 const support=s=>solveLeg(add(b.hip,X,s*94),s,foot(s*119,0,0,-38,s*3))
 b.legs=both.map(s=>{
   const u=s===1?Math.max(0,1-2*t):Math.max(0,2*t-1)
   const f=foot(s*119,930*ease(u),337*u+97*sin(180*u),-38+10*u,s*3)
   return u?solveLeg(add(b.hip,X,s*94),s,f):support(s)
 })
 const arms=both.map(s=>reachTo(b,s,[s*213,y+2,1286],X,1,add(b.S(s),[s*170,-20,-550])))
 draw(m,b,arms,t,{hands:false,extra:{wall:y}})
 // Palm pads against the wall, fingers extended upward.
 const local=arms.map(a=>({...a,wrist:[a.wrist[0],a.wrist[2],y-a.wrist[1]]}))
 openHands(m,local,{H:0,width:213})
 moveMeshes(m,([x,v,z])=>[x,y-z,v],['hand'])
 m.group='frame'
 m.block([0,y+23,824],[704,46,1648],198,7,.25)
 return m
}
function start(t){
 const m=new Model(),v=from(t,0,.57),u=from(t,.57,1)
 const b=body([0,235*v+460*u,blend(674.1597341721461,926,v)+115*u],blend(103,34,t))
 const lead=foot(-115,138,0,-13,-2)
 const right=foot(119,-86+774*ease(t),535*t,-21,5)
 b.legs=[solveLeg(add(b.hip,X,-94),-1,foot(-115,138+193*u,111*u,-13-24*u,-2)),solveLeg(add(b.hip,X,94),1,right)]
 const arms=[sagittal(b,-1,blend(-87,45,t),blend(-76,124,t),14,-7),sagittal(b,1,blend(-48,-76,t),blend(40,16,t),10,-2)]
 // Level the fingertips at the start line, then lift them with the arm drive.
 draw(m,b,arms,t,{hands:true})
 const points=m.meshes.filter(o=>o.group==='hand'&&o.tag==='finger').slice(-5).flatMap(o=>o.verts)
 const low=points.reduce((p,q)=>p[2]<q[2]?p:q)
 if(t===0)assert.ok(Math.abs(low[2])<.001,'hand '+low[2])
 assert.ok(low[2]>-5,'finger floor '+low[2])
 m.audit.finger=low
 m.group='base'
 m.block([0,537,-4],[1010,44,8],135,3)
 return m
}
function footfall(m,k){
 if(k==='run'){
   m.group='frame'
   m.block([0,0,-8],[703,1740,16],205,7,.28)
   for(const y of [-546,0,546])m.block([-238,y,1],[29,242,2],105,1)
 }
 if(k==='trail'){
   m.group='frame'
   m.block([0,0,-24],[579,1730,48],177,15,.53)
   for(const [x,y,z] of [[301,-534,36],[-309,236,48],[254,549,32],[-287,-716,27]])m.oval([x,y,z*.45],[z*1.52,z*1.14,z],124)
   moveMeshes(m,p=>rotate(p,-8))
 }
}
export function scene({kind:k},t){
 if(k==='wall')return wall(t)
 if(k==='start')return start(t)
 const m=new Model(),kick=k==='kick',quick=k==='quick',run=k==='run',trail=k==='trail',claw=k==='claw',drill=k==='drill',skip=k==='skip'
 const lean=kick?7:quick?8:trail?18:run?10:claw?15:drill?19:5
 const p=ease(t),u=from(t,.23,1)
 const x=quick?blend(-228,124,p):drill?343*sin(46+45*t):0
 const y=run||trail||skip||claw?blend(-218,218,t):drill?blend(-244,230,t):0
 const h=kick?blend(854,925,from(t,0,.23))+367*u*(2-u):quick?blend(845,925,p):run||trail||claw?1004-21*sin(180*t):skip?987-47*sin(180*t):927+37*sin(180*t)
 const b=body([x,y,h],lean)
 const drive=s=>s*(1-2*p)
 b.legs=both.map(s=>{
   if(kick&&s===-1)return airLeg(b,s,64,-39,-53,7)
   if(kick&&u)return airLeg(b,s,blend(12,9,u),blend(-13,-132,u),-128*u,5)
   if(kick)return solveLeg(add(b.hip,X,s*94),s,foot(s*94,0,0,0,3))
   if(quick){
     if(s<0)return solveLeg(add(b.hip,X,s*94),s,foot(-67,72,0))
     return solveLeg(add(b.hip,X,s*94),s,foot(blend(-214,241,ease(from(t,0,.54))),blend(-153,415,ease(from(t,.32,1))),blend(0,366,t),-22*t))
   }
   if(run||trail||claw){
     const f=(drive(s)+1)/2
     const U=blend(-22,claw?90:trail?61:52,f)
     const F=blend(claw?-116:-75,claw?-4:trail?-10:-7,f)
     return airLeg(b,s,U,F,blend(claw?-126:-89,-14,f),5)
   }
   const v=Math.max(0,drive(s))
   return solveLeg(add(b.hip,X,s*94),s,foot(x+s*126,y+334*v,Math.max(0,h-934)+369*v,-21*v,4*s))
 })
 if(run||trail||claw){
   const lowest=Math.min(...b.legs.flatMap(l=>[l.heel[2],l.tip[2]]))
   const shift=42*sin(180*t)-lowest
   b.hip[2]+=shift
   for(const l of b.legs)for(const key of ['hip','knee','ankle','sole','heel','tip'])l[key][2]+=shift
 }
 const arms=both.map(s=>quick?lateral(b,s,blend(84,74,t)):kick?armDrive(b,s,s*(.42+.5*t)):armDrive(b,s,-drive(s)*(run?.65:claw?.92:.77)))
 draw(m,b,arms,t,{hands:false})
 if(drill)cone(m,-505,-72,315)
 footfall(m,k)
 return m
}

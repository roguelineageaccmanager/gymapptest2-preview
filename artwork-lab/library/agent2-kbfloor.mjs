// The guide's cross-body foot and knee cues separate the three unilateral
// floor presses. For the get-ups show the loaded start and the distinguishing
// support phase, before the final common stand. The bell remains stacked.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,mul,unit,spline} from '../renderer/geometry.mjs'
import {stance,both,sin,cos,swing,arc,reachTo,eye,rotate,blend} from './athlete.mjs'
import {registry,wrapped,finish,turn,clamp,bell,foot,splitFoot,grasp} from './agent2-kbrig.mjs'
export const entries=registry([
 ['alternating floor press',{alt:true},128,24],
 ['alternating renegade row',{row:true},67,17],
 ['extended range one arm kettlebell floor press',{cross:true},116,32],
 ['kettlebell turkish get up (lunge style)',{get:true},121,16],
 ['kettlebell turkish get up (squat style)',{get:true,squat:true},117,19],
 ['leg over floor press',{over:true},119,37],
 ['one arm kettlebell floor press',{single:true},132,21],
 ['plyo kettlebell pushups',{plyo:true},127,15]
])
function longLeg(s,x,y=779){
 return {sole:[x,y,70],normal:Y,toe:Z,kneePole:[s*134,492,642]}
}
function press(m,c,t){
 const b=stance({hip:[0,0,124],lean:-90,foot:s=>{
   if(c.cross&&s===1)return {sole:[-264,428,0],toe:Y,kneePole:[-541,331,703]}
   if(c.over&&s===1)return {sole:[-261,667,175],normal:Y,toe:Z,kneePole:[-87,540,853]}
   if(c.cross||c.over)return longLeg(s,s*97)
   return {sole:[s*173,561,0],toe:Y,kneePole:[s*187,480,932]}
 }})
 const arms=both.map(s=>{
   if(s<0&&!c.alt)return swing(b,s,[-.8,.55,-.26],[-.65,.76,-.003],Z,-s)
   const k=c.alt?s<0?1:1-t:t
   const angle=-15.3+100*k,u=c.cross?37:c.over?55:48
   const U=[s*cos(u)*cos(angle),sin(u)*cos(angle),sin(angle)]
   const F=[-s*.081*k,-.05*k,1]
   const a=swing(b,s,U,F,X,1,s*(74-57*k))
   if(!k)assert(Math.abs(a.elbow[2]-39)<1)
   wrapped(m,a)
   return a
 })
 return finish(m,b,arms,t,c.alt?both:[1],-5)
}
function getUp(m,c,t){
 const sit=clamp(t/.4),rise=clamp((t-.4)/.6)
 const z=124+(c.squat?379:336)*rise
 const hip=[0,(c.squat?128:63)*rise,z]
 const b=stance({hip,lean:-90+84*sit+(c.squat?34:14)*rise,foot:s=>{
   if(s>0)return {sole:[c.squat?229:169,485-37*rise,0],toe:Y,kneePole:[281,674,862]}
   const k=clamp((rise-.12)/.88),yaw=-90*(1-k)+(c.squat?0:66)*k
   const x=-134-175*sin(180*k)-(c.squat?91:3)*k
   const y=914+((c.squat?389:-546)-914)*k
   const sole=[x,y,70*(1-k)+(c.squat?0:187)*k+160*sin(k*180)]
   return {sole,normal:rotate(Z,yaw),toe:rotate(Y,yaw),
      kneePole:c.squat?[-288,485,877]:[-148,485-490*k,877-1120*k]}
 }})
 const active=swing(b,1,[.075,-.04,1],[.018,.062,1],X,1,29)
 wrapped(m,active)
 const s=b.S(-1),q=clamp((t-.26)/.67)
 const base=[-498,-156,45]
 const air=add(s,[-232,558,-163])
 const h=mix(base,air,q)
 const free=grasp(b,-1,h,add(s,[-317,-208,-228]),82,26)
 return finish(m,b,[free,active],t,[1],-3)
}
// The non-bell hand is spread on the deck. Replace only that hand's digital
// wrap and palm with a bracing posture. All arm lengths remain unchanged.
export function brace(m,a){
 const hands=m.meshes.filter(o=>o.group==='hand'),ink=m.lines.filter(o=>o.group==='hand')
 const chosen=a.s===1?hands.slice(-6):hands.slice(0,6)
 const lines=a.s===1?ink.slice(-6):ink.slice(0,6)
 m.meshes=m.meshes.filter(o=>!chosen.includes(o))
 m.lines=m.lines.filter(o=>!lines.includes(o))
 m.group='hand'
 const p=(x,y,z)=>add(a.hand,[a.s*x,y,z-37])
 m.tube([a.wrist,p(0,-11,48),p(0,7,26),p(0,45,17),p(0,71,16)].map((q,i)=>[...q,[25,28,37,44,40][i],[21,24,20,16,13][i]]),20,255,X,.85)
 for(let i=0;i<4;i++){
   const x=(i-1.5)*21,l=[136,144,135,118][i]
   m.tube(spline([[x,64,15,11],[x*1.12,93,12,10],[x*1.29,l-9,10,9],[x*1.31,l,9,3]].map(([x,y,z,r])=>[...p(x,y,z),r]),3),10,255,X,1,16,'finger')
 }
 m.tube(spline([[-20,17,28,15],[-47,27,19,14],[-68,47,13,11],[-74,62,11,5]].map(([x,y,z,r])=>[...p(x,y,z),r]),4),12,255,null,1,20,'finger')
}
function plank(m,c,t){
 const airborne=c.plyo?sin(180*t):0
 const sw=c.plyo?1-2*t:0
 const b=turn(stance({hip:[-164*sw,0,c.plyo?478+136*airborne:639],lean:c.plyo?69-7*airborne:62,
   foot:s=>{const x=s*(c.plyo?223:277),h=c.plyo?478+136*airborne:639
    const dy=Math.sqrt(863**2-(h-210)**2-(x+164*sw-s*94)**2)
    return splitFoot(x,-dy-223,76,[s*268,-196,40],7.8)}}),-16*sw)
 const sides=[]
 if(c.plyo)bell(m,[0,514,foot],X,[0,0,-1])
 const arms=both.map(s=>{
   const S=b.S(s)
   const pole=add(S,[s*351,-539,57])
   if(!c.plyo){
     const h=[s*282,513,foot]
     const q=s>0?mix(h,[344,183,673],t):h
     const a=reachTo(b,s,q,Y,-s,pole,25)
     bell(m,q,Y,[0,0,-1])
     sides.push(s)
     return a
   }
   const k=(s*sw+1)/2
   const h=[s*494*(1-k),514,37+(foot-37)*k+223*airborne]
   const a=reachTo(b,s,h,X,1,pole,27)
   if(k===1)sides.push(s)
   return a
 })
 finish(m,b,arms,t,sides,-19)
 if(c.plyo&&sides.length===1)brace(m,arms.find(a=>!sides.includes(a.s)))
 return m
}
export function scene({cfg:c},t){
 const m=new Model()
 return c.get?getUp(m,c,t):c.plyo||c.row?plank(m,c,t):press(m,c,t)
}

// Grip the same bow at the crown. For the swing use an arc about the shoulder
// in the moving hip frame. For rows the unloaded handle stays on the floor.
// Swing and single arm swing have no catalogue steps. Their shipped pair and
// the catalogue's hip-driven double snatch inform the backswing.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,mul} from '../renderer/geometry.mjs'
import {stance,rest,reachTo,both,sin,cos,swing,arc,eye,rotate,blend} from './athlete.mjs'
import {registry,bell,finish,foot,turn,clamp} from './agent2-kbrig.mjs'
export const entries=registry([
 ['alternating kettlebell row',{row:true,alt:true},139,19],
 ['kettlebell one legged deadlift',{rdl:true,single:true},128,13],
 ['kettlebell pirate ships',{pirate:true},176,15],
 ['kettlebell sumo high pull',{high:true},149,11],
 ['kettlebell swing',{},151,13],
 ['one arm kettlebell row',{row:true,single:true},123,22],
 ['single arm kettlebell swing',{single:true},142,16],
 ['two arm kettlebell row',{row:true},146,21]
])
function rows(m,c,t){
 const k=s=>c.alt&&s<0?0:t
 const b=stance({hip:[0,-317,736],lean:71,x:154,drop:s=>9-42*k(s),reach:s=>32-48*k(s)})
 const arms=both.map(s=>{
   if(c.single&&s<0)return swing(b,s,arc(30,-43),arc(40,-13),Y,-s)
   const start=[s*307,247,foot],end=[s*336,104,731]
   const a=reachTo(b,s,mix(start,end,k(s)),X,1,add(b.S(s),[s*202,-544,61]),23)
   const center=bell(m,a.hand,X,[0,0,-1])
   if(!k(s))assert.equal(center[2],81)
   return a
 })
 return finish(m,b,arms,t,c.single?[1]:both)
}
function deadlift(m,t){
 const hip=[0,-272*t,935-81*t],angle=10+77*t
 const b=stance({hip,lean:81*t,foot:s=>{
   if(s>0)return {sole:[68,0,0],toe:Y,kneePole:[101,534,410]}
   const normal=rotate(Z,angle),q=add(add(hip,X,-94),normal,-927)
   return {sole:q,normal,toe:rotate(Y,angle),kneePole:add(hip,rotate(Y,angle),600)}
 }})
 const a=swing(b,1,[.19,-.103,-1],[.12,.127-.243*t,-1],Y,-1)
 bell(m,a.hand,a.rail,[0,0,-1])
 const free=swing(b,-1,arc(11+51*t,-115),arc(21+56*t,-98),Y,1)
 return finish(m,b,[free,a],t,[1])
}
function highPull(m,t){
 const q=1-t
 const b=stance({x:342,turn:29,hip:[0,-232*q,898-315*q],lean:53*q,drop:16-50*t,
    foot:s=>({sole:[s*342,0,0],toe:[s*.55,.84,0],kneePole:[s*674,391,584]})})
 const h=[0,147+111*t+102*sin(180*t),blend(foot,1321,t)]
 const arms=both.map(s=>reachTo(b,s,add(h,X,s*51),X,1,add(b.S(s),[s*620,104,138]),27))
 bell(m,h,X,[0,0,-1])
 return finish(m,b,arms,t)
}
function swings(m,c,t){
 const k=1-t,q=c.pirate?0:k
 const swivel=c.pirate?58*(2*t-1):0
 const b=turn(stance({x:c.pirate?286:246,turn:18,hip:[0,-301*q,918-141*q],lean:64*q-3*t}),0,swivel)
 const orient=p=>eye(p,Z,swivel)
 const lift=c.pirate?16+87*Math.abs(2*t-1):blend(-23,87,t)
 const arms=both.map(s=>{
   if(s<0&&c.single)return swing(b,s,arc(26+26*t,-112),arc(34+30*t,-99),Y,-s)
   const side=(c.single?76*t:51)*s
   const x=(side-s*197)/322
   const U=add(mul(arc(lift),Math.sqrt(1-x*x)),X,x)
   return swing(b,s,orient(U),orient(arc(lift+7)),orient(X),1)
 })
 const h=c.single?arms[1].hand:mix(arms[0].hand,arms[1].hand,.5)
 bell(m,h,orient(X),orient(arc(c.pirate?lift*.79:lift-10)))
 return finish(m,b,arms,t,c.single?[1]:both)
}
export function scene({cfg:c},t){
 const m=new Model()
 return c.row?rows(m,c,t):c.rdl?deadlift(m,t):c.high?highPull(m,t):swings(m,c,t)
}

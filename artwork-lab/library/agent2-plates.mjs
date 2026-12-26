// Movement references per catalogue ID. Touching flats call for extended
// digits or a pinch rather than the standard cylindrical power grip.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,mul,cross,dot,unit,ortho,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,dist,blend} from './athlete.mjs'
import {plate} from './agent2-iron.mjs'
import {checkIron} from './iron.mjs'
import {guard} from './agent2-gate.mjs'
import {turnBody} from './agent2-torso.mjs'
import {flatPad} from './agent2-arm-support.mjs'
import {prone} from './agent2-rows.mjs'
export const entries=guard([
 ['car drivers','drive',144,15],['plate front raise','front',122,18],
 ['plate twist','twist',153,25],['lu raise','lu',149,13],
 ['plate pinch','pinch',126,17],['standing olympic plate hand squeeze','squeeze',155,12],
 ['reverse plate curls','curl',129,16],['svend press','press',127,20],
 ['lying face down plate neck resistance','down',135,28],['lying face up plate neck resistance','up',55,23]
].map(([id,k,yaw,elevation])=>({id,k,view:{yaw,elevation},still:k==='pinch'})))
// Preserve the wrist, palm length and 4+1 digit count on the flat of a plate.
export function openGrip(m,arms,mode){
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 m.group='hand'
 for(const {hand:H,s,wrist} of arms){
   const push=mode==='press',depth=push?0:mode==='pinch'?22:16
   const D=push?Y:mul(Z,-1),V=push?Z:Y,N=mul(X,s)
   const p=(u,v,w)=>add(add(add(H,N,u),V,v),D,w)
   m.tube([[...wrist,26,21],[...p(16+depth,0,-38),37,19],[...p(15+depth,0,-7),44,15],[...p(13+depth,0,9),41,12]],20,255,V,.87)
   for(let j=0;j<4;j++){
     const x=21*(j-1.5),l=[74,80,74,60][j]
     m.tube(spline([[x,0,13,11],[x,27,11,11],[x*1.1,l-12,10,9],[x*1.1,l,9,3]].map(([v,d,u,r])=>[...p(u+depth,v,d),r]),3),10,255,V,1,16,'finger')
     if(j<3)m.line([p(depth+24,x+10,-4),p(depth+21,x+10,25),p(depth+17,x+11,l-5)],3,28,5)
   }
   const path=push?[[18,18,-48],[18,44,-34],[13,64,-12],[10,66,8]]:[[18+depth,-18,-46],[0,-36,-36],[-depth-12,-36,-8],[-depth-12,-32,41]]
   m.tube(spline(path.map(([x,y,d],j)=>[...p(x,y,d),[16,15,12,8][j]]),3),12,255,null,1,18,'finger')
 }
}
function neck(m,down,t){
 const b=prone(578,down?1:-1)
 flatPad(m,down?-239:239,457,1384,327)
 const angle=(down?1:-1)*(22*t-6)
 // Skull in the character module is defined in its original seated frame.
 const pivot=add(b.hip,rotate(Z,b.lean),568)
 const local=rotate([0,down?-182:38,797],b.lean+9.3)
 const c=add(pivot,rotate(sub(add(b.hip,local),pivot),angle))
 const V=rotate(Z,b.lean+angle+9.3)
 plate(m,c,X,V,165)
 const arms=both.map(s=>reachTo(b,s,add(c,X,s*148),V,s,add(b.S(s),[s*410,down?126:-126,49]),29))
 avatar(m,b,arms,t,{head:angle})
 checkIron(m)
 return m
}
export function scene({k},t){
 const m=new Model()
 if(k==='down'||k==='up')return neck(m,k==='down',t)
 const twist=k==='twist',yaw=twist?50-100*t:0
 const b=twist?turnBody(stance({hip:[0,0,106],lean:-29,foot:s=>({sole:[-s*31,754,205+s*55],normal:unit([0,1,-.15]),toe:Z,kneePole:[s*127,400,810]})}),yaw):stance({x:175})
 let arms,open=false
 if(k==='front'){
   const theta=16+69*t
   arms=both.map(s=>swing(b,s,arc(theta),arc(theta+8),rotate(Y,-theta-8),-s))
   plate(m,mix(arms[0].hand,arms[1].hand,.5),X,arms[1].rail)
 }else if(k==='drive'||twist){
   const U=twist?eye(X,Z,yaw):eye(X,Y,-47*t)
   const V=twist?eye(rotate(Y,-28),Z,yaw):eye(Z,Y,-47*t)
   const center=twist?add(b.hip,eye([0,307,235],Z,yaw)):[0,622,b.S(1)[2]-17]
   plate(m,center,U,V)
   arms=both.map(s=>reachTo(b,s,add(center,U,s*197),V,twist?-s:s,add(b.S(s),[s*209,69,-410]),29))
 }else if(k==='lu'){
   arms=both.map(s=>{
     const angle=11+161*t
     const a=swing(b,s,arc(angle,s*89),arc(angle+8,s*89),Y,-s)
     plate(m,add(a.hand,a.direction,134),a.direction,Y,151,15)
     return a
   })
 }else if(k==='press'){
   open=true
   const center=[0,295+323*t,1388+45*t]
   for(const s of both)plate(m,add(center,X,s*11),Y,Z,132,11,false)
   arms=both.map(s=>reachTo(b,s,add(center,[s*22,-18,0]),Z,s,add(b.S(s),[s*265,80,-450]),27))
 }else if(k==='pinch'||k==='squeeze'){
   open=true
   arms=both.map(s=>{
     const pitch=k==='pinch'?5:15*(1-t)
     const a=swing(b,s,[s*.25,.02,-1],[s*.14,sin(pitch),-cos(pitch)],Y,-s)
     const c=add(a.hand,Z,k==='pinch'?-139:-123-37*t)
     if(k==='pinch')for(const j of both)plate(m,add(c,X,j*11),Y,Z,155,11,false)
     else plate(m,c,Y,Z,146,16,false)
     return a
   })
 }else if(k==='curl'){
   const alpha=17+113*t
   const V=arc(alpha),mid=add(add(b.hip,[0,69,250]),V,324)
   const c=add(mid,V,158)
   plate(m,c,X,V,202,15,false)
   arms=both.map(s=>{
     const H=add(mid,X,99*s)
     const a=reachTo(b,s,H,X,1,add(b.S(s),[s*102,-105,-502]),31)
     a.rail=ortho(unit(add(X,V,s*.52)),a.direction)
     assert(Math.abs(dist(H,c)-186.5)<1)
     return a
   })
 }else throw Error(k)
 avatar(m,b,arms,t)
 b.finish?.(m)
 if(open)openGrip(m,arms,k)
 else if(k!=='curl')checkIron(m)
 return m
}

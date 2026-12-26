// Horizontal pulls. Guide paths are keyed by ID in the delivery manifest.
// Elevated seal deck leaves an open centre bay below the sternum for the shaft.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,dot,unit} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,dist} from './athlete.mjs'
import {dumbbell} from './agent2-iron.mjs'
import {bar,box,checkIron} from './iron.mjs'
import {guard} from './agent2-gate.mjs'
import {chestPad} from './agent2-pilot.mjs'
const sets=[
 ['bench edge chest supported dumbbell row',65,119,{edge:true}],
 ['dumbbell incline bench row',45,112,{}],
 ['dumbbell kelso shrug',61,57,{shrug:true}],
 ['middle back shrug',48,126,{shrug:true}],
 ['incline bench pull',60,37,{flare:true}],
 ['single arm chest supported row',55,123,{one:true}],
 ['seal row',90,133,{bar:true}],
 ['dumbbell seal row',90,115,{}],
 ['lying cambered barbell row',90,61,{bar:true,camber:true}],
 ['anti gravity press',57,121,{bar:true,press:true}],
 ['straight bar bench mid rows',67,134,{bar:true,on:true}]
]
export const entries=guard(sets.map(([id,lean,yaw,c])=>({id,c,lean,view:{yaw,elevation:c.on?19:c.press?22:17}})))
export function deck(m,top,y,length,width=305,frontInset=85){
 m.group='support'
 box(m,[0,y,top-34],[width,length,68],0,99,19)
 m.block([0,y,top-88],[80,length-56,44],150)
 const ends=[y-length/2+85,y+length/2-frontInset]
 for(const y0 of ends){
   m.block([0,y0,(top-90)/2],[67,67,top-90],150)
   m.block([0,y0,33],[530,70,62],154)
   for(const s of both)m.block([s*246,y0,33],[68,87,66],68)
 }
 m.block([0,y,48],[54,length-105,69],150)
}
export function prone(bHeight,face=1){
 const hip=[0,0,bHeight]
 return stance({hip,lean:face*90,foot:s=>({sole:[s*134,-face*936,bHeight+25*face],normal:rotate(Z,90*face),toe:rotate(Y,90*face),kneePole:[s*168,0,bHeight-face*550]})})
}
export function scene({c,lean},t){
 const m=new Model(),seal=lean===90,base=c.on?455:0
 const hip=[0,c.on?-291:0,seal?986:c.on?base+834:c.edge?799:840]
 const b=seal?prone(hip[2]):stance({hip,lean,drop:c.shrug?40-68*t:c.press?0:19-31*t,reach:c.shrug?24-40*t:0,
   foot:s=>({sole:[s*(c.on?111:224),c.on?0:c.edge?-405:-324,base],toe:Y,kneePole:[s*(c.on?143:263),366,502+base]})})
 if(seal)deck(m,hip[2]-121,-118,1260,305,398)
 else if(c.on)deck(m,base,42,1260,383)
 else if(c.press)chestPad(m,{...b,hip:add(hip,rotate(Z,lean),-110)},444,245)
 else chestPad(m,b,c.edge?313:576,c.edge?280:252)
 const arms=both.map(s=>{
   const S=b.S(s)
   if(c.one&&s<0)return swing(b,s,[-.18,.05,-1],[-.03,.22,-1],Y,-s)
   const x=c.flare?441:c.press?311:c.bar?(c.camber?427:338):c.shrug?308:331
   const reach=Math.sqrt(646**2-(x-197)**2)
   let h=add(S,[s*(x-197),0,-reach])
   let end=add(hip,rotate(Z,lean),c.flare?487:c.edge?244:c.on?305:333)
   end=add(end,rotate(Y,lean),c.camber?132:c.on?163:seal?254:213)
   end[0]=s*(c.flare?532:x)
   if(c.press){
     h=[s*x,S[1]+168,S[2]-224]
     end=[s*x,S[1]+603,S[2]-195]
   }
   const pole=add(S,c.press?[s*241,-297,-323]:[s*(c.flare?598:221),-501,302])
   const a=reachTo(b,s,c.shrug?h:mix(h,end,t),X,1,pole,30)
   if(!c.bar&&!c.flare)a.rail=eye(a.rail,a.direction,s*(c.edge?65:90))
   return a
 })
 if(c.bar){
   const p=bar(m,arms,c.press?{half:812,radius:103}:{radius:188})
   if(c.camber){
     m.meshes=m.meshes.filter(o=>o.tag!=='grip'||Math.abs(o.verts[0][0]-o.verts.at(-1)[0])<400)
     m.rod(add(p,[-185,0,-134]),add(p,[185,0,-134]),16,165)
     for(const s of both){
       m.rod(add(p,X,s*269),add(p,X,s*660),16,165)
       m.rod(add(p,[s*185,0,-134]),add(p,X,s*269),16,165)
     }
   }
   if(seal)assert(p[2]-(c.camber?134:0)+16<hip[2]-230)
 }else for(const a of arms)if(!c.one||a.s===1)dumbbell(m,a)
 avatar(m,b,arms,t,{head:seal?-13:-21})
 checkIron(m,c.one?[1]:both)
 return m
}

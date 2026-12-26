import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mul} from '../renderer/geometry.mjs'
import {stance,both,arc,sin,cos,forward,reachTo,swing,moveMeshes} from './athlete.mjs'
import {brace} from './agent2-kbfloor.mjs'
import {guard} from './agent2-gate.mjs'
import {record,finalize,flatPad} from './agent2-arm-support.mjs'
// Technogym Flat Bench Pure, PG14. Both feet grounded for the heavy
// Kroc row and split stance. For the kneeling version the free shoe
// hangs behind the deck. Hand and knee are fixed in the bench frame.
export const entries=guard([
 record(64,105,14,{heavy:true}), record(110,115,14,{knee:true}), record(172,103,23)
])
export function scene({cfg:c},t){
 const m=new Model(),h=452,deckX=-159
 const k=[-144,103,h+55],height=k[2]+Math.sqrt(434**2-50**2-k[1]**2)
 const lean=c.knee?87:c.heavy?70-7*t:76
 const hip=c.knee?[0,0,height]:[0,-81,c.heavy?797:831]
 const b=stance({hip,lean,drop:s=>s<0?0:26-47*t,reach:s=>s<0?0:10-28*t,foot:s=>{
  if(c.knee&&s<0){
   const ankle=[k[0],k[1]-Math.sqrt(435**2-42**2),k[2]+42]
   return {sole:add(ankle,Y,-76),toe:mul(Z,-1),normal:Y,kneePole:k}
  }
  return {sole:[s*(c.knee?236:259),s<0?266:c.knee?3:-171,0],toe:forward(0,s*13),kneePole:[s*312,403,521]}
 }})
 flatPad(m,c.knee?311:745,h,1187,310,!c.knee)
 moveMeshes(m,p=>add(p,X,deckX))
 const palm=[deckX,c.knee?710:c.heavy?639:681,h+37]
 const arms=both.map(s=>{
   if(s<0)return reachTo(b,s,palm,X,1,add(b.S(s),[-136,-422,-268]),25)
   const a=arc(-5-(c.heavy?70:63)*t)
   const f=arc(5+(c.heavy?9:6)*t)
   return swing(b,s,add(a,X,.19),add(f,X,.12),Y,-1)
 })
 finalize(m,b,arms,t,{held:[1],large:c.heavy,head:-25})
 brace(m,arms[0])
 assert(palm[1]+145<(c.knee?904:900))
 const low=Math.min(...m.meshes.filter(o=>o.group==='hand').flatMap(o=>o.verts).filter(v=>v[0]<0).map(v=>v[2]))
 assert(Math.abs(low-h)<8,'support hand '+low)
 if(c.knee)assert(Math.abs(b.legs[0].knee[2]-55-h)<.01)
 assert(arms[1].hand[0]>264)
 return m
}

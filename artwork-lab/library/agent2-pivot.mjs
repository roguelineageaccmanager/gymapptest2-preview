// Landmine variations. Keep the end of the bar on the pivot sphere.
// The jammer bracket and both of its parallel handles move as one assembly.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,unit,sub,mul,cross,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,dist,rest,swing,blend} from './athlete.mjs'
import {checkIron} from './iron.mjs'
import {anchor} from './agent2-tbar.mjs'
import {turnBody} from './agent2-torso.mjs'
import {guard} from './agent2-gate.mjs'
export const entries=guard([
 ['landmine linear jammer','jam',115],['landmine press','press',-123],
 ['landmine rotation','turn',155],['landmine squat','squat',122],
 ['meadows row','cross',139],['single arm landmine row','row',118],
 ['single arm linear jammer','one',-117]
].map(([id,k,yaw])=>({id,k,view:{yaw,elevation:k==='turn'?21:15}})))
export function scene({k},t){
 const m=new Model(),meadows=k==='cross',row=k==='row',jam=k==='jam',one=k==='one',turn=k==='turn',squat=k==='squat'
 let b,arms
 if(row||meadows){
   b=stance({hip:[0,-316,806],x:165,step:meadows?-124:-54,lean:72-7*t,drop:s=>s===1?25-44*t:0})
   const pitch=meadows?9.8+10.2*t:12+13.4*t,u=meadows?[-cos(pitch),0,sin(pitch)]:rotate(Y,-pitch)
   const pivot=meadows?[2380,138,72]:[351,-1415,72]
   const q=anchor(m,pivot,u,2150,meadows?1850:1874,177,meadows)
   const center=q(meadows?2073:1602)
   m.rod(add(center,u,-70),add(center,u,70),16.5,102,'grip')
   arms=[swing(b,-1,[-.27,-.27,-1],[.08,.72,-1],X,1),reachTo(b,1,center,u,-1,add(b.S(1),[meadows?499:112,-540,380]),29)]
 }else{
   const down=squat?t:jam?1-t:0
   const lean=down*(jam?12:21)+(squat?0:turn?4+7*t:jam?27*t:23*t)
   b=stance({hip:[0,-280*down-(squat||turn?0:47*t),turn?882:925-376*down],lean,x:turn?334:jam?238:181,step:k==='press'?115:0,turn:turn?28:12})
   if(turn)turnBody(b,-32*t)
   const angle=squat?38-13*t:turn?44-14*t:jam?27+29*t:39+17*t
   const az=turn?13*t:0
   const u=[sin(az)*cos(angle),-cos(az)*cos(angle),sin(angle)]
   const pivot=[one?239:0,squat?1970:jam?1890:turn?1970:1780,80]
   const q=anchor(m,pivot,u,2160,1785,181,!jam)
   const center=q(2050),rail=rotate(Y,angle-39)
   if(jam){
     m.rod(add(center,X,-312),add(center,X,312),21,125)
     for(const s of both){
       const g=add(center,X,310*s)
       m.rod(g,add(g,rail,-219),16.5,86,'grip')
       m.rod(add(g,rail,-224),add(g,rail,-206),24,128)
     }
   }else m.rod(q(1935),q(2160),16.5,96,'grip')
   arms=both.map(s=>{
     if(one&&s<0)return swing(b,s,[s*.38,.44,-1],[s*.17,1,.44],Z,s)
     const hand=jam?add(add(center,X,310*s),rail,-109):q(2050+(one?0:s*51))
     if(!jam)assert(Math.abs(dist(hand,pivot)-2050-(one?0:s*51))<.01)
     return reachTo(b,s,hand,jam?rail:u,jam?s:-s,add(b.S(s),[s*287,116,-436]),31)
   })
 }
 avatar(m,b,arms,t,{head:row||meadows?-27:-8})
 b.finish?.(m)
 checkIron(m,row||one||meadows?[1]:both)
 return m
}

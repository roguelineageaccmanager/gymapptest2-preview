import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,dot,cross,mul,unit,len,mix,ortho} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,reachTo,rotate,eye,swing,arc,forward,blend,moveMeshes,dist,rest} from './athlete.mjs'
import {bar,dumbbell,bench,box,checkIron} from './iron.mjs'
import {guard,rows} from './agent2-gate.mjs'
import {record,finalize} from './agent2-arm-support.mjs'
// Hold the elbow behind the forearm arc. Pad runs parallel to the upper
// arm in every frame. The reverse side of the spider wedge is upright.
export const entries=guard([
 record(144,145,21,{bar:true,angle:50}),
 record(145,137,19,{hammer:true,angle:50}),
 record(150,147,22,{bar:true,ez:true,reverse:true,angle:50}),
 record(171,130,21,{single:true,angle:50}),
 record(176,143,23,{single:true,angle:50}),
 record(183,142,18,{bar:true,ez:true,spider:true,angle:2}),
 record(193,128,20,{single:true,standing:true,angle:37}),
 record(201,129,24,{angle:50}),
 record(213,127,23,{zottman:true,angle:50})
])
// PG06 Scott Bench Pure. Observed the wrap-over crown, twin cantilevered
// beams, recessed bar saddles, curved feet and pitched seat carriage.
// https://www.technogym.com/en-US/product/scott-bench_PG06.html
function scott(m,b,c,at){
 const S=b.S(1)
 const tube=(p,r=31,tone=142)=>m.tube(p,[r,30],tone,X,.43)
 const pivot=at(287,-122),foot=[0,pivot[1]+105,37]
 const seat=[0,b.hip[1]-30,b.hip[2]-133],post=[0,seat[1]+53,37]
 const rear=[0,post[1]-148,37],front=[0,348,37]
 const baseSide=382
 m.block(seat,[342,336,66],96,26,.42)
 tube([add(seat,Y,-93),add(add(seat,Y,25),Z,-83),add(add(seat,Y,98),Z,-198)],42)
 tube([post,add(add(seat,Y,98),Z,-198)],34)
 tube([rear,front],34)
 tube([foot,pivot],38)
 // Curved base surrounds the two shoes without crossing either sole.
 for(const s of both){
  const pt=(x,y)=>[s*x,y,37]
  tube([pt(baseSide,-138),pt(baseSide,230),pt(371,281),pt(334,326),pt(287,344),pt(232,348),front],31)
  m.block(pt(baseSide,-111),[76,83,74],67)
  m.block(pt(237,348),[93,78,74],67)
  const rail=d=>add(at(d,-109),X,s*343)
  tube([rail(184),rail(864)],30)
  const saddle=rail(839)
  m.tube([add(saddle,Z,16),add(saddle,Z,78),add(add(saddle,Z,68),Y,55),add(add(saddle,Z,107),Y,88)],[22,14],179,X,.43)
  m.rod(add(saddle,X,-40),add(saddle,X,40),23,86)
  m.rod(add(saddle,X,-42),add(saddle,X,42),10,166)
 }
 m.rod(add(pivot,X,-387),add(pivot,X,387),35,144)
 m.rod(add(pivot,X,-390),add(pivot,X,390),18,78)
 // The crown wraps under the biceps at the rear edge.
 const crown=at(192,-79)
 m.rod(add(crown,X,-326),add(crown,X,326),38,96)
 box(m,at(306,-79),[666,68,240],-c.angle,96,24)
 box(m,add(crown,[0,-32,-48]),[652,68,96],17,96,24)
 assert(S[2]>pivot[2])
}
function pad(m,b,c){
 m.group='support'
 const base=b.S(1),axis=arc(c.angle),n=forward(c.angle)
 const x=c.standing?82:0,w=c.standing?318:604
 const at=(u,d)=>add(add([x,base[1],base[2]],axis,u),n,d)
 const from=c.spider?174:c.standing?211:195, to=c.standing?920:398
 if(!c.standing&&!c.spider){
  scott(m,b,c,at)
  return at(314,-45)
 }
 const mid=(from+to)/2
 box(m,at(mid,-78),[w,66,to-from],-c.angle,96,20)
 box(m,at(mid,-125),[82,48,to-from-8],-c.angle,157)
 if(c.spider){
  const upper=at(from,-64),low=add(upper,arc(47),-17)
  const bottom=add(low,arc(-43),380)
  box(m,mix(low,bottom,.5),[w,68,380],43,98,19)
  m.tube([bottom,at(to,-120)],[38,31],157,X,.46)
  m.block([0,base[1]+236,421],[332,367,67],96,19)
  m.block([0,base[1]+236,215],[83,71,383],152,10)
 }
 const feet=[]
 for(const k of (c.standing?[from+142,to-32]:[mid])){
  const pos=at(k,-124),foot=[x,pos[1],32]
  m.tube([foot,pos],[33,36],154,X,.46)
  if(!c.standing){
   const f=[0,(c.spider?base[1]+246:51),32]
   m.tube([foot,f],[30,28],150,X,.44)
   foot[1]+=c.spider?0:462
   if(!c.spider)m.tube([[x,pos[1],32],foot],[30,28],150,X,.44)
  }
  m.block(foot,[555,78,58],150,9)
  for(const s of both)m.block(add(foot,X,s*258),[54,92,64],70,9)
  feet.push(foot)
 }
 if(c.standing)m.tube(feet,[36,27],150,X,.47)
 return at(314,-45)
}
export function scene({cfg:c},t){
 const m=new Model()
 const b=c.spider?stance({hip:[0,0,855],lean:47,x:244,foot:s=>({sole:[s*222,-270,0],toe:Y,kneePole:[s*290,334,488]})}):
 c.standing?stance({x:244,dy:14,lean:18}):stance({height:579,lean:13,x:231,dy:-391})

 const p=pad(m,b,c),phase=c.reverse||c.spider||c.standing?t:1-t
 const arms=both.map(s=>{
  if(c.single&&s<0){
   const S=b.S(s)
   return reachTo(b,s,add(S,[c.standing?155:-51,c.standing?107:151,-187]),X,1,add(S,[-215,-225,-351]),21)
  }
  const x=c.ez?256:c.standing?156:c.bar?211:c.hammer?209:234
  const dx=(x-197)/322
  const U=add(mul(arc(c.angle),Math.sqrt(1-dx**2)),X,s*dx)
  const F=arc(blend(c.angle+8,c.angle+(c.spider?125:114),phase))
  const roll=c.ez?s*18:c.hammer?-s*90:c.zottman?-s*180*Math.min(1,phase*5):0
  return swing(b,s,U,F,X,c.reverse?1:-1,roll)
 })
 assert(Math.abs(dot(sub(arms[1].elbow,p),forward(c.angle))-45)<.01)
 return finalize(m,b,arms,t,{held:c.single?[1]:both,barbell:c.bar&&{half:c.ez?625:838,radius:118,ez:c.ez},head:c.spider?-23:1})
}

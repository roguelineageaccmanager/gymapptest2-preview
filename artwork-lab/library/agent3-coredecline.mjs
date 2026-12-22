import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {box} from './iron.mjs'
import {recline} from './agent3-supine.mjs'
import {bandHandle} from './agent3-pilot.mjs'
// Technogym Adjustable Decline / Ab Crunch Pure PG03, an illustrative -20 degree setting.
// https://www.technogym.com/en-GB/product/adjustable-declineab-crunch_PG03.html
// See the checkpoint for the product gallery and catalogue.
export const entries=[
 ['decline crunch','crunch',120,14,'Keep the pelvis on the upper end of the inclined pad. Both knees hook over the rollers.'],
 ['decline oblique crunch','oblique',75,17,'The left hand follows the thigh while the right shoulder rotates across the body. Padded rollers secure both legs.'],
 ['decline sit up','sit',-117,17,'Both feet stay held below the two sets of rolls. Fold arms over the chest.'],
 ['weighted sit ups with bands','band',111,17,'Both handles at the collarbones. A pair of bands runs to the low end of the fixed frame.'],
 ['decline reverse crunch','reverse',117,17,'Reverse orientation. Two hands wrap the fixed side grips as the hips curl off the inclined pad.']
].map(entry)
const H=583,pad=p=>add([0,0,H],rotate(p,-20))
const unpad=p=>rotate(sub(p,[0,0,H]),20)
const flip=([x,y,z])=>[-x,-y-761,z]
const grip=s=>[s*268,271,652]
const base=s=>[s*240,-938,50]
const upper=[0,244,681.4],lower=[0,487,611]
const rollers=[upper,lower]
export function pg03(m){
 m.group='frame'
 const beam=(p,q,w=37,t=135)=>m.tube([p,q],[w,32],t,X,.33,24)
 m.block([0,-174,54],[78,1610,71],142,7,.35)
 for(const y of [-938,590]){
   m.block([0,y,52],[540,77,64],141,7,.35)
   for(const s of both)m.block([s*237,y,19],[70,92,38],72,6)
 }
 beam([0,-464,78],pad([0,-482,-103]),41)
 beam([0,-464,73],pad([0,-695,-105]),31,115)
 beam([0,-7,65],[0,-7,H-75],33)
 beam(pad([0,-963,-90]),pad([0,-6,-90]),55)
 beam([0,-53,H-89],[0,278,H-89],35)
 box(m,pad([0,-506,-34]),[347,1008,68],-20,92,20)
 m.block([0,113,H-34],[347,216,68],92,17,.29)
 for(const [x,y,z] of rollers){
  m.tube(spline([[0,y-38,68],[0,y+15,214],[0,y,Math.max(310,z-191)],[0,y,z]],4),[32,32],139,X,.4,20)
  for(const s of both){
   m.rod([0,y,z],[s*215,y,z],19,150)
   m.rod([s*28,y,z],[s*204,y,z],64,86,'roller')
   m.rod([s*202,y,z],[s*213,y,z],45,94)
   m.rod([s*212,y,z],[s*216,y,z],26,178)
  }
 }
 m.rod([0,244,670],[0,244,926],18,147)
 m.rod([0,244,823],[0,244,958],22,75)
 for(const s of both){
   const c=grip(s)
   m.tube([[0,c[1],564],[c[0],c[1],564],add(c,Z,56)],[15,15],87,X,.86,16)
   m.rod(add(c,Z,-62),add(c,Z,63),17,70,'reverse-grip')
   // Pair of accessible plate holders on the low central rail.
   const load=[s*110,-24,172]
   m.rod([0,-24,172],add(load,X,s*70),27,168)
   m.rod(add(load,X,-14),add(load,X,14),148,90)
   m.rod(add(load,X,14*s),add(load,X,22*s),106,109)
   m.rod(add(load,X,22*s),add(load,X,29*s),44,164)
 }
}
function reverse(m,t){
 const a=20*t,P=[0,-548,117],hip=add(P,rotate(Z,-90-a),-548)
 const b={hip,lean:0,reach:0,drop:0,S:s=>add(P,X,197*s)}
 b.legs=both.map(s=>flatLeg(hip,s,25+108*t,18-5*t,77))
 const rail=sub(flip(unpad(add(grip(1),Z))),flip(unpad(grip(1))))
 const arms=both.map(s=>reachTo(b,s,flip(unpad(grip(-s))),rail,s,add(b.S(s),[s*289,50,365]),28))
 avatar(m,b,arms,t)
 recline(m,hip,a,0)
 const map=p=>pad(flip(p))
 moveMeshes(m,map)
 for(const a of arms)near(dist(map(a.hand),grip(-a.s)))
 m.audit={hands:arms.map(a=>map(a.hand)),knees:b.legs.map(l=>map(l.knee)),hip:map(hip)}
}
export function scene({kind:k},t){
 const m=new Model()
 if(k==='reverse')reverse(m,t)
 else{
   const hip=[0,0,117],legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(8),forward(-99),-24))
   const angle=k==='crunch'?17*t:k==='oblique'?54+42*t:k==='band'?106*t:94*t
   const arms=k==='band'?(b,s)=>reachTo(b,s,add(b.hip,[s*229,193,551]),X,-1,add(b.S(s),[s*113,62,-382]),25):
    k==='oblique'?(b,s,dip,from)=>{
      if(s===-1){
        const c=add(mix(legs[0].hip,legs[0].knee,.39),[-90,0,62])
        return reachTo(b,s,from(c),Y,-1,add(b.S(s),[-136,145,-338]),28)
      }
      return reachTo(b,s,add(hip,[s*107,51-dip,779]),X,1,add(b.S(s),[s*211,280,0]),22)
    }:k==='sit'?'fold':'head'
   torso(m,hip,legs,t,{angle,arms,twist:k==='oblique'?38*t:0,neck:5*t})
   moveMeshes(m,pad)
   const spans=k==='band'?m.pose.arms.map(a=>bandHandle(m,{...a,hand:pad(a.hand),rail:rotate(a.rail,-20)},base(a.s))):[]
   const gaps=rollers.map(([,y,z])=>Math.min(...points(m,['leg','shin']).map(p=>Math.hypot(p[1]-y,p[2]-z)-64)))
   assert.ok(gaps.every(x=>x>=-2.5&&x<2),'roller gap '+gaps)
   m.audit={hands:m.pose.arms.map(a=>pad(a.hand)),knees:legs.map(l=>pad(l.knee)),rollerGaps:gaps,lines:spans,seat:m.audit.seat}
 }
 const padGap=Math.min(...points(m,['body','arm','hand']).map(([x,y,z])=>Math.max(Math.abs(x)-215,Math.hypot(y-244,z-681.4)-64)))
 assert.ok(padGap>=0,'upper roller clearance')
 m.audit.upperRoller=padGap
 m.audit.low=minZ(m,['shin','leg','body','arm','hand','shorts'])
 assert.ok(m.audit.low>0,'foot clearance')
 pg03(m)
 return m
}

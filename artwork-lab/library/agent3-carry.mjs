import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {solveLeg} from '../character/articulated.mjs'
import {freeLeg,barFrame,bandHandle} from './agent3-pilot.mjs'
import {equipment,openHands} from './agent3-pressups.mjs'
import {box,dumbbell,bar} from './iron.mjs'

import {batch,finish,torso,close,footIK,xyz} from './agent3-contact.mjs'
export const entries=batch([
 ['farmer carry','farmer',140,15,'One independent short bar per hand. The right sole supports the step as the left foot passes forward.'],
 ['single arm farmer carry','single',-132,15,'One kettlebell in the left hand. Keep the torso level through the forward step.'],
 ['suitcase carry','case',123,13,'Hold one kettlebell at the right side. The opposite foot advances and the free arm swings.'],
 ['frame carry','frame',142,22,'Grip the two side rails of the rigid rectangular frame and step through its open centre.'],
 ['yoke walk','yoke',143,17,'Crosspiece on the upper back. Both hands steady the uprights as the feet alternate.'],
 ['frame deadlift','lift',141,22,'Neutral hands on the same pair of frame rails. Drive through both soles to raise the four loaded corners.'],
 ['axle deadlift','axle',130,16,'A fixed mixed grip on the thick axle. Keep both feet planted until the hips and knees straighten.'],
 ['car deadlift','car',-106,15,'Grip the neutral rails at the end of the hinged vehicle cradle. Both feet stay fixed.'],
 ['crucifix','hammer',163,13,'Hold the hammers by the ends of their shafts. Lift both arms to horizontal on planted feet.'],
 ['wrist roller','roller',133,10,'Both hands on the same roller at shoulder height. Winding the centre rope raises the plate.']
])
export function disc(m,c,axis,R=180,D=26){
 m.group='support'
 const at=d=>add(c,axis,d)
 m.rod(at(-D),at(D),R,79)
 for(const s of both){
   m.rod(at(s*D),at(s*(D+3)),R*.81,103)
   m.rod(at(s*(D+3)),at(s*(D+6)),R*.30,136)
   m.rod(at(s*(D+6)),at(s*(D+9)),R*.12,72)
 }
}
export function bell(m,h,u=Y,r=115){
 const center=add(h,Z,-r-83)
 m.group='support'
 const path=[[-76,-113],[-106,-56],[-92,-15],[-68,0],[68,0],[92,-15],[106,-56],[76,-113]]
 m.tube(path.map(([x,z])=>add(add(h,u,x),Z,z)),16.5,77,X,.98)
 m.oval(center,[r,r,r],93)
 m.rod(add(center,Z,-r-2),add(center,Z,-r+15),r*.48,84)
 return center
}
export function walk(t,lead=-1,lean=1){
 const hip=[0,blend(-108,147,t),906+24*sin(180*t)]
 const b=torso(hip,lean)
 b.legs=both.map(s=>{
   const active=s===lead
   const sole=[s*126,active?blend(-260,312,t):0,active?67*sin(180*t):0]
   return footIK(b,s,sole,0,[s*147,710,484],s*5)
 })
 close(b.legs[lead===1?0:1].sole[2])
 return b
}
export function frameLoad(m,arms){
 m.group='bar'
 const c=add(arms[0].hand,X,341)
 close(dist(arms[1].hand,add(c,X,341)))
 for(const s of both){
   const h=arms[s===1?1:0].hand
   m.rod(add(h,Y,-500),add(h,Y,500),16.5,102)
   for(const a of both)m.rod(add(h,Y,118*a),add(h,Y,500*a),31,132)
   const q=add(c,Y,s*500)
   m.rod(add(q,X,-753),add(q,X,753),27,148)
   for(const a of both)for(const d of [573,636])disc(m,add(q,X,a*d),X,215,30)
 }
}
function carry(k,t){
 const m=new Model(),side=k==='case'?1:-1
 const b=walk(t,k==='single'?1:-1)
 const yoke=k==='yoke',frame=k==='frame',farmer=k==='farmer'
 const rail=add(b.S(1),[-197,-128,11])
 const arms=both.map(s=>{
   if(yoke)return reachTo(b,s,add(rail,[s*558,0,124]),Z,-s,add(b.S(s),[s*368,95,-550]),26)
   if(!frame&&!farmer&&s!==side){
     const u=blend(22,-22,t)
     return swing(b,s,arc(14,79*s),arc(10+u,15*s),Y,-s)
   }
   const w=frame?341:farmer?357:340
   return reachTo(b,s,add(b.hip,[w*s,23,548-Math.sqrt(650**2-(w-197)**2)]),Y,-s,add(b.S(s),[s*250,-250,-98]),23)
 })
 avatar(m,b,arms,t)
 if(frame)frameLoad(m,arms)
 else if(yoke){
    m.group='frame'
    const backs=xyz(m,['body']).filter(p=>Math.abs(p[0])<172&&Math.abs(p[2]-rail[2])<36)
    const ymin=Math.min(...backs.map(p=>p[1]))
    const radius=33
    const crossbar=[0,ymin-radius,rail[2]]
    m.rod(add(crossbar,X,-561),add(crossbar,X,561),radius,93)
    for(const s of both){
       const g=arms[s>0?1:0].hand,base=[g[0],g[1],198+rail[2]-1465],top=add(g,Z,175)
       m.rod(base,top,19,139)
       m.rod(add(rail,X,s*558),add(crossbar,X,s*558),31,108)
       m.block(base,[94,963,65],131,8)
       for(const a of both){
         const q=add(base,Y,a*345)
         m.rod(q,add(q,Z,301),22,156)
         for(const d of [69,135])disc(m,add(q,Z,d),Z,177,30)
       }
    }
    m.rod(add(rail,[-558,0,295]),add(rail,[558,0,295]),18,139)
 }else if(farmer){
    for(const a of arms){
       m.group='bar'
       m.rod(add(a.hand,Y,-503),add(a.hand,Y,503),16.5,147)
       for(const s of both)for(const d of [336,399])disc(m,add(a.hand,Y,s*d),Y,175,29)
    }
 }else bell(m,arms[side>0?1:0].hand)
 return finish(m,{stanceFoot:b.legs[k==='single'?0:1].sole})
}
// Solve from the floor height of the implement to a straight-arm lockout.
function pull(k,t){
 const m=new Model(),axle=k==='axle',car=k==='car',u=1-t,w=axle?267:341
 const lean=(axle?62:54)*u,back=axle?-344:-290
 const dy=u*back-(axle?69*sin(u*180):0)
 const py= axle?137:44
 const dz=Math.sqrt(649**2-(w-197)**2-(py-back-548*sin(axle?62:54))**2)
 const bottom=(axle?225:car?362:215)+dz-548*cos(axle?62:54)
 const z=blend(bottom,938,t)+(axle?41:0)*sin(180*t)
 const b=stance({x:131,dy,height:z,lean,turn:8})
 const S=b.S(1),y=blend(py,axle?147:5,t)+(axle?34:0)*sin(180*t)**2
 let gz=S[2]-Math.sqrt(649**2-(w-197)**2-(y-S[1])**2)
 let gy=y
 if(car)gy=44+3130-Math.sqrt(3130**2-(gz-362)**2)
 const arms=both.map(s=>reachTo(b,s,[s*w,gy,gz],axle?X:Y,axle?s:-s,add(b.S(s),[s*171,-560,-160]),31))
 avatar(m,b,arms,t,{head:-Math.min(33,lean*.55)})
 if(axle){
    bar(m,arms)
    m.rod([-628,y,gz],[628,y,gz],22,96,'axle')
 }else if(car){
    const phi=Math.asin((gz-362)/3130)/rad
    const pin=[0,3174,362]
    const pt=(x,d,h)=>add(pin,rotate([x,d,h],phi))
    m.group='support'
    for(const s of both){
      const g=pt(s*w,-3130,0)
      close(dist(g,arms[s===1?1:0].hand))
      m.rod(pt(s*w,-3290,0),pt(s*w,-2920,0),16.5,75)
      m.rod(pt(s*w,-2920,0),pt(s*629,-2380,0),37,128)
      m.rod(pt(s*629,-2380,0),pt(s*629,0,0),37,128)
      m.block([s*629,3174,175],[113,357,350],118,12)
      for(const d of [-2110,-165]){
         const u=pt(s*666,d,47)
         m.rod(add(u,X,-89),add(u,X,89),293,72)
         m.rod(add(u,X,s*89),add(u,X,s*98),186,141)
         m.rod(add(u,X,s*98),add(u,X,s*106),84,84)
      }
    }
    box(m,pt(0,-1080,219),[1270,2760,456],phi,163,74)
    box(m,pt(0,-1100,591),[1127,1660,442],phi,139,112)
    for(const s of both){
      for(const d of [-1431,-764])box(m,pt(s*561,d,589),[21,592,221],phi,75,10)
      for(const d of [-2210,-182])box(m,pt(s*660,d,45),[37,158,111],phi,108,10)
      for(const d of [-1450,-795])box(m,pt(s*634,d,316),[26,103,23],phi,73,9)
      box(m,pt(s*439,-2460,319),[256,81,91],phi,91,14)
    }
    box(m,pt(0,-1925,596),[937,41,232],phi,76,15)
    box(m,pt(0,-2460,216),[524,51,139],phi,87,9)
    box(m,pt(0,-2468,64),[1270,77,80],phi,99,15)
 }else frameLoad(m,arms)
 if(t===0)close(gz,axle?225:car?362:215)
 return finish(m,{loadHeight:gz})
}
function forearm(k,t){
 const m=new Model(),roller=k==='roller',b=stance({x:187})
 const arms=both.map(s=>roller?reachTo(b,s,[s*197,648,b.S(s)[2]],X,1,add(b.S(s),[s*114,355,-331+60*s*sin(360*t)]),17):
 swing(b,s,arc(19+71*t,s*90),arc(67+23*t,s*90),Z,-s,0,mul(X,s)))
 avatar(m,b,arms,t)
 if(roller){
   const a=arms[0].hand,d=arms[1].hand,c=mix(a,d,.5)
   m.rod(add(a,X,-78),add(d,X,78),19,81)
   for(let j=0;j<2+Math.floor(t*8);j++)m.rod(add(c,X,j*9-50),add(c,X,j*9-42),29,118)
   const p=add(c,Z,-(1230-925*t))
   m.rod(c,p,8,66)
   disc(m,p,Y,149,25)
 }else for(const a of arms){
   m.rod(add(a.hand,Z,-86),add(a.hand,Z,342),16.5,125)
   m.block(add(a.hand,Z,347),[149,91,97],81,9)
 }
 return finish(m)
}
export function scene({kind:k},t){
 if(['lift','axle','car'].includes(k))return pull(k,t)
 if(['hammer','roller'].includes(k))return forearm(k,t)
 return carry(k,t)
}

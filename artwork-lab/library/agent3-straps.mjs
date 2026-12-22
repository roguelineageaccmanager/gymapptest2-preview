import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {solveLeg} from '../character/articulated.mjs'
import {freeLeg,barFrame,bandHandle} from './agent3-pilot.mjs'
import {equipment,openHands} from './agent3-pressups.mjs'
import {box,dumbbell,bar} from './iron.mjs'

import {batch,finish,torso,frame,webbing,wrap,close,footIK,flat,cradle} from './agent3-contact.mjs'
import {scene as dip} from './agent3-dips.mjs'
// Technogym PG10 frame. The strap supports are illustrative and carry no model-specific ratings.
export const entries=batch([
 ['inverted row','rack',153,22,'Heels stay planted. Pull the straight body toward the fixed waist-height bar.'],
 ['suspension inverted row','low',151,24,'Brace both heels. Pull toward two independently anchored handles.'],
 ['suspension row','high',49,15,'Heels support the backward lean. Retract the elbows alongside the ribs.'],
 ['trx row','trx',-56,11,'Two webbing handles share a central anchor. Pull the torso up from a deeper lean.'],
 ['suspended push up','press',170,23,'Toes stay planted and each hand grips one handle. The chest descends between taut straps.'],
 ['suspended fallout','fall',49,19,'Both feet pivot at the toes. Reach forward with straight arms while the handles swing from fixed anchors.'],
 ['suspended reverse crunch','tuck',104,15,'Fixed palms and a sling under each foot. Draw both knees toward the chest.'],
 ['suspended split squat','split',103,12,'Front sole on the ground, rear foot held in a strap. Lower the rear knee.'],
 ['ring dip','rings',154,8,'Both hands on the bottoms of two suspended rings. Feet stay clear as elbows bend.']
])
const H=2290
function row(k,t){
 const m=new Model()
 const low=k==='low'||k==='rack',trx=k==='trx',rack=k==='rack'
 const p=low?blend(9,28,t):trx?blend(33,50,t):blend(42,57,t)
 const y=low?1162:trx?301:204
 const heel=[0,y,0],ankle=add(heel,[0,-76,69])
 const hip=add(ankle,rotate(Z,p-90),869)
 const b=torso(hip,p-90)
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(-p),forward(-p),90))
 const width=rack?331:low?279:238
 const start=low?[0,0,836]:trx?[0,-357,1055]:[0,-300,1171]
 const ay=low?0:trx?275:215
 const dy=(low?0:trx?-44:-55)*t
 const g=add(start,[0,dy,H-start[2]-Math.sqrt((H-start[2])**2+(ay-start[1])**2-(ay-start[1]-dy)**2)])
 const arms=both.map(s=>reachTo(b,s,add(g,X,s*width),X,1,add(b.S(s),[s*(low?300:115),-240,-416]),25))
 wrap(m,b,arms,t,8)
 frame(m,ay,low?-1:1)
 const lines=[]
 if(rack){
   m.group='bar'
   m.rod([-586,0,836],[586,0,836],16.5,72)
   for(const s of both)m.block([s*544,0,836],[57,70,83],98,8)
 }
 for(const a of arms){
   close(dist(a.hand,add(g,X,a.s*width)))
   if(!rack)lines.push(webbing(m,[trx?0:a.s*width,ay,H],a.hand))
 }
 for(const l of b.legs)close(dist(l.heel,add(heel,X,l.s*94)))
 return finish(m,{lines,heel})
}
function press(k,t){
 const m=new Model(),fall=k==='fall',w=fall?262:321
 let p,g,ay,ankle
 if(fall){
   const initial=26,final=5,raise0=-90,raise1=-14
   const goal=(a,v)=>add(add([0,76,205],forward(a),1417),forward(v),643)
   const A=goal(initial,raise0),B=goal(final,raise1)
   ay=(B[1]+A[1])/2+((H-B[2])**2-(H-A[2])**2)/(2*(B[1]-A[1]))
   const anchor=[0,ay,H],length=dist(anchor,A)
   const d0=Math.atan2(A[1]-ay,H-A[2]),d1=Math.atan2(B[1]-ay,H-B[2])
   g=add(anchor,arc(blend(d0,d1,t)/rad),length)
   const v=sub(g,[0,76,205]),r=len(v)
   p=(Math.atan2(v[2],v[1])+Math.acos((r*r+1417**2-648**2)/(2*r*1417)))/rad
 }else{
   ay=1450;g=[0,1450,189]
   p=blend(25.5,7.7,t)
 }
 ankle=[0,76,205]
 const b=torso(add(ankle,forward(p),869),90-p)
 b.legs=both.map(s=>freeLeg(add(b.hip,X,s*94),s,forward(-p,180),forward(-p,180),-90))
 const arms=both.map(s=>reachTo(b,s,add(g,X,s*w),X,1,add(b.S(s),[316*s,-450,68]),24))
 wrap(m,b,arms,t,-10)
 frame(m,ay,1)
 const lines=arms.map(a=>webbing(m,[a.s*444,ay,H],a.hand))
 for(const l of b.legs)close(l.tip[2])
 return finish(m,{lines})
}
function foot(k,t){
 const split=k==='split',m=new Model(),ay=0
 frame(m,ay,-1)
 const a=split?17-10*t:22*t+1
 const sling=s=>[s*(split?128:94),-51+sin(a)*(split?1650:1840),H-160-cos(a)*(split?1650:1840)]
 let b,arms
 if(split){
   const hip=[0,864-97*t,915-335*t]
   b=torso(hip,4+10*t)
   b.legs=[footIK(b,-1,sling(-1),-90,[-147,836,-410]),footIK(b,1,[128,1046,0],0,[153,1357,490])]
   arms=both.map(s=>swing(b,s,[s*.3,-.17,-1],[-s*.52,.89,.23],Z,-s))
 }else{
   const hip=[0,907+244*t,457+125*t]
   b=torso(hip,72+16*t)
   b.legs=both.map(s=>footIK(b,s,sling(s),-90,[116*s,1250,-500]))
   arms=both.map(s=>flat(b,s,[s*245,1532,63]))
 }
 wrap(m,b,arms,t,split?-6:-8)
 if(!split)openHands(m,arms,{width:245})
 const lines=b.legs.slice(0,split?1:2).map(l=>cradle(m,l.sole,l.s,[l.s*(split?128:94),ay,H]))
 for(const l of lines)close(l.span,split?1650:1840)
 return finish(m,{lines})
}
function rings(t){
 const m=dip({lean:12,flex:78,flare:29},t)
 m.meshes=m.meshes.filter(o=>!['frame','bar'].includes(o.group))
 m.lines=m.lines.filter(o=>!['frame','bar'].includes(o.group))
 frame(m,0,-1)
 m.group='bar'
 const lines=[]
 for(const {hand} of m.pose.arms){
    const c=add(hand,Z,105)
    const ring=Array.from({length:49},(_,j)=>add(c,[0,105*sin(j*7.5),-105*cos(j*7.5)]))
    m.tube(ring,16.5,80,X,1,20)
    const top=ring[24],anchor=[hand[0],0,H]
    m.rod(top,anchor,11,67)
    m.oval(anchor,[22,22,22],81)
    close(dist(ring[0],hand))
    lines.push({anchor,top,span:dist(top,anchor)})
 }
 return finish(m,{lines})
}
export function scene({kind:k},t){
 if(k==='rings')return rings(t)
 if(k==='split'||k==='tuck')return foot(k,t)
 if(k==='press'||k==='fall')return press(k,t)
 return row(k,t)
}

import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {solveLeg} from '../character/articulated.mjs'
import {freeLeg,barFrame,bandHandle} from './agent3-pilot.mjs'
import {equipment,openHands} from './agent3-pressups.mjs'
import {box,dumbbell,bar} from './iron.mjs'
import {batch,finish,torso,close,footIK,xyz,frame,wrap,flat,webbing} from './agent3-contact.mjs'
import {scene as press} from './agent3-pressups.mjs'
import {disc,bell} from './agent3-carry.mjs'
import {recline,ballModel} from './agent3-supine.mjs'


import {open} from './agent3-flexarms.mjs'
import {lineBody} from './agent3-power.mjs'
export const entries=batch([
 ['handstand push ups','wall',61,10,'Heels slide against the wall. Both palms stay fixed as the head approaches the floor.'],
 ['handstand walk','walk',118,13,'Inverted balance. Step the right hand forward over a fixed supporting palm.'],
 ['wall walk','climb',121,13,'Feet climb the wall. Walk the hands back along the floor toward the inverted position.'],
 ['inchworm','inch',112,14,'Keep the legs straight. Walk both hands forward from a deep fold to a plank.'],
 ['bear crawl','bear',125,21,'The lifted hand and opposite foot step through while the other palm and toes support the body.'],
 ['spider crawl','spider',117,23,'Stay low on the palms. Bring the right knee around the outside toward the right elbow.'],
 ['groiners','hop',129,24,'Jump both feet from the plank to outside the hands. Both palms remain planted.'],
 ['push up to side plank','side',97,11,'After the press, roll to the left palm and the outside edge of the foot. The free arm reaches up.']
])
function hands(m,arms,heights,reverse=false){
 const pieces=[]
 for(const [i,a] of arms.entries()){
   const q=new Model()
   openHands(q,[a],{width:221,H:heights[i]})
   if(reverse)moveMeshes(q,([x,y,z])=>[x,2*a.wrist[1]-y,z])
   pieces.push(q)
 }
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 for(const q of pieces){m.meshes.push(...q.meshes);m.lines.push(...q.lines)}
}
function inversion(k,t){
 const m=new Model(),climb=k==='climb',walk=k==='walk',wall=k==='wall'
 const lift=walk?27*sin(180*t):0
 const z=wall?631-275*t:walk?624:625
 const p=climb?17.241-99*t:wall?-97:-90
 const S=[0,climb?76+1417*cos(p):0,z]
 const b=torso(add(S,forward(p),-548),90-p)
 b.legs=both.map(s=>freeLeg(add(b.hip,X,s*94),s,mul(forward(p),-1),mul(forward(p),-1),climb?-90:wall?131:118,s*4*(climb?0:1)))
 const heights=[0,lift]
 const arms=both.map((s,i)=>flat(b,s,[s*(wall?278:211),S[1]+(wall?81:walk?(s===1?96-192*t:0):42),63+heights[i]],
  [s*(wall?.34:.76),wall?1:-1,.12],Z,wall?mul(Y,-1):Y))
 wrap(m,b,arms,t,climb?-21:wall?7:-10)
 hands(m,arms,heights,!climb)
 const head=Math.min(...xyz(m,['body']).map(p=>p[2]))
 assert.ok(head>0)
 let face=null
 if(!walk){
   const f=climb?-1:1
   const pts=xyz(m,['shin'])
   face=f*Math.max(...pts.map(p=>p[1]*f))
   m.group='support'
   m.block([0,face+f*20,1116],[927,40,2232],195,7)
   assert.ok(xyz(m,['body','leg','shorts']).every(p=>f*(p[1]-face)<0),'wall penetration')
 }
 return finish(m,{face,head,heights})
}
function crawl(k,t){
 const m=new Model(),bear=k==='bear',hop=k==='hop',inch=k==='inch',spider=k==='spider'
 const toe=forward(-90),peak=sin(180*t)
 let b,y,w=246,step=0
 if(inch){
   const p=blend(75,17.4,t),v=Math.asin((615-205-869*sin(p))/548)/rad
   const hip=add([0,76,205],forward(p),869)
   b=torso(hip,90-v)
   b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,mul(forward(p),-1),mul(forward(p),-1),-90))
   y=b.S(1)[1]+7
 }else if(bear){
   const hip=[0,648+143*t,651+17*peak]
   b=torso(hip,96)
   b.legs=both.map(s=>{
     const q=s===1?1:t
     const f=s===1?352:79+599*t
     return footIK(b,s,[s*139,f,205+81*sin(180*q)],-90,[s*241,1098,61])
   })
   y=1263;step=48*peak
 }else if(spider){
   b=lineBody(268)
   const tip=[94+326*t,734*t,217*t]
   b.legs[1]=footIK(b,1,add(tip,toe,-205),-90,[1750,1225,321])
   y=1387;w=269
 }else{
   const hip=[0,902+177*t,454+235*t+8*peak]
   b=torso(hip,72+24*t)
   b.legs=both.map(s=>{
     const a=-90+90*t,tip=[s*(94+343*t),1574*t,161*peak]
     return footIK(b,s,add(tip,forward(a),-205),a,[s*(145+550*t),1461,-367],0)
   })
   y=1508;w=209
 }
 const arms=both.map(s=>flat(b,s,[s*w,y+(bear&&s===1?-179+303*t:0),63+(s===1?step:0)],[s*.54,-1,.19]))
 wrap(m,b,arms,t,-18)
 hands(m,arms,[0,step])
 if(spider)for(const o of m.meshes)if(o.verts.some(v=>v[2]<-1))throw Error(o.group+' below '+Math.min(...o.verts.map(p=>p[2]))+' '+b.legs[1].knee)
 return finish(m,{palms:arms.map(a=>a.wrist),tips:b.legs.map(l=>l.tip)})
}
function side(t){
 const u=Math.max(0,(t-.5)*2),m=new Model()
 const z=638-398*sin(180*Math.min(1,2*t))
 if(!u)return press({cfg:{width:242,offset:-77,low:234,flare:.46}},sin(180*t*2))
 const roll=-83*u
 // Solve the pitch against the lower foot edge as the shoulder girdle turns.
 function pose(p){
   const axis=forward(p),right=eye(X,axis,roll),S=[-242+197*right[0]+45*(1-u),1430+197*right[1],z+197*right[2]]
   const hip=add(S,axis,-548),b=torso(hip,90-p)
   b.S=s=>add(S,right,197*s)
   b.legs=both.map(s=>{
     const h=add(hip,right,94*s),knee=add(h,axis,-434),ankle=add(knee,axis,-435)
     const toe=eye(mul(Z,-1),axis,roll),normal=eye(Y,axis,roll)
     const sole=add(ankle,normal,-76)
     return {hip:h,s,knee,ankle,sole,toe,normal,tip:add(sole,toe,205),heel:add(sole,toe,-69),flex:0}
   })
   return b
 }
 function model(p){
   const b=pose(p),q=new Model()
   const arms=[flat(b,-1,[-242,1344,63]),swing(b,1,forward(-90+180*u,90),forward(-90+180*u,90),Y,1)]
   wrap(q,b,arms,t,-10)
   const tf=v=>add(b.hip,eye(sub(v,b.hip),forward(p),roll))
   moveMeshes(q,tf,['body'])
   for(const o of q.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(tf)
   const floor=Math.min(...xyz(q,['shin']).map(v=>v[2]))
   return {b,q,arms,floor}
 }
 let p=18+15*u,current
 for(let i=0;i<5;i++){
   current=model(p)
   if(Math.abs(current.floor)<.02)break
   p+=current.floor/(1417*cos(p)*rad)
 }
 const {q,arms,floor}=current
 close(floor,0,.2)
 const hand=new Model()
 openHands(hand,[arms[0]],{width:242})
 const right=new Model()
 open(right,[arms[1]])
 q.meshes=q.meshes.filter(o=>o.group!=='hand').concat(hand.meshes,right.meshes)
 q.lines=q.lines.filter(o=>o.group!=='hand').concat(hand.lines,right.lines)
 return finish(q,{support:arms[0].hand,roll})
}
export function scene({kind:k},t){
 if(k==='side')return side(t)
 if(['wall','walk','climb'].includes(k))return inversion(k,t)
 return crawl(k,t)
}

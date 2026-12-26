// Guide steps by exact ID. True support geometry for the two bridge variations,
// calf ledge, pin starts and suspended bar. The Jefferson and suitcase bars
// run lengthwise with the feet, so the wrist targets use the world Y axis.
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,unit,len} from '../renderer/geometry.mjs'
import {stance,avatar,both,blend,cos,sin,reachTo,rotate,moveMeshes,eye,rest} from './athlete.mjs'
import {checkIron} from './iron.mjs'
import {flat,catches} from './agent2-bb-support.mjs'
import {family,mount,back,foot,axialBar,stepBlock} from './agent2-bb-core.mjs'
export const entries=family([
 ['barbell glute bridge',59,34,{bridge:true}],
 ['barbell hack squat',43,20,{hack:true}],
 ['barbell seated calf raise',129,11,{calf:true}],
 ['barbell side bend',20,13,{side:true}],
 ['good morning off pins',145,19,{pins:true}],
 ['hanging bar good morning',152,20,{hang:true}],
 ['hip thrust',141,21,{bridge:true,supported:true}],
 ['jefferson squats',114,20,{straddle:true}],
 ['one arm side deadlift',110,21,{one:true}],
 ['seated barbell twist',163,22,{twist:true}]
])
function bridge(m,t,raised){
 const lean=raised?blend(-53,-90,t):blend(-90,-115,t)
 // Anchor the scapular contact point to the bench edge or to the floor.
 const point=[0,raised?-441:-455,raised?452:0],local=[0,-119,447]
 if(!raised)point[2]=-4.7+10*t+22.5*t*t
 const hip=sub(point,rotate(local,lean))
 const b=stance({hip,lean,foot:s=>foot(s*148,raised?455:581,0,0,[s*216,539,1048],s*7)})
 const center=add(hip,[0,24,raised?170-15*t:201-54*t])
 if(raised){
   flat(m,-559,true)
 }else{
   m.group='support'
   m.block([0,-84,-7],[668,1840,14],173,7)
 }
 m.group='bar'
 m.rod(add(center,X,-193),add(center,X,193),43,98)
 assert(len(sub(add(hip,rotate(local,lean)),point))<.001)
 return mount(m,b,t,center,raised?307:264,[315,172,78],{head:raised?20:29*t})
}
function calf(m,t){
 const a=blend(-11,27,t),h=112
 const b=stance({hip:[0,-391,555],lean:9,foot:s=>foot(s*128,0,h,a,[s*161,223,869],s*6)})
 flat(m,b.hip[1]-319)
 stepBlock(m,0,186,h,540,95)
 const {hip,knee}=b.legs[1],p=mix(knee,hip,.18)
 const center=[0,p[1],p[2]+85]
 m.group='bar'
 m.rod(add(center,X,-194),add(center,X,194),31,91)
 return mount(m,b,t,center,289,[281,-187,-355],{radius:137,half:951,head:5})
}
function rack(m,t,hang){
 const lean=blend(hang?78:76,1,t)
 const b=stance({hip:[0,-325*(1-t),blend(831,937,t)],x:155,lean})
 const c=back(b,true),level=831+512*cos(hang?78:76)+120*sin(hang?78:76)
 const top=2363,y0=-325+512*sin(hang?78:76)-120*cos(hang?78:76)
 m.group='frame'
 for(const s of both){
   const x=s*559
   m.block([x,35,37],[98,1406,74],149)
   m.block([x,-420,top/2],[81,66,top],156)
   m.tube([[x,-254,64],[x,-420,382]],27,157,X,.47)
   for(let j=0;j<7;j++)m.rod([x,-389,level-257+85*j],[x,-381,level-257+85*j],11,82)
   for(const y of [-610,681])m.block([x,y,28],[111,89,56],72)
   if(hang){
     m.block([x,6,top-28],[72,912,56],137)
     m.tube([[x,-420,top-382],[x,-124,top-46]],27,165,X,.44)
     // A folded strap retains its length as the bar rises away from its cradle.
     const anchor=[x,y0,top-21],sling=[x,c[1],c[2]-22]
     const length=top-level+1,d=len(sub(anchor,sling))
     assert(d<=length+.01)
     const deflection=Math.sqrt(Math.max(0,length**2-d**2))*.5
     const middle=add(mix(anchor,sling,.5),unit([0,anchor[2]-sling[2],sling[1]-anchor[1]]),deflection)
     m.rod(add(anchor,X,-49),add(anchor,X,49),20,73)
     m.tube([anchor,middle,sling],[21,7],74,X,.38)
     m.rod(add(add(c,X,x),X,-27),add(add(c,X,x),X,27),27,79)
   }else{
     m.block([x,17,level-47],[73,916,64],131)
     m.tube([[x,-408,level-341],[x,-140,level-47]],25,148,X,.46)
     m.block([x,449,level-24],[62,50,106],103)
   }
 }
 catches(m,559,top)
 m.block([0,-421,top-35],[1126,77,69],156)
 m.block([0,-423,42],[1126,72,76],131)
 return mount(m,b,t,c,429,[355,-274,-490],{head:-Math.min(26,lean*.41),radius:170})
}
function trunk(m,t,twist){
 const b=stance(twist?{hip:[0,-367,555],x:244}: {x:196})
 if(twist)flat(m,b.hip[1]-319)
 const axis=twist?Z:Y,center=back(b)
 mount(m,b,t,center,451,[357,-212,-452],{radius:107,half:949})
 const world=p=>add(b.hip,eye(sub(p,b.hip),axis,(twist?-47:29)*t))
 const body=p=>{
   const d=sub(p,b.hip)
   const f=Math.min(1,Math.max(0,(d[2]-18)/290))
   const g=twist?Math.min(1,Math.max(0,(674-d[2])/75)):1
   return add(b.hip,eye(d,axis,(twist?-47:29)*t*f*g))
 }
 moveMeshes(m,body,['body'])
 moveMeshes(m,world,['arm','hand','bar'])
 for(const a of m.pose.arms){
   for(const k of ['S','elbow','wrist','hand'])a[k]=world(a[k])
   for(const k of ['rail','direction'])a[k]=sub(world(add(b.hip,a[k])),b.hip)
 }
 m.pose.shaft=world(center)
 checkIron(m)
 return m
}
function suitcase(m,t){
 const y=blend(-297,0,t),lean=blend(55,0,t),dx=121,barY=75
 const dz=Math.sqrt(649**2-dx**2-(barY-y-548*sin(lean))**2)
 const h=blend(225+dz-548*cos(lean),937,t)
 const b=stance({hip:[0,y,h],x:133,lean})
 const c=[318,barY,b.S(1)[2]-dz]
 axialBar(m,c,Y,[0])
 const arms=[rest(b,-1),reachTo(b,1,c,Y,-1,add(b.S(1),[254,-229,-210]),28)]
 avatar(m,b,arms,t,{head:-lean*.5})
 checkIron(m,[1])
 return m
}
function jefferson(m,t){
 const y=-135*(1-t),angle=36,x=231
 const b=stance({hip:[0,y,459+462*t],lean:0,foot:s=>foot(s*x,s*40,0,0,[s*582,341,391],s*34)})
 const span=218,center=[0,y,0],pivot=b.hip
 const world=p=>add(pivot,eye(sub(p,pivot),Z,angle))
 const S=b.S
 b.S=s=>world(S(s))
 const dy=span-b.S(1)[1]+y
 center[2]=b.S(1)[2]-Math.sqrt(645**2-dy**2-b.S(1)[0]**2)
 axialBar(m,center,Y,[-span,span],181)
 const arms=both.map(s=>reachTo(b,s,add(center,Y,s*span),Y,-s,add(b.S(s),[s*183,-114,-194]),29))
 avatar(m,b,arms,t)
 moveMeshes(m,p=>add(pivot,eye(sub(p,pivot),Z,angle*Math.min(1,Math.max(0,(p[2]-pivot[2])/364)))),['body'])
 checkIron(m)
 return m
}
function hack(m,t){
 const lean=15*t,y=-206*t,barY=y-161
 const dz=Math.sqrt(648**2-(312-197)**2-(barY-y-548*sin(lean))**2)
 const z=blend(935,413+dz-548*cos(lean),t)
 const b=stance({x:157,lean,hip:[0,y,z]})
 return mount(m,b,t,[0,barY,b.S(1)[2]-dz],312,[240,263,-186],{palm:1})
}
export function scene(e,t){
 const m=new Model()
 if(e.bridge)return bridge(m,t,e.supported)
 if(e.pins||e.hang)return rack(m,t,e.hang)
 if(e.calf)return calf(m,t)
 if(e.one)return suitcase(m,t)
 if(e.straddle)return jefferson(m,t)
 if(e.twist||e.side)return trunk(m,t,e.twist)
 if(e.hack)return hack(m,t)
 throw Error(e.id)
}

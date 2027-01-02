import {Model,add,X,Y} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,arc,blend,swing,rest,reachTo} from './athlete.mjs'
import {squatLoad} from './squats.mjs'
import {dumbbell,checkIron} from './iron.mjs'
const sets=[
 ['barbell lunge',{bar:true}],['barbell walking lunge',{bar:true,walk:true}],
 ['dumbbell lunges',{db:true}],['dumbbell reverse lunge',{db:true,reverse:true}],
 ['reverse lunge',{reverse:true}],['walking lunge',{walk:true}],
 ['bodyweight split squat',{split:true}],['front foot elevated split squat',{split:true,front:120}],
 ['elevated back lunge',{bar:true,front:116,reverse:true}],
 ['bulgarian split squat',{split:true,rear:418}],['rear foot elevated split squat',{split:true,rear:297}],
 ['split squat with dumbbells',{db:true,split:true,rear:407}],
 ['crossover reverse lunge',{reverse:true,cross:241}],['curtsy lunge',{reverse:true,cross:177}],
 ['barbell side split squat',{bar:true,side:true}],['lateral lunge',{side:true}],['cossack squat',{side:true,wide:true}],
 ['barbell step up',{bar:true,step:378}],['dumbbell step ups',{db:true,step:408}],
 ['step up',{step:361}],['single leg box step up',{step:475,one:true}],['step up with knee raise',{step:414,knee:true}],
 ['scissors jump',{jump:true}],['split jump',{jump:true,scissor:true}],['split squats',{jump:true,land:true}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.side?158:cfg.bar?57:cfg.cross?cfg.cross>200?-28:-16:cfg.rear?110:cfg.walk?63:119,elevation:cfg.side?14:cfg.step?17:13}}))
function block(m,center,width,depth,z){
 m.group='support'
 const at=h=>[center[0],center[1],h]
 m.block(at(z/2),[width-32,depth-32,z],140,21)
 m.block(at(z-15),[width,depth,30],74,9)
 m.block(at(14),[width-4,depth-4,28],93,9)
}
function shoe(x,y,level,pitch,pole,turn=0){
 const f=[sin(turn),cos(turn),0]
 return {sole:add([x,y,level+205*sin(pitch)],f,205*(1-cos(pitch))),normal:add([0,0,cos(pitch)],f,sin(pitch)),toe:add([0,0,-sin(pitch)],f,cos(pitch)),kneePole:pole}
}
function stairs(m,c,t){
 const h=c.step
 block(m,[0,426],720,505,h)
 const y=blend(-73,344,t)
 const z=blend(920,935+h,t)
 const foot=s=>{
   if(s===1)return shoe(135,342,h,0,[197,807,680+h])
   const yRear=c.knee?blend(-106,555,t):c.one?blend(-106,23,t):blend(-106,327,t)
   return shoe(-136,yRear,(c.knee?432+h:c.one?h+107:h)*t+107*sin(180*t),c.knee?17*t:12*sin(180*t),[-143,y+465,z-148])
 }
 return stance({hip:[0,y,z],lean:blend(18,1,t),foot})
}
function side(c,t){
 const spread=c.wide?573:534
 const x=c.wide?spread:blend(179,spread,t)
 const shift=(c.wide?223:188)*t
 const h=blend(c.wide?786:915,c.wide?371:515,t)
 return stance({hip:[shift,-181*t,h],lean:blend(3,c.wide?24:31,t),foot:s=>
   shoe(s*x,0,0,0,[s*(x+161),465,561],s*(c.wide?33:15))})
}
function lunge(m,c,t){
 const level=c.front||0,high=c.rear||0
 const f=c.walk?382:327,r=c.cross?-393:c.rear?-482:-539
 const stride=f-r
 const peak=c.rear?853:c.front?825:836
 const fy=c.split||c.jump&&!c.land?f:c.reverse?0:stride*t
 const ry=c.split||c.jump&&!c.land?r:c.reverse?-stride*t:0
 const hint=c.split||c.jump&&!c.land?1:t
 const y=fy-f*hint
 const x=c.cross?c.cross*t*.51:0
 let z=blend(c.split?peak:935+level,c.rear?584:c.cross?602:531+level*.38,t)
 const frontX=c.cross?106:143
 let rearX=c.cross?blend(-145,c.cross,t):-124
 let pitch=c.rear?68:c.split?blend(42,68,t):63*t
 if(c.jump&&!c.land){
   z=blend(529,1012,t)
   pitch=blend(62,21,t)
   rearX=-142
 }
 const lift=c.jump&&!c.land?205*t:0
 const contact=c.split?0:Math.max(0,68*sin(180*t))
 const frontSole=level+lift+(c.reverse?0:contact)
 const rearSole=high+lift+(c.reverse?contact:0)+(!c.split?level*(1-t):0)
 if(c.front)block(m,[0,fy+74],530,472,level)
 if(c.rear)block(m,[0,ry+218],636,314,c.rear)
 const foot=s=>s===1?shoe(frontX,fy,frontSole,c.jump&&!c.land?21*t:0,[frontX+41,fy+261,z-27],7):
   shoe(rearX,ry,rearSole,pitch,[c.cross?-162:-143,y+313,68],c.cross?-8:0)
 return stance({hip:[x,y,z],lean:blend(2,c.rear?19:12,t),foot})
}
export function scene({cfg:c},t){
 const m=new Model()
 const b=c.step?stairs(m,c,t):c.side?side(c,t):lunge(m,c,t)
 const arms=c.bar?squatLoad(m,b,{},t):both.map(s=>{
   if(c.db)return swing(b,s,arc(19,s*78),arc(7,s*28),Y,-s)
   if(c.walk||c.split&&c.rear)return reachTo(b,s,add(b.hip,[s*173,40,67]),Y,-s,add(b.S(s),[s*205,-325,-175]),27)
   if(c.step||c.jump||c.reverse&&!c.cross){
     const f=c.jump?c.scissor?t:1-t:t
     const a=s>0?blend(8,-38,f):blend(-15,49,f)
     return swing(b,s,arc(a,s*9),arc(a+66),X,1)
   }
   if(c.cross&&s<0)return rest(b,s)
   return swing(b,s,arc(34,s*14),arc(131,s*-32),X,1)
 })
 if(c.db)for(const a of arms)dumbbell(m,a)
 avatar(m,b,arms,t,{head:-b.lean*.58})
 if(c.bar||c.db)checkIron(m)
 return m
}

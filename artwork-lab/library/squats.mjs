import {Model,add,X,Y} from '../renderer/geometry.mjs'
import {stance,avatar,both,blend,rotate,reachTo,swing,arc,sin,cos} from './athlete.mjs'
import {dumbbell,bar,checkIron,box,bench} from './iron.mjs'
import {equipment} from './hinge.mjs'
const sets=[
 ['back squat',{angle:32}],['barbell back squat',{angle:34,grip:793}],['low bar back squat',{low:true,angle:43}],
 ['high bar back squat',{angle:26,depth:465}],['narrow stance squats',{width:111,angle:28}],['wide stance barbell squat',{width:289,angle:33}],
 ['olympic squat',{angle:24,depth:404,width:175}],['pause squat',{angle:30,depth:453,grip:778}],
 ['cyclist squat',{width:103,angle:19,heel:13,depth:453}],['front squat (clean grip)',{front:true,angle:20,depth:455}],
 ['frankenstein squat',{arms:true,front:true,angle:21,depth:476}],['jerk dip squat',{front:true,angle:6,depth:789}],
 ['overhead squat',{overhead:true,angle:24,depth:431,width:181}],
 ['speed squats',{angle:31,depth:538,grip:864}],['squat with bands',{bands:true,angle:36}],['squat with chains',{chains:true,angle:37}],
 ['box squat',{seat:true}],['speed box squat',{seat:true,depth:600,angle:34}],
 ['box squat with bands',{seat:true,bands:true}],['box squat with chains',{seat:true,chains:true}],
 ['reverse band box squat',{seat:true,reverse:true}],['reverse band power squat',{reverse:true,low:true,width:224}],
 ['front box squat',{seat:true,front:true,angle:24}],
 ['dumbbell squat',{db:true}],['dumbbell squat to a bench',{db:true,seat:true,bench:true}],
 ['bodyweight squat',{free:true,head:true,angle:30}],['sit squats',{free:true,depth:678,angle:28}],
 ['barbell good morning',{fold:76}],['good morning',{fold:69,low:true}],
 ['stiff leg barbell good morning',{fold:84,straight:true}],['seated good morning',{fold:65,seated:true}],
 ['standing barbell calf raise',{calf:true}],['standing dumbbell calf raise',{db:true,calf:true}],
 ['rocking standing calf raise',{calf:true,rock:true}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.calf?64:cfg.reverse?155:cfg.db?125:cfg.fold?62:cfg.free?123:cfg.front?128:cfg.width>200?146:48,elevation:cfg.fold?19:cfg.calf?8:16}}))
export function squatLoad(m,b,c,t){
 const front=c.front,over=c.overhead
 const center=front?add(b.S(1),[-197,18,56]):over?add(b.S(1),[-197,-16-66*t,564]):add(b.hip,rotate([0,c.low?-127:-97,c.low?513:578],b.lean))
 const span=(c.grip??(over?994:front?730:c.low?862:736))/2
 const arms=both.map(s=>{
   const pole=add(b.S(s),rotate(front?[s*130,510,110]:over?[s*250,-168,235]:[s*375,-228,-469],b.lean))
   return reachTo(b,s,add(center,X,s*span),X,1,pole,30)
 })
 if(c.arms){
   const begin=m.meshes.length
   bar(m,arms)
   m.meshes=m.meshes.filter((o,i)=>i<=begin||o.tag!=='grip')
   return both.map(s=>swing(b,s,[s*.04,1,.025],[s*.06,1,.06],X,-s))
 }
 const p=bar(m,arms)
 if(c.bands||c.chains||c.reverse)equipment(m,{...c,chainLinks:31},p,2195)
 return arms
}
function seat(m,y,z,flat){
 if(flat){
   bench(m,[0,y,z+103],0,false)
 }else{
   m.group='support'
   m.block([0,y,z-39],[511,427,78],82,19)
   m.block([0,y,z/2-36],[464,386,z-74],147,14)
   for(const s of both)m.block([s*209,y,22],[66,398,44],78)
 }
}
export function scene({cfg:c},t){
 const m=new Model()
 const x=c.width|| (c.seated?211:c.db?132:166),base=c.calf&&!c.rock?83:0
 const depth=c.depth||(c.seat?558:494)
 const lean=c.fold?c.fold*t:(c.angle??(c.seat?39:c.low?42:c.calf?0:30))*t
 const back=c.fold?c.straight?185:267:c.seat?343:c.front?187:c.heel?189:c.calf?0:c.low?315:247
 const dy=c.seated?-414:-t*back
 const heel=c.heel||0,a=c.calf?(c.rock?blend(-12,23,t):27*t):heel
 const length=a<0?-69:186,turn=c.calf?4:x>205?25:10
 const soleZ=base+length*sin(a)
 const top=base+76+Math.sqrt(864**2-(x-94)**2)+length*sin(heel)
 const z=c.seated?563:c.calf?top+length*sin(a)+76*(cos(a)-1)-5:c.fold?blend(top,c.straight?908:849,t):blend(top,depth,t)
 const foot=s=>{
   const f=[s*sin(turn),cos(turn),0]
   const sole=add([s*x,0,soleZ],f,length*(1-cos(a)))
   return {sole,normal:add([0,0,cos(a)],f,sin(a)),toe:add([0,0,-sin(a)],f,cos(a)),kneePole:[s*(x+(x>210?227:c.db?16:70)),437,651]}
 }
 const b=stance({hip:[0,dy,z],lean,foot,reach:c.front?73:0,drop:c.front?-16:0})
 if(heel)box(m,[0,0,soleZ-39],[550,406,76],heel,115)
 if(base)m.block([0,143,base/2],[560,139,base],99)
 if(c.seat||c.seated)seat(m,c.seated?dy:-back-49,(c.seated?563:depth)-109,c.bench)
 let arms
 if(c.free)arms=both.map(s=>c.head?reachTo(b,s,add(b.hip,rotate([s*93,-61,703],lean)),rotate(Y,lean),-s,add(b.S(s),[s*510,-65,0]),31):
    swing(b,s,arc(25+68*t,s*9),arc(33+62*t),X,1))
 else if(c.db){
   arms=both.map(s=>swing(b,s,arc(19,s*84),arc(5,s*39),Y,-s))
   for(const a of arms)dumbbell(m,a,true)
 }else arms=squatLoad(m,b,c,t)
 avatar(m,b,arms,t,{head:-Math.min(33,lean*.71)})
 if(!c.free&&!c.arms)checkIron(m)
 return m
}

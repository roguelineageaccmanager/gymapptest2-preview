// Guide steps by exact ID. Push press drive reference https://mail.catalystathletics.com/exercise/87/Push-Press/
// The receiver is shown before recovery so split, power and squat catches remain distinguishable.
import {Model,add,X,Y,Z,mix} from '../renderer/geometry.mjs'
import {stance,blend,sin,both} from './athlete.mjs'
import {adjustable} from './agent2-bb-support.mjs'
import {family,phase,foot,splitLegs,mount,rack,back,pressPath} from './agent2-bb-core.mjs'
export const entries=family([
 ['barbell thruster',132,11,{thruster:true,w:355}],
 ['bradford/rocky presses',142,19,{brad:true,seated:true,w:438}],
 ['heaving snatch balance',43,15,{deep:true,behind:true,fixed:true,w:496}],
 ['jerk balance',130,7,{split:true,balance:true,w:357}],
 ['power jerk',141,12,{power:true,w:322}],
 ['push press',126,14,{push:true,w:339}],
 ['push press behind the neck',44,13,{push:true,behind:true,w:386}],
 ['seated barbell press',136,17,{seated:true,w:387}],
 ['snatch balance',38,11,{deep:true,behind:true,w:486}],
 ['split jerk',128,6,{split:true,w:347}],
 ['squat jerk',136,14,{deep:true,w:364}],
 ['standing barbell press behind neck',36,16,{behind:true,strict:true,w:411}],
 ['standing bradford press',145,14,{brad:true,w:369}],
 ['z press',126,21,{floor:true,w:358}]
])
export function scene(e,t){
 const m=new Model(),{seated,floor,brad,behind,w,thruster,push,balance,split,power,deep,strict}=e
 const u=phase(t,.39,1),v=phase(t,0,.42),travel=phase(t,.2,.96)
 const jerk=deep||split||power
 const k=brad?(t<.5?t*2:2-2*t):thruster?phase(t,.47,1):push?phase(t,.28,1):jerk?travel:t
 const rear=behind||brad&&t>.5
 const high=seated||floor||strict||brad
 const width=high?196:thruster?181:e.fixed?187:blend(126,deep?193:power?171:139,u)
 const dip=thruster?1-phase(t,0,.56):push?1-v:!jerk?0:1-v
 const step=balance?.19+.81*u:u
 const catchZ=deep?445:power?744:split?707:935
 const lean=(deep?20:power?11:split?4:0)*u+(thruster?20:4)*dip+(rear?3:-4)*(1-k)
 const z=seated?560:floor?103:935-(thruster?498:balance?133:138)*dip+(catchZ-935)*u-(balance?140*(1-u):0)
 const y=seated?-374:floor?0:-(deep?191:power?121:split?23:0)*u-(thruster?191:62)*dip
 const front=!high&&!behind
 const b=stance({hip:[0,y,z],lean,reach:front?71*(1-k):0,drop:-12-19*k,foot:s=>{
   if(floor)return {sole:[s*222,930,69],normal:[0,-1,0],toe:Z,kneePole:[s*210,465,580]}
   if(seated)return foot(s*width,20,0,0,[s*234,162,1000],s*12)
   if(split){
     // The balance drill starts in a short split with the trailing toe already planted.
     if(balance&&s<0)return foot(-139,-801,0,58,[-177,270,205],-6)
     return splitLegs(width,step,balance?0:39*sin(180*u))(s)
   }
   return foot(s*width,0,!e.fixed&&(power||deep)?32*sin(180*u):0,0,[s*(width+108),425,600],s*12)
 }})
 if(seated)adjustable(m,b,brad)
 const S=b.S(1)
 const start=rear?brad?add(S,[-197,-126,144]):back(b):front?rack(b):add(S,[-197,165,83])
 const path=pressPath(b,w,start,k*(brad&&!seated?.76:1),rear)
 // On the Bradford transition use one shared apex even for the short arc.
 if(brad&&!seated&&k>.54)path[1]=blend(rear?-132:190,8,(k-.54)/.46)
 const pole=front?mix([133,496,46],[490,128,-312],phase(k,0,.29)):
   rear?[443,-115,-428]:[423,197,-356]
 return mount(m,b,t,path,w,pole,{radius:high?136:push?158:deep&&behind?147:195,half:high?978:1100,
   head:rear?5:-9*(1-k),limit:30})
}

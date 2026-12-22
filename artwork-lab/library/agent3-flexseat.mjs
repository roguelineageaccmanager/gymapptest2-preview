// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {open,send,reach,near,level} from './agent3-flexarms.mjs'
export const entries=[
 {"id":"chin to chest stretch","k":10,"view":{"yaw":104,"elevation":11},"support":"Seated with the hands behind the head. Chin approaches the chest."},
 {"id":"dancer's stretch","k":11,"view":{"yaw":202,"elevation":22},"support":"Left leg extended, right foot crosses the knee, right palm behind the hip. The torso turns toward the bent leg."},
 {"id":"groin and back stretch","k":17,"view":{"yaw":141,"elevation":25},"support":"Both soles together. Hands behind the head and elbows descend between thighs."},
 {"id":"peroneals stretch","k":37,"view":{"yaw":121,"elevation":22},"support":"A flat strap loops over the right forefoot. The inside edge rises during inversion."},
 {"id":"posterior tibialis stretch","k":38,"view":{"yaw":145,"elevation":22},"support":"Strap over the right forefoot. The outer edge rises during eversion."},
 {"id":"seated calf stretch","k":43,"view":{"yaw":112,"elevation":14},"support":"Left foot flat. The right heel stays down as a strap draws the toes toward the shin."},
 {"id":"seated floor hamstring stretch","k":44,"view":{"yaw":122,"elevation":19},"support":"Left foot folded against the inner right leg. Reach both hands toward the right ankle."},
 {"id":"seated hamstring and calf stretch","k":48,"view":{"yaw":128,"elevation":14},"support":"Long seated legs and a strap around the ball of the right foot. Pull both ends toward the torso."},
 {"id":"seated overhead stretch","k":49,"view":{"yaw":96,"elevation":24},"support":"Soles together and right hand beside the hip. Left hand behind the head during the side bend."},
 {"id":"the straddle","k":69,"view":{"yaw":159,"elevation":29},"support":"Both heels on the mat in a wide V. Palms advance between the legs as the torso folds forward."},
 {"id":"upper back leg grab","k":74,"view":{"yaw":119,"elevation":15},"support":"Seated on the front of a chair with feet forward. Wrap the forearms around the thighs as the chest folds."}
]

import {solveLeg} from '../character/articulated.mjs'
import {palms} from './agent3-pilot.mjs'
import {turn,wrist} from './agent3-flextrunk.mjs'
export function mat(m,y=275,wide=1180,long=1620){
 m.group='base'
 m.block([0,y,-7],[wide,long,14],215,6,.22)
}
export function seated(lean=0,mode='straight'){
 const hip=[0,0,103],S=s=>add(add(hip,X,s*197),rotate(Z,lean),548)
 const b={hip,S,lean,reach:0,drop:0}
 b.legs=both.map(s=>{
   const H=add(hip,X,s*94)
   if(mode==='bent')return solveLeg(H,s,{sole:[s*135,562,0],toe:forward(0,s*7),kneePole:[s*140,210,840]})
   if(mode==='fold'){
     const p=[0,437,112]
     return solveLeg(H,s,{sole:p,toe:forward(8),normal:mul(X,s),kneePole:[s*660,222,140]})
   }
   const turn=mode==='wide'?50*s:4*s
   const dir=forward(Math.asin((69-103)/869)*180/Math.PI,turn)
   return freeLeg(H,s,dir,dir,90,turn)
 })
 return b
}
export function behind(b,s,head=0){
 const pivot=add(b.hip,rotate(Z,b.lean),568)
 const h=add(pivot,rotate([s*57,-59,186],b.lean+head))
 return reach(b,s,h,add(b.S(s),rotate([s*127,284,102],b.lean)),Y,s)
}
export function strap(m,leg,arms){
 const axis=unit(cross(leg.toe,leg.normal))
 const crown=add(add(leg.sole,leg.toe,144),leg.normal,-6)
 const corners=both.map(s=>add(crown,axis,s*69))
 m.group='cable'
 m.tube([corners[0],corners[1]],[19,5],92,leg.toe,.41)
 const lines=arms.map((a,i)=>{
   const p=corners[i],q=add(p,leg.normal,31)
   m.tube([p,q,a.hand],[13,5],82,Z,.48)
   m.rod(add(a.hand,a.rail,-52),add(a.hand,a.rail,52),12,84)
   return {anchor:q,eye:a.hand,span:dist(q,a.hand)}
 })
 m.audit.lines=lines
 m.audit.footCrown=crown
}
function ankle(m,k,t){
 const b=seated(k===48?13+22*t:k===43?9+7*t:8+5*t)
 if(k===43)b.legs[0]=seated(0,'bent').legs[0]
 const raised=k===37||k===38
 const H=add(b.hip,X,94)
 const angle=raised?4+6*t:0
 const roll=raised?(k===37?-23:23)*t:0
 const toe=forward(raised?72+19*t:90+11*t,5)
 const normal=eye(ortho([0,-1,0],toe),toe,roll)
 const z=raised?103+869*sin(angle):69*toe[2]+76*normal[2]
 const d=forward(Math.asin((z-103)/869)*180/Math.PI,5)
 const l=freeLeg(H,1,d,d,90,5)
 l.normal=normal;l.toe=toe;l.sole=add(l.ankle,normal,-76);l.heel=add(l.sole,toe,-69);l.tip=add(l.sole,toe,205)
 b.legs[1]=l
 if(!raised)near(l.heel[2],0)
 const arms=both.map(s=>{
   const h=[s*152+62+76*sin(roll),k===48?614+50*t:505-59*t+(s*92*sin(roll)),k===48?373-95*t:393+86*t]
   return reach(b,s,h,add(b.S(s),[s*260,-47,-296]),Y,s)
 })
 send(m,b,arms,t,{ground:false,hands:false,audit:{roll,heel:l.heel}})
 strap(m,l,arms)
 return m
}
function handOnMat(b,s,p){
 const h=add(p,Z,26),u=unit(sub(h,b.S(s)))
 const a=wrist(b,s,h,u,add(b.S(s),[s*156,-210,-264]),X,1)
 return swing(b,s,sub(a.elbow,a.S),sub(h,a.elbow),X,1)
}
export function scene({k},t){
 const m=new Model()
 if(k!==74)mat(m,307,k===69?1930:1170)
 if([37,38,43,48].includes(k))return ankle(m,k,t)
 if(k===74){
   const b=stance({hip:[0,59,541],lean:33+37*t,foot:s=>({sole:[s*100,643,0],toe:forward(0,s*4),kneePole:[s*94,680,556]})})
   m.group='frame'
   m.block([0,24,417],[489,427,42],132,9,.31)
   for(const s of both)for(const y of [-168,212]){
     const z=y<0?903:408
     m.block([s*213,y,z/2],[33,33,z],156,5,.31)
   }
   m.block([0,-169,793],[434,31,168],126,8,.35)
   const arms=both.map(s=>reach(b,s,add(b.legs[s>0?1:0].knee,[s*91,-93,-3-96*t]),add(b.S(s),[s*395,-19,-278]),Y,s))
   return send(m,b,arms,t,{head:17*t})
 }
 const lean=k===17?4+41*t:k===44?22+39*t:k===69?22+41*t:k===10?4:0
 const b=seated(lean,k===69?'wide':k===11||k===44?'straight':'fold')
 if(k===11||k===49||k===69){
   b.drop=k===69?36*(1-t):[0,60]
   const S=b.S
   b.S=s=>add(S(s),Z,k===69?-36*(1-t):s===1?-60:0)
 }
 if(k===44){
   b.legs[0]=solveLeg(add(b.hip,X,-94),-1,{sole:[96,444,118],toe:forward(22),normal:mul(X,-1),kneePole:[-698,314,162]})
 }
 if(k===11){
    b.legs[1]=solveLeg(add(b.hip,X,94),1,{sole:[-241,484,0],toe:forward(0,-7),kneePole:[-98,242,721]})
 }
 const head=k===10?37*t:k===17?18*t:0
 const arms=both.map(s=>{
   if(k===10||k===17)return behind(b,s,head)
   if(k===44)return reach(b,s,[153+s*79,612+224*t,348-227*t],add(b.S(s),[s*267,36,-299]),Y,s)
   if(k===69)return handOnMat(b,s,[s*164,357+344*t,0])
   if(k===49&&s<0)return behind(b,s)
   if(k===11||k===49){
     const axis=k===11?Z:Y,ang=(k===11?-33:24)*t
     const root=add(b.hip,eye(sub(b.S(s),b.hip),axis,ang))
     const p=k===11?(s===1?[242,-80,0]:add(b.legs[1].knee,[-57,14,22])):[278,0,0]
     const a=s===1?handOnMat({...b,S:()=>root},s,p):reach({...b,S:()=>root},s,p,add(root,[s*189,82,-302]),X,1)
     for(const key of ['S','elbow','hand','wrist'])a[key]=add(b.hip,eye(sub(a[key],b.hip),axis,-ang))
     for(const key of ['direction','rail'])a[key]=eye(a[key],axis,-ang)
     return a
   }
 })
 send(m,b,arms,t,{ground:false,head})
 if(k===11||k===49){
    const ang=(k===11?-33:24)*t,axis=k===11?Z:Y
    const a=arms[1]
    open(m,[arms[0],{...a,direction:eye(Y,axis,-ang),rail:eye(X,axis,-ang)}])
    turn(m,b,axis,ang)
 }
 if(k===69)palms(m,arms.map(a=>({...a,direction:Y,rail:X})))
 return m
}

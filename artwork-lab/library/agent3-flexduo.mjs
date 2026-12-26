// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {open,send,reach,near,level} from './agent3-flexarms.mjs'
export const entries=[
 {"id":"adductor/groin","k":0,"view":{"yaw":23,"elevation":27},"support":"Shoulders and palms grounded. The helper holds both ankles as straight legs spread."},
 {"id":"behind head chest stretch","k":3,"view":{"yaw":121,"elevation":15},"support":"Seated on the mat with both hands behind the head. Helper guides both elbows back."},
 {"id":"overhead lat","k":33,"view":{"yaw":128,"elevation":15},"support":"Partner holds the wrist and the upper arm of the seated athlete. The elbow draws inward."},
 {"id":"overhead triceps","k":36,"view":{"yaw":86,"elevation":12},"support":"Partner braces the elbow and folded wrist. The hand moves farther down the back."},
 {"id":"seated biceps","k":42,"view":{"yaw":119,"elevation":15},"support":"Both wrists supported by the partner. The seated athlete keeps both arms straight."},
 {"id":"seated front deltoid","k":45,"view":{"yaw":141,"elevation":16},"support":"Helper controls both wrists as the outstretched arms travel behind the torso."},
 {"id":"seated glute","k":46,"view":{"yaw":131,"elevation":12},"support":"Right ankle crosses the left knee. The helper braces both shoulders through the forward lean."},
 {"id":"seated hamstring","k":47,"view":{"yaw":118,"elevation":16},"support":"Both heels on the mat and the helper’s hands on the shoulders. The athlete folds forward."}
]

import {partner} from './agent3-flexpartner.mjs'
import {seated,behind,mat} from './agent3-flexseat.mjs'
import {recline} from './agent3-supine.mjs'
import {palms} from './agent3-pilot.mjs'
import {solveLeg} from '../character/articulated.mjs'
function assist(m,targets,{y,h,lean,wide=245,x=0,yaw=0,floorY=y+24},t){
 const b=stance({hip:[x,y,h],lean,foot:s=>({sole:[x+s*wide,floorY,0],toe:forward(0,8*s),kneePole:[x+s*(wide+15),y+450,h*.8]})})
 const helper=partner(m,b,targets,{t,yaw,head:-Math.min(34,lean*.51)})
 for(const [i,a] of m.audit.partner.hands.entries())near(dist(a,targets[i]),0)
 return helper
}
function adduct(m,t){
 mat(m,-83,1110,1841)
 const hip=[0,0,117],P=[0,-548,117],b={hip,lean:0,drop:0,reach:0,S:s=>add(P,X,197*s)}
 const u=25+12*t
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,[s*sin(u),.085,cos(u)],[s*sin(u),.075,cos(u)],166,0))
 const arms=both.map(s=>swing(b,s,[s*.25,1,-.195],[s*.165,1,-.121],X,1,0,[s*.165,1,-.075]))
 avatar(m,b,arms,t)
 recline(m,hip,0,0)
 palms(m,arms)
 m.audit={hands:arms.map(a=>a.hand),ankles:b.legs.map(l=>l.ankle)}
 const targets=b.legs.toReversed().map(l=>add(l.ankle,[0,51,-13]))
 assist(m,targets,{yaw:180,y:706,h:734,lean:47+6*t,wide:328,floorY:755},t)
 return m
}
export function scene({k},t){
 const m=new Model()
 if(k===0)return adduct(m,t)
 if(k!==46)mat(m,-134,1005,2358)
 const lean=k===47?18+30*t:k===46?6+23*t:0
 const b=seated(lean,k===47?'straight':'bent')
 if(k===46){
   m.group='frame'
   m.block([0,-34,410],[495,396,54],135,8,.35)
   for(const s of both)for(const y of [-191,124])m.block([s*209,y,193],[39,39,386],147,5,.31)
   b.hip[2]=540
   b.legs[0]=solveLeg(add(b.hip,X,-94),-1,{sole:[-132,470,0],toe:forward(0,-7),kneePole:[-163,635,605]})
   const ankle=add(b.legs[0].knee,[-16,-73,105])
   b.legs[1]=solveLeg(add(b.hip,X,94),1,{sole:add(ankle,Y,76),toe:mul(X,-1),normal:mul(Y,-1),kneePole:[520,242,721]})
 }
 const arms=both.map(s=>{
   if(k===3){
     const h=add(b.hip,[s*54,-62,761])
     return reach(b,s,h,add(b.S(s),[s*247,205-230*t,79]),Y,s)
   }
   if(k===33||k===36){
     if(s<0)return reach(b,s,add(b.legs[0].knee,[-34,2,68]),add(b.S(s),[-79,-43,-317]),Y,1)
     const u=k===33?[.16-.37*t,.065,.97]:[.16,.11,.99]
     const f=k===33?[-.147,-.715,-.69]:[-.15,-.89+.31*t,-.51-.31*t]
     return swing(b,s,u,f,X,1)
   }
   if(k===42||k===45){
     const a=k===42?forward(-38+32*t,178*s):forward(0,(109+16*t)*s)
     return swing(b,s,a,a,k===42?Z:Y,-s)
   }
   if(k===47)return reach(b,s,[s*183,607+202*t,224-75*t],add(b.S(s),[s*234,-102,-309]),Y,s)
   const p=s===1?b.legs[1].knee:b.legs[1].ankle
   return reach(b,s,add(p,[s*31,-35,53]),add(b.S(s),[s*193,3,-325]),Y,s)
 })
 send(m,b,arms,t,{ground:false,head:k===47?11:0})
 let targets,config
 if(k===3){
   targets=arms.map(a=>add(a.elbow,[a.s*22,-43,17]))
   config={y:-766,h:774,lean:47,wide:294}
 }else if(k===33||k===36){
   const a=arms[1]
   targets=[add(a.wrist,[-41,-8,11]),add(k===33?mix(a.S,a.elbow,.75):a.elbow,[47,-27,4])]
   config={y:-797,h:785,lean:43,x:139,wide:282}
 }else if(k===42||k===45){
    targets=arms.map(a=>add(a.wrist,[a.s*18,-19,43]))
    config=k===42?{y:-1113,h:545+152*t,lean:76-11*t,wide:331}:{y:-895-170*t,h:521,lean:65,wide:389,floorY:-977}
 }else if(k===46){
    targets=arms.map(a=>add(a.S,[a.s*27,-49,55]))
    config={y:-685,h:892,lean:36+14*t,wide:317}
 }else{
    targets=arms.map(a=>add(a.S,[a.s*14,-42,56]))
    config={y:-609,h:699-119*t,lean:53+19*t,wide:337,floorY:-395}
 }
 assist(m,targets,config,t)
 return m
}

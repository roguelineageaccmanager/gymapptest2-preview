import {Model,add,X,Y,unit,mix,sub} from '../renderer/geometry.mjs'
import {stance,avatar,swing,rest,both,arc,cos,sin,eye,blend,reachTo,rotate,moveMeshes} from './athlete.mjs'
import {dumbbell,bar,checkIron,bench} from './iron.mjs'
const sets=[
 ['dumbbell lateral raise',{side:78}],['dumbbell raise',{side:68,high:106}],
 ['seated side lateral raise',{sit:true,side:80}],['dumbbell scaption',{side:44}],
 ['dumbbell front raise',{front:true,alt:true}],['front two dumbbell raise',{front:true}],
 ['front incline dumbbell raise',{sit:true,lean:-42,front:true,high:124}],
 ['standing dumbbell straight arm front delt raise above head',{front:true,high:169}],
 ['standing front barbell raise over head',{front:true,high:163,bar:485}],
 ['power partials',{side:75,high:56}],
 ['side laterals to front raise',{transition:true}],['alternating deltoid raise',{transition:true,invert:true}],
 ['single arm dumbbell lateral raise',{side:78,single:true,post:10}],['lean away lateral raise',{side:74,single:true,post:19}],
 ['bent over rear delt raise',{rear:true}],['rear delt fly',{rear:true,lean:67}],
 ['seated dumbbell rear delt raise',{sit:true,rear:true,lean:65}],
 ['single arm reverse fly',{rear:true,single:true}],
 ['dumbbell shoulder press',{press:true,sit:true}],['seated dumbbell shoulder press',{press:true,sit:true,neutral:true}],
 ['standing dumbbell shoulder press',{press:true}],['standing palms in dumbbell press',{press:true,neutral:true}],
 ['arnold press',{press:true,sit:true,arnold:true}],['standing alternating dumbbell press',{press:true,alt:true}],
 ['see saw press (alternating side press)',{press:true,see:true,arnold:true}],
 ['dumbbell one arm shoulder press',{press:true,single:true}],['standing palm in one arm dumbbell press',{press:true,single:true,neutral:true}],
 ['dumbbell shrug',{shrug:true}],['single arm shrug',{shrug:true,single:true}],
 ['shrug',{bar:568,shrug:true}],['barbell shrug behind the back',{bar:616,behind:true,shrug:true}],
 ['snatch shrug',{bar:974,shrug:true}],['clean shrug',{bar:530,shrug:true,lean:14}],
 ['upright row',{bar:335,row:true}],['dumbbell upright row',{row:true}],['dumbbell one arm upright row',{row:true,single:true}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.rear?53:cfg.shrug?cfg.behind?39:140:cfg.transition?139:cfg.front?118:cfg.side?158:146,elevation:cfg.rear?29:cfg.transition?28:cfg.row?7:13}}))
export function scene({cfg:c},t){
 const m=new Model(),lean=c.lean??(c.rear?74:c.press&&c.sit?-5:0)
 const body=stance({lean,x:c.sit?164:145,dy:c.sit?-406:c.rear?-166:0,height:c.sit?570:c.rear?875:undefined,
 drop:s=>c.shrug&&(!c.single||s>0)?18-77*t:c.press?-22*t:0})
 if(c.sit)bench(m,body.hip,lean,!!(c.press||c.front))
 const arms=both.map(s=>{
   const S=body.S(s)
   if(c.single&&s<0) {
     if(c.post)return reachTo(body,s,[-643,156,1350],[0,0,1],1,[-625,120,1050])
     return c.rear?swing(body,s,arc(-9,-12),arc(33,-5),X,1):rest(body,s)
   }
   const k=c.alt&&s===-1?0:c.see&&s===-1?1-t:t
   if(c.press){
     const x=c.arnold?195:c.neutral?382:481
     const bottom=add(S,[s*(x-197),c.arnold?308:c.neutral?234:135,c.arnold?46:158])
     const top=add(S,[s*14,94,638])
     const hand=mix(bottom,top,k)
     hand[0]+=s*Math.sin(k*Math.PI)*(c.arnold?171:50)
     const a=reachTo(body,s,hand,X,1,add(S,[s*(c.arnold?60+k*560:c.neutral?340:485),c.arnold?470:c.neutral?434:188,-357]),24)
     if(c.neutral||c.arnold)a.rail=eye(a.rail,a.direction,s*(c.neutral?90:180*(1-k)))
     return a
   }
   if(c.row){
     const hand=add(S,[s*((c.bar?c.bar*.5:216)-197),174+122*k,-622+420*k])
     return reachTo(body,s,hand,X,1,add(S,[s*620,90,40]),32)
   }
   if(c.shrug){
     const dx=((c.bar?c.bar/2:304)-197)/654
     const U=unit([s*dx,c.bar?(c.behind?-.235:.21):.02,-1])
     const F=unit([s*dx,c.bar?(c.behind?-.25:.315):.12,-1])
     if(c.bar){
       const x=c.bar/2
       if(x>400){
         const y=147,z=-Math.sqrt(645**2-(x-197)**2-y*y)
         return reachTo(body,s,add(S,[s*(x-197),y,z]),X,1,add(S,[s*400,-86,-300]),31)
       }
       const u=(x-197)/322
       return swing(body,s,add([s*u,0,0],arc(c.behind?-14:12),Math.sqrt(1-u*u)),arc(c.behind?-16:19),X)
     }
     return swing(body,s,U,F,Y,-s)
   }
   if(c.front){
     const a=blend(c.bar?12:9,c.high||90,k)
     const lateral=(c.bar?c.bar/2-197:95)/322
     const u=add([s*lateral,0,0],arc(a),Math.sqrt(1-lateral*lateral))
     return swing(body,s,u,arc(a+7),X,1)
   }
   if(c.rear){
     const v=blend(6,84,k)
     return swing(body,s,arc(v,s*94),arc(v-8,s*67),Y,-s)
   }
   const side=c.transition?blend(9,77,c.invert?1-k:k):c.side
   const a=c.transition?91:blend(13,c.high||93,k)
   const elbow=arc(a,s*side)
   const forearm=arc(a-8,s*(side-(c.transition?3:12)))
   return swing(body,s,elbow,forearm,[cos(side),-s*sin(side),0],1)
 })
 const held=c.single?[1]:both
 if(c.bar)bar(m,arms,{half:c.shrug?1100:900,radius:c.shrug?225:138})
 else for(const a of arms)if(held.includes(a.s))dumbbell(m,a,!!(c.shrug||c.press))
 avatar(m,body,arms,t,{head:c.rear?-26:0})
 checkIron(m,held)
 if(c.post){
   const tilt=p=>{const [z,y,x]=rotate([p[1],p[0],p[2]],c.post);return [y,z,x]}
   // The standing ankle line is the axis, both soles stay on the deck.
   const pivot=body.hip
   const leanUpper=p=>{
     if(p[2]<pivot[2]-110)return p
     const q=sub(p,pivot),f=Math.min(1,(q[2]+110)/210)
     const [a,b,z]=rotate([q[1],q[0],q[2]],c.post*f)
     return add(pivot,[b,a,z])
   }
   moveMeshes(m,leanUpper)
   const contact=leanUpper(arms[0].hand)
   m.group='support'
   const axis=unit(sub(tilt([0,0,1]),tilt([0,0,0])))
   m.rod(add(contact,axis,-120),add(contact,axis,146),16.5,102)
   const root=add(contact,axis,-120)
   m.tube([root,[root[0],root[1],55]],[33,27],156,X,.48)
   m.block([root[0],root[1],30],[210,474,60],131)
 }
 return m
}

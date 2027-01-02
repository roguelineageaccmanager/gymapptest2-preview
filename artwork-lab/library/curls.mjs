import {Model,add,X,mul,sub} from '../renderer/geometry.mjs'
import {stance,avatar,swing,rest,both,arc,cos,sin,eye,blend} from './athlete.mjs'
import {dumbbell,bar,checkIron,bench} from './iron.mjs'
const sets=[
 ['dumbbell bicep curl',{fixed:true}],['dumbbell curl',{}],['supinating dumbbell curl',{out:15}],
 ['hammer curl',{hammer:true}],['alternate hammer curl',{alt:true,hammer:true}],
 ['dumbbell alternate bicep curl',{alt:true}],['standing dumbbell reverse curl',{reverse:true}],
 ['cross body hammer curl',{alt:true,hammer:true,cross:true}],
 ['standing inner biceps curl',{fixed:true,out:46}],
 ['seated dumbbell curl',{sit:true}],['seated dumbbell inner biceps curl',{sit:true,fixed:true,out:46}],
 ['incline dumbbell curl',{sit:true,incline:36}],['alternate incline dumbbell curl',{sit:true,incline:36,alt:true}],
 ['incline hammer curls',{sit:true,incline:36,hammer:true}],
 ['incline inner biceps curl',{sit:true,incline:36,out:48,fixed:true}],
 ['flexor incline dumbbell curls',{sit:true,incline:28,fixed:true}],
 ['zottman curl',{zottman:true}],['single arm dumbbell zottman curl',{zottman:true,single:true}],
 ['barbell curl',{width:480}],['barbell reverse curl',{width:480,reverse:true}],['reverse curl',{width:430,reverse:true}],
 ['wide grip standing barbell curl',{width:712}],['close grip standing barbell curl',{width:305}],
 ['ez bar curl',{width:512,ez:true}],['close grip ez bar curl',{width:280,ez:true}],
 ['close grip ez bar curl with band',{width:280,ez:true,band:true}],
 ['drag curl',{width:520,drag:true}],
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.width?136:cfg.alt||cfg.single?132:149,elevation:cfg.width?11:13}}))
export function scene({cfg:c},t){
 const m=new Model()
 const b=stance(c.sit?{height:570,x:178,step:0,dy:-394,lean:-(c.incline||0)}:{x:138})
 if(c.sit)bench(m,b.hip,b.lean,!!c.incline||!c.out)
 const arms=both.map(s=>{
   if(c.single&&s===-1)return rest(b,s)
   const phase=c.alt&&s===-1?0:t
   const x=c.width?c.width/2:c.hammer||c.cross||c.out?304:322
   const lateral=s*(x-197)/322
   const u=c.drag?blend(5,-26,phase):c.width?6:c.cross?13:2
   const U=add(mul(arc(u),Math.sqrt(1-lateral*lateral)),X,lateral)
   const angle=c.drag?blend(22,115,t):blend(c.width?21:15,c.cross?137:c.hammer?130:139,phase)
   const az=s*(c.cross?-40*phase:c.out||0)
   const F=arc(angle,az)
   const horizontal=[cos(az),-sin(az),0]
   const twist=c.ez?(c.width>300?-18:18):c.hammer?90:c.zottman?(phase>.76?180*(phase-.76)/.24:0):c.reverse||c.fixed||c.width?0:90*(1-Math.min(1,phase*1.6))
   const axis=eye(horizontal,F,-s*twist)
   return swing(b,s,U,F,axis,c.reverse?1:-1)
 })
 const held=c.single?[1]:both
 if(c.width){
   bar(m,arms,{half:c.ez?625:916,radius:c.ez?121:146,ez:c.ez})
   if(c.band){
     m.group='cable'
     for(const s of both){
       const end=[s*302,arms[0].hand[1],arms[0].hand[2]]
       m.tube([end,[s*201,53,4],[s*88,53,4],add(end,X,-s*25)],6,68)
     }
   }
 }else for(const a of arms)if(held.includes(a.s))dumbbell(m,a)
 avatar(m,b,arms,t)
 checkIron(m,held)
 if(c.width&&!c.ez) {
   const [a,z]=arms
   if(Math.abs(sub(a.hand,z.hand)[0]+c.width)>.001)throw Error('Grip width')
 }
 return m
}

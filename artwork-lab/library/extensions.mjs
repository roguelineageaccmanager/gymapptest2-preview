import {Model,add,X,Y,Z,mix} from '../renderer/geometry.mjs'
import {stance,avatar,both,arc,blend,eye,reachTo,swing,rest} from './athlete.mjs'
import {bar,dumbbell,bench,checkIron} from './iron.mjs'
import {support} from './press.mjs'
const sets=[
 ['ez bar skull crusher',{bar:280,ez:true}],['skull crusher',{bar:280,ez:true,tilt:9}],
 ['lying triceps press',{bar:280,ez:true,tilt:19}],['decline ez bar triceps extension',{bar:280,ez:true,angle:-16}],
 ['decline close grip bench to skull crusher',{bar:325,angle:-16,combined:true}],
 ['incline barbell triceps extension',{bar:365,angle:34,tilt:17}],
 ['lying close grip barbell triceps extension behind the head',{bar:335,tilt:23}],
 ['lying close grip barbell triceps press to chin',{bar:280,ez:true,chin:true}],
 ['dumbbell skull crusher',{db:true}],['decline dumbbell triceps extension',{db:true,angle:-16}],
 ['incline dumbbell triceps extension',{db:true,angle:36,tilt:17}],
 ['one arm pronated dumbbell triceps extension',{db:true,single:true,flat:true}],
 ['one arm supinated dumbbell triceps extension',{db:true,single:true,flat:true,under:true}],
 ['pronated grip dumbbell triceps extension',{db:true,flat:true,tilt:12}],
 ['standing overhead barbell triceps extension',{bar:343,vertical:true}],
 ['single arm dumbbell overhead triceps extension',{vertical:true,db:true,single:true}],
 ['single arm dumbbell triceps extension',{vertical:true,db:true,single:true,sit:true}],
 ['triceps kickback',{kick:73}],['seated bent over one arm dumbbell triceps extension',{kick:66,sit:true,single:true}],
 ['seated bent over two arm dumbbell triceps extension',{kick:67,sit:true}],
 ['standing bent over one arm dumbbell triceps extension',{kick:67,single:true}],
 ['standing bent over two arm dumbbell triceps extension',{kick:61}],
 ['bent arm barbell pullover',{bar:456,pull:59}],
 ['wide grip decline barbell pullover',{bar:822,angle:-16,pull:24}],
 ['front raise and pullover',{bar:388,pull:7,combo:true}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.kick?cfg.single?126:113:cfg.vertical?44:cfg.db?105:cfg.pull?65:121,elevation:cfg.kick?16:cfg.vertical?9:24}}))
export function scene({cfg:c},t){
 const m=new Model(),angle=c.angle||0,decl=angle<0,lying=!c.kick&&!c.vertical
 const z=decl?828:angle?553:565
 const b=lying?stance({hip:[0,0,z],lean:angle-90,foot:s=>({sole:decl?[s*168,456,z-269]:[s*233,355,0],toe:Y,kneePole:[s*271,400,1371]})}):
   stance({lean:c.kick||0,dy:c.sit?-405:c.kick?-159:0,height:c.sit?566:c.kick?874:undefined,x:c.sit?171:144})
 if(lying)support(m,{angle},b)
 if(c.sit)bench(m,b.hip,0,!c.kick,682)
 const arms=both.map(s=>{
   if(c.single&&s<0){
     if(lying)return swing(b,s,[s*.22,1,.05],[s*.18,.95,.18],Z,-s)
     if(c.kick)return reachTo(b,s,add(b.legs[0].knee,[-22,-64,108]),X,1,add(b.S(s),[s*206,-362,-210]),25)
     return rest(b,s)
   }
   if(c.kick){
     const u=-c.kick+3
     return swing(b,s,arc(u,s*-16),arc(blend(18,u+5,t)),Y,-s)
   }
   const x=c.bar?c.bar*.5:c.flat?302:246
   const lateral=(x-197)/322
   const u=c.pull?blend(c.combo?106:165,254,t):c.vertical?194:c.chin?160:182+(c.tilt||0)
   const f=c.pull?u+c.pull:c.vertical?blend(199,311,t):c.chin?blend(167,299,t):blend(u+7,293+(c.tilt||0)*.53,t)
   const U=add([s*lateral,0,0],arc(u),Math.sqrt(1-lateral*lateral))
   const a=swing(b,s,U,arc(f),X,c.under?-1:1)
   if(c.ez)a.rail=eye(a.rail,a.direction,-s*18)
   if(c.db&&!c.flat)a.rail=eye(a.rail,a.direction,s*90)
   if(c.combined&&t<.46){
     const target=add(b.S(s),[s*(x-197),118,141])
     const hand=mix(target,a.hand,t/.46)
     return reachTo(b,s,hand,X,1,add(b.S(s),[s*225,432,-203]),25)
   }
   return a
 })
 if(c.bar)bar(m,arms,c.ez?{ez:true,half:625,radius:118}:{half:c.pull?1010:867,radius:129})
 else for(const a of arms)if(!c.single||a.s===1)dumbbell(m,a)
 avatar(m,b,arms,t,{head:lying?-5:c.kick?-24:0})
 checkIron(m,c.single?[1]:both)
 return m
}

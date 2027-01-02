import {Model,add,mix,X,Y,Z} from '../renderer/geometry.mjs'
import {stance,avatar,swing,both,eye,blend,reachTo,rotate,cos,sin,moveMeshes} from './athlete.mjs'
import {dumbbell,bar,checkIron,box,bench} from './iron.mjs'
const sets=[
 ['barbell bench press',{bar:684}],['wide grip barbell bench press',{bar:824}],
 ['close grip bench press',{bar:355}],['reverse triceps bench press',{bar:420,under:true}],
 ['barbell floor press',{bar:665,floor:true}],['floor press with chains',{bar:635,floor:true,chains:true}],
 ['bench press with chains',{bar:680,chains:true}],['bench press with bands',{bar:660,bands:true}],
 ['reverse band bench press',{bar:676,reverse:true}],['feet off barbell bench press',{bar:655,feetUp:true}],
 ['barbell guillotine bench press',{bar:765,neck:true}],['neck press',{bar:776,neck:true}],
 ['hover pause barbell bench press',{bar:670,pause:64}],['board press',{bar:650,board:74}],
 ['bench press powerlifting',{bar:785,arch:true}],['incline barbell press',{bar:670,angle:30}],
 ['decline barbell bench press',{bar:675,angle:-16}],['wide grip decline barbell bench press',{bar:810,angle:-16}],
 ['close grip ez bar press',{bar:280,ez:true}],['flat dumbbell bench press',{}],
 ['dumbbell bench press with neutral grip',{neutral:true}],['close grip dumbbell press',{neutral:true,close:true}],
 ['one arm dumbbell bench press',{single:true}],['dumbbell floor press',{floor:true}],
 ['incline dumbbell press',{angle:30}],['neutral grip incline dumbbell bench press',{neutral:true,angle:30}],
 ['decline dumbbell press',{angle:-16}],['dumbbell fly',{fly:true}],
 ['one arm flat bench dumbbell flye',{fly:true,single:true}],['incline dumbbell fly',{fly:true,angle:30}],
 ['incline dumbbell flyes',{fly:true,angle:45}],['incline dumbbell flyes with a twist',{fly:true,angle:30,twist:true}],
 ['decline dumbbell fly',{fly:true,angle:-16}],['dumbbell incline shoulder raise',{shrug:true,angle:30}],
 ['barbell incline shoulder raise',{bar:560,shrug:true,angle:30}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.fly?162:cfg.bar?148:129,elevation:cfg.fly?31:cfg.bar?24:21}}))
export function support(m,c,b){
 const hip=b.hip,decl=c.angle<0
 if(c.floor)return
 if(c.angle>0){
   bench(m,hip,b.lean,true,1020)
 }else{
   const up=rotate(Z,b.lean),under=rotate([0,-1,0],b.lean)
   const pad=add(add(hip,up,378),under,154)
   m.group='support'
   box(m,pad,[310,72,1340],b.lean,95,24)
   box(m,add(pad,under,62),[78,58,1250],b.lean,159)
   m.block([0,-414,47],[89,1475,75],147)
   for(const f of [-191,907]){
     const seat=add(add(hip,under,203),up,f)
     m.tube([seat,[0,seat[1],40]],[46,38],149,X,.54)
     m.block([0,seat[1],35],[556,89,61],152)
     for(const s of both)m.block([s*262,seat[1],32],[55,101,63],66)
   }
 }
 if(decl){
   const x=add(hip,[0,525,0])
   m.tube([[0,281,55],[0,550,55],x],[40,31],145,X,.5)
   for(const s of both){
     const roller=add(b.legs[s===1?1:0].ankle,[0,74,18])
     m.rod(x,roller,19,144)
     m.rod(add(roller,X,-94),add(roller,X,94),48,83)
   }
 }
 if(!c.bar||c.ez)return
 const rear=b.S(1)[1]-352,h=b.S(1)[2]+607
 m.group='frame'
 const tube=(p,q,r=38)=>m.tube([p,q],[r,32],155,X,.43)
 for(const s of both){
   const x=s*554,p=(y,z)=>[x,rear+y,z]
   tube(p(0,39),p(0,c.reverse?h+418:h+184))
   tube(p(-260,39),p(265,39))
   tube(p(-245,39),p(0,433),28)
   for(const j of [0,1,2]){
     const z=h-116*j
     m.block(p(30,z),[80,26,118],178)
     m.tube([p(35,z-32),p(107,z-32),p(125,z+5)],[27,14],198,X,.49)
     m.rod(p(32,z+9),p(48,z+9),12,59)
   }
   for(const j of [-240,241])m.block(p(j,24),[90,87,48],63)
   if(c.reverse)tube(p(0,h+407),p(390,h+407),32)
 }
 tube([-554,rear,46],[554,rear,46])
 m.block([0,rear-80,149],[575,331,40],102)
 for(const x of [-192,192])tube([x,rear,50],[x,rear,141],23)
 if(c.angle>0){
   for(const s of both){
     const rail=[s*233,550,40]
     m.tube([[0,0,45],rail,[s*233,575,123]],34,153,X,.45)
     m.block([s*233,468,133],[230,324,26],93,12)
   }
 }
}
export function scene({cfg:c},t){
 const m=new Model(),angle=c.angle||0,lean=angle-90,decl=angle<0
 const height=c.floor?122:decl?828:angle?553:565
 const stanceX=c.arch?360:angle>0&&c.bar?233:241
 const hip=[0,0,height]
 const b=stance({hip,lean,drop:c.shrug?-64*t:0,foot:s=>({sole:c.feetUp?[s*141,428,592]:decl?[s*168,456,height-269]:
    [s*stanceX,c.floor?624:c.arch?150:angle>0&&c.bar?428:355,angle>0&&c.bar?146:0],toe:Y,kneePole:[s*(stanceX+35),386,1390]})})
 support(m,c,b)
 const arms=both.map(s=>{
   const S=b.S(s)
   if(c.single&&s===-1)return swing(b,s,[s*.22,1,.05],[s*.18,.95,.18],Z,-s)
   if(c.fly){
     const a=blend(6,94,t),U=[s*sin(a),.058,cos(a)],F=[s*sin(a-21),.09,cos(a-21)]
     return swing(b,s,U,F,Y,s,c.twist?-s*80*t:0)
   }
   const x=c.bar?c.bar/2:c.close?110:c.neutral?371:450
   const high=c.bar?x:c.close?110:c.neutral?137:176
   const h=Math.sqrt(646**2-(high-197)**2-50**2)
   const top=add(S,[s*(high-197),44,h])
   const toBody=rotate([0,0,-1],lean)
   const target=add(add(S,toBody,c.neck?-20:angle?51:112),rotate(Y,lean),c.bar?146+(c.pause||c.board||0):c.close?242:156)
   target[0]=s*x
   if(c.floor)target[2]=height+300
   const bottom=c.shrug?top:target
   const hand=mix(top,bottom,c.shrug?1-t:t)
   const pole=add(S,[s*(c.close||c.bar<445?353:641),c.close||c.bar<445?347:219,-182])
   const a=reachTo(b,s,hand,X,c.under?-1:1,pole,25)
   if(c.neutral)a.rail=eye(a.rail,a.direction,s*90)
   if(c.ez)a.rail=eye(a.rail,a.direction,-s*18)
   return a
 })
 if(c.board)m.block(add(hip,[0,-436,123+c.board/2]),[242,295,c.board],180)
 if(c.bar){
   const center=bar(m,arms,c.ez?{half:625,radius:118,ez:true}:{})
   for(const s of both){
     const pt=add(center,X,s*873)
     m.group='link'
     if(c.chains){
       const count=c.floor?15:23
       for(let j=0;j<count;j++){
         const k=add(pt,Z,-Math.min(j*54,pt[2]-22))
         const slack=Math.max(0,j*54-pt[2]+22)
         k[1]+=slack/2
         m.tube([[0,31],[17,17],[16,-18],[0,-31],[-16,-17],[-17,17],[0,31]].map(([x,z])=>add(k,[j%2?x:0,(j%2?0:x)+(slack?-z*.6:0),slack?z*.35:z])),6,88,null,1,10)
       }
     }
     if(c.bands||c.reverse){
       const e=c.reverse?[s*554,b.S(s)[1],b.S(s)[2]+1014]:[s*552,b.S(s)[1]-181,41]
       m.tube([pt,e,add(pt,X,s*38)],8,72)
     }
   }
 }else for(const a of arms)if(!c.single||a.s===1)dumbbell(m,a,!c.fly)
 avatar(m,b,arms,t,{head:-6})
 if(c.arch)moveMeshes(m,([x,y,z])=>[x,y,z+47*Math.sin(Math.PI*Math.min(1,Math.max(0,-y/520)))**2],['body'])
 checkIron(m,c.single?[1]:both)
 return m
}

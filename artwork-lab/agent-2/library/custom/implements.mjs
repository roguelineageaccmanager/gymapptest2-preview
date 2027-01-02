// Hand-held implements and throwing drills. Dimensions in millimetres.
// Rig and camera conventions come from the frozen lab. No bindings here.
import { Model, X,Y,Z,add,sub,mul,unit,len,dot,cross,ortho,mix,rad,spline } from '../../../renderer/geometry.mjs'
import { solveArm } from '../../../character/articulated.mjs'
import { figure } from './pose.mjs'
export const ids=[4,6,7,8,16,17,18,19,20,23,46,53,58,59,60,61,67,69,81,85,86,101,105,107,108,110,113,115]
const signs=[-1,1], sin=a=>Math.sin(a*rad),cos=a=>Math.cos(a*rad)
const up=a=>[0,sin(a),cos(a)], toe=a=>[sin(a),cos(a),0]
const front=(hip,deg,y,z)=>add(add(hip,up(deg),z),up(deg+90),y)
const point=(c,u,v,x,y)=>add(add(c,u,x),v,y)
const leg=(x=174,y=0,z=0,turn=12,pole=80)=>s=>({sole:[s*x,y,z],toe:toe(turn*s),pole:[s*(x+pole),y+430,z+550]})
const free=(s,a=0)=>({upper:[s*(.22+a),-.07,-1],fore:[s*.1,.18,-1],open:true,handNormal:mul(X,s)})
const side=s=>({upper:[s,.09,-.035],fore:[s,.18,.025],handNormal:Z,open:true})
function handle(s,S,to,rail,pole,palm=-s){
 const a=solveArm(S,s,{hand:to,rail,palm,pole,wristLimit:17})
 return {upper:sub(a.elbow,S),fore:sub(a.wrist,a.elbow),fingers:a.direction,rail,palm}
}
const open=(to,pole,handNormal,fingers)=>({to,pole,open:true,handNormal,fingers})
const target=(m,center,size,label,detailT=0,thumb=1)=>Object.assign(m,{detail:{center,size,label,...(m.detail||{})},detailT,thumb})
const segment=(m,c,d,a,b,r,tone,tag)=>m.rod(add(c,d,a),add(c,d,b),r,tone,tag)
// Lathed sections with through holes retain a real opening, including at the bead.
function turn(m,c,d,profile,tone,tag,hollow=false,segments=40){
 const u=ortho(Math.abs(d[0])<.9?X:Y,d),v=cross(d,u)
 m.skin((hollow?[...profile,profile[0]]:profile).map(([z,r])=>[...add(c,d,z),r]),u,v,tone,1,segments,tag)
 if(hollow)m.meshes.at(-1).faces.splice(-6*(segments-2))
}
// Nominal 20 kg training disc. A 50.5 mm bore clears the 50 mm sleeve.
// Flush steel insert, raised rubber lip and a shallow step around the centre.
function plate20(m,c,d){
 const ring=[[-25,49],[-23,58],[-23,183],[-25,192],[-25,219],[-21,225],[21,225],[25,219],[25,192],[23,183],[23,58],[25,49]]
 turn(m,c,d,ring,83,'plate',true,64)
 turn(m,c,d,[[-25,25.25],[-25,49],[25,49],[25,25.25]],161,'bushing',true,48)
 for(const s of signs){
   turn(m,c,d,[[s*23,73],[s*24,75],[s*24,80],[s*23,81]],126,'hub ring',true,48)
 }
 ;(m.loads??=[]).push({kg:20,diameter:450,width:50,bore:50.5,center:c,axis:d})
}
function dumbbell(m,c,d,big){
 m.group='bar'
 const r=big?149:65,w=big?170:62,a=big?130:106
 segment(m,c,d,-a-12,a+12,big?24:16,180,'grip')
 for(const s of signs){
  const u=mul(d,s)
  segment(m,c,u,a-9,a+8,big?38:25,130,'collar')
  turn(m,c,u,[[a,r*.78],[a+8,r*.95],[a+18,r],[a+w-14,r],[a+w-4,r*.96],[a+w,r*.84]],77,'weight',false,big?48:12)
  segment(m,c,u,a+w,a+w+4,r*.71,115,'cap')
  segment(m,c,u,a+w+3,a+w+8,r*.27,70,'hub')
 }
}
function kettlebell(m,c){
 m.group='bar'
 const b=add(c,[105,0,-133])
 m.oval(b,[78,81,84],83,'bell')
 m.tube(spline([[84,-57,-109],[48,-88,-53],[8,-79,-7],[0,-55,0],[0,55,0],[8,79,-7],[48,88,-53],[84,57,-109]].map(p=>add(c,p))),16,134,X,1,24,'grip')
 segment(m,b,X,69,76,37,120,'bell cap')
}
function platform(m){
 m.group='support'
 for(const s of signs)for(const h of signs){
  const c=[s*272,958+h*258,0]
  segment(m,c,Z,0,1085,30,119,'upright')
  segment(m,c,Z,0,26,38,70,'foot')
 }
 for(const s of signs){
  m.block([s*272,958,250],[42,530,48],119)
  m.block([0,958+s*258,250],[580,42,48],119)
  m.block([0,958+s*258,1040],[580,48,64],119)
 }
 m.block([0,958,1098],[640,615,64],146,8,.14,'platform')
 m.block([0,958,1141],[640,615,22],81,5,.14,'landing surface')
}
function bag(m,c){
 m.group='bar'
 const rows=[[-314,29],[-301,72],[-276,115],[-231,134],[-152,143],[-95,141],[-31,152],[36,149],[123,139],[172,144],[238,136],[278,115],[304,77],[314,32]]
 const shell=m.skin(spline(rows.map(([x,r])=>[...add(c,X,x),r,1.08*r]),3),Y,Z,132,.83,40,'canvas bag')
 for(const s of signs){
  turn(m,c,X,[[s*156,143],[s*157,151],[s*185,151],[s*186,143]],70,'webbing',true)
  m.tube(spline([[s*165,-64,118],[s*165,-51,156],[s*165,48,156],[s*165,64,118]].map(p=>add(c,p))),[14,6],66,X,.4,14,'carry loop')
  for(const a of [-120,-45,15,62,132,174]){
    const f=s<0?.03:.97
    m.line([shell(f,a),shell(f+s*-.05,a+8),shell(f+s*-.14,a+10)],5,49,6)
  }
 }
 for(const a of [132,-34])m.line(Array.from({length:13},(_,i)=>shell(i/12,a)),5,60,7)
}
function rim(c,d,s,t){
 const a=t?(s===1?30:40):0,u=mul(unit(cross(Y,d)),s)
 const outward=add(mul(u,cos(a)),Y,-sin(a)),axis=add(mul(u,sin(a)),Y,cos(a))
 return {outward,axis,base:point(c,d,outward,301*s,177)}
}
function keg(m,c,d,t){
 m.group='bar'
 const u=unit(cross(Y,d))
 turn(m,c,d,[[-285,153],[-273,177],[-222,180],[-191,186],[191,186],[224,180],[263,170],[273,148]],158,'keg')
 for(const s of signs){
  const v=mul(d,s)
  turn(m,c,v,[[85,182],[88,196],[105,196],[113,182]],119,'reinforcing hoop',true)
  turn(m,c,v,[[247,174],[247,185],[303,185],[311,181],[311,166],[304,166],[301,177],[247,177]],110,'chime',true)
  segment(m,c,v,270,287,51,87,'boss')
  segment(m,c,v,287,296,33,179,'valve')
  const {base:h,outward,axis}=rim(c,d,s,t)
  m.tube(spline([[-83,-5],[-62,46],[62,46],[83,-5]].map(([y,k])=>point(h,axis,outward,y,k))),14,153,Y,1,18,'rim handle')
 }
}
function log(m,c){
 m.group='bar'
 // The grips run front to back through two hollow recesses.
 for(const [a,b] of [[-640,-320],[-140,140],[320,640]]){
  turn(m,c,X,[[a,138],[a+6,150],[b-6,150],[b,138]],136,'log')
 }
 for(const s of signs){
  const h=add(c,X,230*s)
  segment(m,h,Y,-150,150,16,167,'neutral handle')
  for(const j of signs){
    const y=add(h,Y,j*135)
    m.block(y,[200,28,108],104,9,.29,'handle housing')
    segment(m,y,Y,12*j,19*j,26,81,'end plug')
  }
  const v=mul(X,s)
  segment(m,c,v,575,614,154,83,'end band')
  segment(m,c,v,635,872,25,172,'sleeve')
  plate20(m,add(c,v,665),X)
  segment(m,c,v,690,720,42,115,'collar')
 }
}
function tire(m,c,axis,r,h){
 m.group='bar'
 const u=X,v=unit(cross(axis,X)),b=r*.53
 turn(m,c,axis,[[-h,b],[-h,r*.78],[-.92*h,.9*r],[-.66*h,r-25],[.66*h,r-25],[.92*h,.9*r],[h,r*.78],[h,b],[h-10,b-8],[h-34,b-8],[h-34,b+12],[-h+34,b+12],[-h+34,b-8],[-h+10,b-8]],72,'sidewall',true,68)
 for(const s of signs){
  turn(m,c,axis,[[s*(h-5),b+15],[s*(h+2),b+15],[s*(h+2),b+37],[s*(h-5),b+37]],101,'bead',true,56)
  for(let i=0;i<26;i++){
   const a=(i+(s<0?.45:0))*360/26
   const pts=[0,.25,.6,.81].map((k,j)=>{
    const angle=a+k*9,rr=r-[15,14,20,47][j]
    return [...add(point(c,u,v,cos(angle)*rr,sin(angle)*rr),axis,s*(k*h+6)),r*.051,j===3?11:15]
   })
   m.tube(pts,1,87,add(mul(u,-sin(a)),v,cos(a)),.3,12,'tread')
  }
 }
}


// Open-palm contact uses the surface normal at each grasp. Carry the distal
// fingers around the curve of the ball while preserving the wrist location.
function cup(m,c,r,contacts){
 const shape=p=>{
   let nearest=null,min=Infinity
   for(const a of contacts){
    const d=len(sub(p,a.hand))
    if(d<min){min=d;nearest=a}
   }
   if(min>145)return p
   const h=nearest.hand,n=unit(sub(h,c)),q=sub(p,h),along=dot(q,nearest.direction??unit(sub(h,nearest.wrist)))
   const tangent=add(q,n,-dot(q,n)),depth=dot(q,n)
   const arc=len(tangent)/r
   const rr=r+Math.max(0,16+depth-(along>24?5:0))
   const curved=add(add(c,n,Math.cos(arc)*rr),unit(tangent),Math.sin(arc)*rr)
   return mix(p,curved,Math.min(1,Math.max(0,(along+50)/65)))
 }
 for(const o of m.meshes)if(o.group==='hand')o.verts=o.verts.map(shape)
 for(const o of m.lines)if(o.group==='hand')o.path=o.path.map(shape)
}
function ball(m,c,r,contacts=[]){
 if(contacts.length)cup(m,c,r,contacts)
 m.group='bar'
 turn(m,c,Z,Array.from({length:31},(_,i)=>[-r*cos(i*6),r*sin(i*6)]),97,'medicine ball',false,48)
 for(const a of [-30,30,90]){
   for(const j of [0,1]){
    const path=Array.from({length:27},(_,i)=>{
      const b=-90+i*180/26
      return point(c,toe(a+180*j+24*sin(2*b)),Z,r*cos(b),r*sin(b))
    })
    m.line(path,7,31,4)
    m.line(path.map(p=>add(p,toe(a+90+j*180),7)),3,167,4)
   }
 }
 turn(m,c,Z,[[r-2,25],[r+1,19]],139,'valve patch')
}
const grip=(c,r,s,normal,fingers,pole)=>open(add(c,unit(normal),r+16),pole??add(c,[s*392,-245,-120]),normal,ortho(fingers,unit(normal)))
const chest=(c,r,s)=>grip(c,r,s,[s,.08,.08],[0,1,.89],add(c,[s*216,-332,-390]))
const low=(c,r,s)=>grip(c,r,s,[s,-.04,-.2],[0,.44,-1],add(c,[s*280,-155,315]))
function throwStudy(n,t,m){
 let hip=[0,0,932],a=0,legs=leg(),c,arms,r=122,release=false,detailT=0,thumb=1,focus='Two-hand grip',one=false
 const hold=(center,kind=chest)=>{c=center;arms=s=>kind(center,r,s)}
 const launch=(dist,angle,gap=263,spread=122)=>{
   const d=up(angle),o=add(hip,up(a),548),h=add(o,d,dist)
   c=add(h,d,gap)
   arms=s=>open(add(h,X,s*spread),add(o,[s*450,-215,-333]),add(mul(X,s),d,-.48),d)
   release=true
 }
 const advance=(lead,trail,lift=360)=>s=>s===1?{sole:[148,lead,0],toe:toe(4),pole:[150,lead+450,521]}:
 {sole:[-153,trail,lift],normal:up(67),toe:up(157),pole:[-166,380,230]}
 if(n===7||n===61){
   const jump=n===61
   if(!t){
    hip=[0,jump?-267:-246,jump?579:456];a=jump?57:47
    legs=leg(jump?231:249,0,0,22,157)
    hold([0,jump?306:178,jump?295:220],low);focus=jump?'Scoop position':'Grip between knees'
   }else{
    hip=[0,-14,jump?1087:986];a=jump?-9:-17
    legs=s=>({sole:[s*(jump?222:241),-28,jump?155:61],normal:up(17),toe:up(107),pole:[s*315,330,521]})
    launch(647,jump?-12:-26,jump?327:285)
   }
 }else if(n===16||n===105){
   const step=n===16
   if(!t){
    a=step?-10:-19;hip=[0,38,step?899:837]
    legs=step?s=>({sole:[s*145,s*187,0],pole:[s*203,455,530]}):leg()
    hold(front(hip,a,-315,823),(c,r,s)=>grip(c,r,s,[s,.18,.09],[0,-1,-.48],add(c,[s*329,343,294])))
    focus='Behind-head grip'
   }else{
    hip=[0,step?185:48,step?858:872];a=step?18:32
    legs=step?advance(221,-360,233):leg()
    launch(639,step?76:86,step?285:362)
   }
 }else if(n===17||n===18){
   const rebound=n===17
   const angle=t?(rebound?15:36):rebound?0:-9
   hip=add([0,0,60],up(angle),434)
   a=t?(rebound?17:39):4
   legs=s=>({thigh:mul(up(angle),-1),shin:[0,-410,145],normal:Y,toe:mul(Z,-1)})
   m.group='support';m.block([0,127,-10],[805,1470,20],173,6,.12,'knee mat')
   if(!t)hold(front(hip,a,263,rebound?429:392))
   else launch(645,rebound?88:98,rebound?260:341)
   if(rebound){
    m.group='support'
    m.block([0,1490,720],[870,58,1440],195,6,.15,'rebound panel')
    m.block([0,1458,1010],[408,13,408],150,4,.2,'return target')
   }
 }else if(n===19||n===20){
   const three=n===19
   if(!t){
    hip=[0,-132,three?489:687];a=three?79:47
    legs=three?advance(136,-491,196):leg(196)
    if(three){
      c=[0,682,r];release=true
      arms=(s,S)=>s===1?open([307,477,22],add(S,[138,23,-256]),Z,Y):
         open([-146,629,181],add(S,[-248,-97,-213]),mul(X,-1),[0,.62,-1])
      focus='Three-point start'
    }else{
      hold([0,320,472],low);focus='Low carry'
    }
   }else{
    hip=[0,three?304:226,three?872:762];a=three?19:31
    legs=advance(three?429:534,three?-369:-392,three?492:239)
    launch(641,three?86:79,three?281:338)
   }
 }else if(n===58){
   legs=s=>({sole:[s*138,s*208,0],pole:[s*176,450,602]})
   if(!t){hip=[0,-53,893];a=-3;hold(front(hip,a,264,394))}
   else{hip=[0,86,856];a=11;launch(644,90)}
 }else if(n===59){
   r=153;legs=leg(278,0,0,22,185)
   if(!t){
    hip=[0,-215,509];a=64
    hold([0,302,153],low);focus='Floor pickup'
   }else{
    hip=[0,0,922];hold(front(hip,0,276,443))
   }
 }else if(n===67||n===69){
   one=n===67;r=one?89:122
   legs=one?s=>({sole:[s*185,-196*s,0],pole:[s*252,493,522]}):leg(205)
   if(!t){
     hip=[0,0,one?905:928];a=-5
     if(one){
       c=add(hip,[129,-29,1194])
       arms=s=>s>0?grip(c,r,s,[.91,-.26,-.32],[0,.14,1],add(c,[145,-150,-400])):open([-379,441,272+hip[2]],[-476,15,1042],mul(X,-1))
       focus='Single-hand windup'
     }else hold([0,-63,hip[2]+1173],(c,r,s)=>grip(c,r,s,[s,-.1,-.12],Z,add(c,[s*261,-216,-316])))
   }else{
    hip=[0,one?-94:-174,one?705:647];a=one?58:62
    const o=add(hip,up(a),548)
    c=add([one?131:0,o[1]+264,0],Z,r+15)
    arms=s=>one&&s<0?open(add(o,[-457,-378,-362]),add(o,[-453,-241,-170]),mul(X,-1)):
      open(add(o,[s*(one?87:125),201,-590]),add(o,[s*314,-101,-264]),[s,-.45,0],[0,.32,-1])
    release=true
   }
 }else if(n===81){
   if(!t){
    hip=[0,-207,644];a=37;legs=leg(231)
    const o=add(hip,up(a),548)
    c=add(o,[0,828,15]);release=true
    arms=s=>open(add(o,[s*202,488,-43]),add(o,[s*328,-163,-341]),[s,-.45,0],[s*.14,.83,.31])
    focus='Ready hands'
   }else{hip=[0,115,836];a=19;legs=advance(280,-371,209);launch(641,83,386)}
 }else if(n===110){
   r=144;legs=leg(218,0,0,18,125)
   if(!t){hip=[0,-235,413];a=19;hold(front(hip,a,278,473))}
   else{hip=[0,0,931];a=-2;launch(642,23,388,136)}
   m.group='support'
   m.block([0,739,1370],[534,52,2740],193,7,.14,'target panel')
   segment(m,[0,709,2460],Y,-10,5,205,101,'target')
   segment(m,[0,697,2460],Y,-8,3,155,168,'target')
   segment(m,[0,688,2460],Y,-7,4,49,81,'target')
 }
 const p=figure(m,{hip,up:up(a),head:n===110?-21:-a*.56,legs,arms})
 const contacts=release?[]:one?[p.arms[1]]:p.arms
 ball(m,c,r,contacts)
 const center=n===19&&!t?mix(c,p.arms[1].hand,.44):n===81&&!t?mix(c,p.arms[1].hand,.39):one?mix(c,p.arms[1].hand,.56):c
 if([7,17,18,19,20,58,59,61,69,110].includes(n))m.detail={groups:['arm','hand','bar']}
 return target(m,center,n===19||n===81?850:one?410:574,focus,detailT,thumb)
}

export function scene(n,t){
 const m=new Model()
 if([7,16,17,18,19,20,58,59,61,67,69,81,105,110].includes(n))return throwStudy(n,t,m)
 if([4,23,46,53,85,86].includes(n))return loading(n,t,m)
 if([6,8,60,113].includes(n))return upright(n,t,m)
 if(n===101||n===107)return tread(n,t,m)
 if(n===108||n===115)return floor(n,t,m)
 throw Error('Unsupported implement study '+n)
}

// Ground pickups, front carries and two-point presses.
function loading(n,t,m){
 let hip,a,legs,arms,c,d=X,focus='Pickup',size=620,detailT=0
 if(n===4||n===46||n===85||n===86){
   const stone=n===4,drum=n===46,walk=n===86
   if(!walk){platform(m);m.fit='loading-deck'}
   if(walk){
     hip=t?[0,52,494]:[0,0,894];a=t?8:3
     legs=s=>s>0?{sole:[170,t?527:235,0],pole:[194,713,501]}:
       t?{sole:[-144,-432,205],normal:Y,toe:mul(Z,-1),pole:[-175,64,61]}:{sole:[-144,-201,0],pole:[-180,230,417]}
   }else{
    hip=t?[0,221,924]:[0,drum?-391:-182,drum?462:475];a=t?-8:stone?71:drum?60:69
    legs=leg(stone?254:262,t?221:drum?-209:0,0,21,172)
   }
   if(stone){
    const r=212
    c=t?front(hip,a,331,445):[0,261,206]
    arms=s=>t?grip(c,r,s,[s,.18,.18],[0,1,-.35],add(c,[s*377,-257,43])):
      grip(c,r,s,[s,-.04,-.48],[0,.32,-1],add(c,[s*277,-160,305]))
    focus='Stone pickup';size=710;m.detail={groups:['bar','hand','arm']}
    const p=figure(m,{hip,up:up(a),head:-a*.56,legs,arms})
    cup(m,c,r,p.arms)
    m.group='bar'
    turn(m,c,Z,Array.from({length:36},(_,i)=>[-r*cos(14+i*166/35),r*sin(14+i*166/35)]),153,'atlas stone',false,48)
    for(let i=0;i<31;i++){
     const v=unit([sin(i*137),cos(i*137),sin(i*41)*1.24])
     m.line([add(c,v,r),add(add(c,v,r),X,5+i%8),add(add(c,v,r),[9,1,7])],6,90,3)
    }
    return target(m,c,size,focus,0)
   }
   if(drum){
     d=unit([.78,0,.626]);c=t?front(hip,a,314,418):[0,312,339]
     const u=unit(cross(Y,d))
     // Hands take opposite chimes. The near hand takes the raised side.
     arms=(s,S)=>{const h=rim(c,d,s,t);return handle(s,S,add(h.base,h.outward,46),h.axis,add(c,t?[s*632,-231,-300]:[s*471,-320,225]))}
     focus='Opposite rim contacts';size=955
   }else{
     c=t||walk?front(hip,a,272,401):[0,307,165]
     arms=s=>t||walk?open(add(c,[s*266,127,-33]),add(c,[s*533,-17,-182]),[s*.7,.78,-.31],[-s,.81,.51]):
      open(add(c,[s*303,-22,-83]),add(c,[s*393,-196,369]),[s*.81,-.15,-.7],[-s*.93,.43,-.89])
     focus=walk?'Sandbag carry':'Bag cradle';size=890;detailT=1
   }
 }else if(n===23){
   hip=t?[-32,0,917]:[0,-152,496];a=t?0:66
   legs=leg(263,0,0,17,163)
   c=t?[166,37,2118]:[0,192,149]
   d=Y
   arms=(s,S)=>t?s>0?handle(s,S,c,Y,[293,-133,1817]):free(s,.43):
     handle(s,S,add(c,Y,s*57),Y,[s*216,54,407])
   focus='Two-hand clean';size=740
   m.group='support';m.block([0,47,-13],[975,1014,26],130,7,.13,'lifting mat')
 }else{
   hip=t?[0,5,937]:[0,-204,528];a=t?0:63
   legs=leg(152)
   c=t?[0,40,2134]:[0,357,225]
   arms=(s,S)=>handle(s,S,add(c,X,s*230),Y,add(c,[s*274,-97,t?-304:315]))
   focus='Recessed handle';size=484;detailT=1
 }
 const p=figure(m,{hip,up:up(a),head:-a*.58,legs,arms})
 if(n===23)dumbbell(m,c,d,true)
 else if(n===53)log(m,c)
 else if(n===46)keg(m,c,d,t)
 else bag(m,c)
 target(m,n===53?p.arms[1].hand:c,size,focus,detailT)
 if([23,46,53,85,86].includes(n))m.detail.groups=['arm','hand','bar']
 return m
}
function upright(n,t,m){
 if(n===6){
   const turn=t?39:-40,a=t?27:4,hip=t?[0,-150,723]:[0,-23,917]
   const f=toe(turn),right=toe(turn+90),u=point([0,0,0],f,Z,sin(a),cos(a))
   const c=add(add(hip,u,548),point([0,0,0],f,Z,t?416:433,t?-441:411))
   const p=figure(m,{hip,up:u,right,legs:leg(227,0,0,12,39),arms:(s,S)=>handle(s,S,add(c,right,s*52),right,add(S,[s*184,83,-295]),1)})
   dumbbell(m,c,right,false)
   return target(m,c,473,'Shared dumbbell grip',0,0)
 }
 if(n===8){
   m.group='support'
   turn(m,[0,61,0],Z,[[0,24],[6,42],[19,70],[42,92],[70,110],[96,116]],91,'rocker')
   turn(m,[0,61,0],Z,[[89,296],[94,315],[121,315],[125,307]],131,'balance disc',false,64)
   segment(m,[0,61,0],Z,125,133,296,89,'traction surface')
   const hip=t?[0,-38,973]:[0,-82,911]
   figure(m,{hip,up:up(t?4:9),legs:leg(169,0,133),arms:s=>t?side(s):free(s)})
   return target(m,[0,57,104],756,'Feet and fulcrum',1)
 }
 if(n===60){
   // Two opposed stances and four contact points around one ball.
   const c=t?[340,0,1300]:[0,-683,1317],r=122
   const player=(i)=>{
     const hip=[0,i*353,895],front=t?toe(i>0?68:112):mul(Y,i),right=[front[1],-front[0],0]
     const legs=s=>({sole:[i*s*175,i*353,0],toe:mul(toe(s*12),i),pole:[i*s*214,i*804,527]})
     const arms=(s,S)=>{
       if(!t&&i>0)return open(add(S,[s*103,276,-404]),add(S,[s*212,-173,-229]),mul(X,s))
       const normal=t?[s*i*.83,i*.67,-s*i*.39]:[-s,.08,.08]
       const dir=t?[1,-i*.73,.15]:[0,-1,.91]
       return t?open(add(c,unit(normal),r+16),add(S,[210,26*i,-283]),normal):grip(c,r,s,normal,dir,add(S,[i*s*75,i*42,-367]))
     }
     return figure(m,{hip,right,legs,arms})
   }
   const first=player(-1),second=player(1)
   ball(m,c,r,t?[...first.arms,...second.arms]:first.arms)
   m.pose=first
   target(m,c,664,'Partner handoff',1)
   m.detail.groups=['bar','hand','arm']
   return m
 }
 const hip=t?[0,-222,863]:[0,-13,1370],a=t?24:0
 const p=figure(m,{hip,up:up(a),legs:leg(261,0,446,19,123),head:-a*.86,arms:side})
 m.group='support'
 for(const s of signs){
   const x=s*261
   m.block([x,35,391],[253,1134,44],108,7,.15,'bench chassis')
   m.block([x,35,429.5],[267,1150,33],72,11,.19,'pad')
   for(const j of signs){
    m.block([x,35+j*440,200],[62,84,360],135,6,.21,'post')
    m.block([x,35+j*440,22],[310,98,44],78,6,.19,'stabilizer')
   }
 }
 m.group='bar'
 const c=add(hip,up(a),63),v=up(a+90)
 m.skin([[-54,177,116],[-46,186,127],[43,168,112],[54,158,105],[54,146,94],[35,152,99],[-46,171,112],[-54,166,108],[-54,177,116]].map(([h,x,y])=>[...add(c,up(a),h),x,y]),X,v,82,.89,40,'dip belt')
 m.meshes.at(-1).faces.splice(-6*(40-2))
 const top=add(c,v,48),weight=add(add(c,Z,-470),v,-34)
 for(const s of signs){
  const from=add(top,X,151*s),to=add(weight,X,52*s)
  for(let i=0;i<15;i++){
    const pos=mix(from,to,i/14),u=i%2?X:Y
    m.tube(Array.from({length:17},(_,j)=>point(pos,u,Z,13*cos(j*22.5),23*sin(j*22.5))),5,134,null,1,10,'chain link')
  }
 }
 plate20(m,weight,X)
 segment(m,weight,X,-69,69,25,167,'suspension pin')
 for(const s of signs){
   segment(m,weight,X,25*s,38*s,42,130,'spacer')
   segment(m,weight,X,61*s,76*s,33,97,'pin lock')
 }
 m.detail={groups:['bar','support']}
 return target(m,mix(weight,top,.5),988,'Belt and suspended plate',0)
}

function tread(n,t,m){
 if(n===101){
  tire(m,[0,1512,161],Z,498,159)
  const hip=t?[0,-104,675]:[0,0,894],a=t?42:-9
  const d=t?up(124):up(-36),normal=up(t?34:54)
  const head=t?[0,1138,402]:[0,-235,2098]
  const base=add(head,d,-753)
  const arms=(s,S)=>handle(s,S,add(base,d,s>0?(t?109:395):0),d,add(S,[s*352,-184,s<0?-180:30]))
  const p=figure(m,{hip,up:up(a),head:t?-19:5,legs:s=>({sole:[s*163,-s*197,0],pole:[s*197,489,463]}),arms})
  m.group='bar'
  segment(m,base,d,-91,756,17,150,'hammer handle')
  segment(m,base,d,-102,221,18,80,'rubber grip')
  segment(m,base,d,-119,-99,23,61,'end stop')
  segment(m,base,d,593,714,21,89,'reinforcement')
  m.tube([add(head,normal,-93),add(head,normal,93)],[52,46],76,X,.39,24,'hammer head')
  for(const s of signs)segment(m,head,normal,s*90,s*105,47,114,'striking face')
  m.detail={groups:['arm','hand','bar']}
  return target(m,mix(p.arms[0].hand,p.arms[1].hand,.5),491,'Hands together on impact',1,0)
 }
 const r=566,h=179
 const hip=t?[0,535,754]:[0,-169,445],a=t?31:73
 const c=t?[0,1440,r+1]:[0,874,h+2]
 tire(m,c,t?mul(Y,-1):Z,r,h)
 const legs=s=>t?s>0?{sole:[s*184,726,0],pole:[s*207,1043,481]}:{sole:[s*169,-136,236],normal:up(66),toe:up(156),pole:[-194,917,247]}:leg(224,0,0,16,146)(s)
 const arms=s=>t?open([s*219,1244,1001],[s*410,722,545],mul(Y,-1),Z):
   open([s*205,371,66],[s*341,117,344],[s*.14,-.96,-.24],[0,1,-.40])
 const p=figure(m,{hip,up:up(a),head:-a*.61,legs,arms})
 target(m,p.arms[1].hand,515,'Push at the upper tread',1,1)
 m.detail.groups=['arm','hand','bar']
 return m
}
function floor(n,t,m){
 const rise=n===108
 m.group='support'
 m.block([0,72,-9],[rise?1193:1945,2105,18],177,5,.16,'floor mat')
 const hip=[0,0,116],axis=[0,-1,0]
 const straight=s=>({sole:[s*(rise?283:131),rise?908:940,69],normal:axis,toe:Z,pole:[s*212,475,561]})
 if(rise){
   const p=figure(m,{hip:t?[0,357,933]:hip,up:t?Z:axis,head:t?-9:9,
    legs:s=>t?leg(157,357)(s):s>0?{sole:[162,357,0],pole:[194,391,578]}:straight(s),
    arms:s=>s>0?{upper:Z,fore:Z,rail:Y,palm:-1}:t?free(s,.42):open([-506,10,19],[-496,-416,43],Z,[-.5,1,0])})
   const c=p.arms[1].hand
   kettlebell(m,c)
   m.detail={groups:['bar','arm','hand']}
   return target(m,add(c,[68,0,-95]),498,'Kettlebell and forearm',0,0)
 }
 const arms=s=>open([s*842,-527,26],[s*379,-377,65],Z,[s,.07,0])
 const torso=figure(m,{hip,up:axis,arms,legs:straight,head:7})
 if(t){
   // Roll the pelvis about the long axis while keeping both scapulae down.
   const tilt=62,pelvis=[86,0,183],right=[cos(tilt),0,-sin(tilt)]
   const legs=s=>s>0?{sole:[187,926,69],normal:axis,toe:Z,pole:[168,389,501]}:
      {sole:[804,-329,86],normal:[-1,0,0],toe:[0,-1,0],pole:[430,-84,713]}
   const lower=new Model(),q=figure(lower,{hip:pelvis,right,up:axis,legs,arms})
   const turnPoint=p=>{
    const f=Math.max(0,Math.min(1,1-(-p[1]-45)/357)),b=tilt*f,[x,y,z]=sub(p,hip)
    return add(mix(hip,pelvis,f),[cos(b)*x+sin(b)*z,y,cos(b)*z-sin(b)*x])
   }
   for(const [key,coords] of [['meshes','verts'],['lines','path']]){
    const lowerPart=o=>['shorts','leg','shin'].includes(o.group)
    m[key]=m[key].filter(o=>!lowerPart(o))
    for(const o of m[key])if(o.group==='body')o[coords]=o[coords].map(turnPoint)
    m[key].push(...lower[key].filter(lowerPart))
   }
   torso.legs=q.legs;torso.hip=pelvis
   if(lower.warnings)m.warnings=lower.warnings.filter(({key})=>key.startsWith('ankle'))
 }
 return target(m,t?[786,-423,86]:[0,803,69],549,'Cross-body reach',1)
}

export const notes={
 4:'The hands scoop under the stone, then wrap higher after the lap. The near thigh hides the pickup in the full view. The isolated detail retains the fixed angle.',
 6:'The original shows one dumbbell and supplies no written steps. Both hands share its handle through a high-to-low diagonal chop.',
 7:'The ball starts between the knees and travels behind the extended athlete. The thigh obscures much of the low grip, isolated in the detail.',
 8:'Both shoes stay on the same level disc above a central rocker. Arms spread to hold balance. The disc hides its pivot from above.',
 16:'The athlete starts behind the head in a split stance and follows through toward an off-frame receiver.',
 17:'A kneeling rebound pass uses a target panel and knee mat. The finish shows release before the hands catch the fall.',
 18:'The single pass shows forward hip drive from both knees, before the hands catch the fall.',
 19:'The near hand bears on the floor with the ball ahead. The finish shows the second-step release.',
 20:'Following the written start, the athlete holds the ball low near the legs before accelerating. The detail isolates that grip.',
 23:'Two hands grasp the thick handle between the feet. The clean and change to one hand occur before the overhead finish.',
 46:'The athlete takes opposing rim handles on a tilted keg and lifts it to the deck. Check the far hand, partially hidden behind the drum.',
 53:'Two front-to-back handles sit inside open recesses. One 20 kg plate per sleeve supports the floor start and both hands stay on the handles overhead.',
 58:'The athlete receives the ball near the chest and extends both arms toward an off-frame partner.',
 59:'The athlete lifts a larger ball off the floor and stands after the squat catch. The near knee hides the low grip in the full view.',
 60:'Two back-to-back athletes rotate to meet at the side. Four hands share one ball during the handoff.',
 61:'The scoop starts near the feet and ends with both feet off the floor. The low grip is isolated because the near knee blocks it.',
 67:'The hand on the rear-leg side holds a smaller ball overhead. The second frame shows the ball descending ahead of the feet.',
 69:'Both hands cup the ball in the overhead windup. The second frame shows the slam just before ground contact.',
 81:'An incoming ball meets the two-point ready stance. The athlete steps forward to return it to an off-frame partner.',
 85:'The athlete scoops the bag from the floor and cradles it at loading height. The far side of the wrap is hidden by the canvas.',
 86:'The sandbag remains against the upper chest during a forward step and lunge. The close view shows the wrap around the ends.',
 101:'The upper hand slides down to join the lower hand as the striking face reaches the tire sidewall.',
 105:'A square stance distinguishes this throw. The ball moves from behind the head to a forward release with hip flexion.',
 107:'The hands start low on the tread and move up to push the tire upright. Fingertips underneath the tire remain partly concealed.',
 108:'No written guide was provided. The kettlebell starts above the supine shoulder. The standing finish extends beyond the original half-kneel.',
 110:'The ball starts at chest height in the squat and leaves both hands on the way up to the circular wall target.',
 113:'Each foot rests on its own bench and the belt suspends one vertical 20 kg plate between them. The detail isolates the belt, chain and supports.',
 115:'Both shoulders stay down while the pelvis rolls and the crossing foot reaches toward the opposite hand.'
}

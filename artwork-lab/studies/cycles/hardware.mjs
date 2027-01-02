import {X,Y,Z,rad,add,unit,cross,spline} from '../../renderer/geometry.mjs'
import {sides} from './motion.mjs'

const arc=(p,a,b,r,start=0,end=Math.PI*2,n=52)=>Array.from({length:n+1},(_,i)=>{
  const t=start+(end-start)*i/n
  return add(add(p,a,r*Math.cos(t)),b,r*Math.sin(t))
})
function ring(m,c,r,tone,thickness=7) {
  m.tube(arc(c,Y,Z,r),thickness,tone,X,1,12)
}
function disc(m,p,w,r,c) {
  m.rod(add(p,X,-w),add(p,X,w),r,c)
}
function bar(m,a,b,r=24,tone=153) {
  m.tube([a,b],[r,r*.83],tone,X,.59)
}
function base(m,y,width,d=182) {
  m.group='base'
  m.block([0,y,53],[width-62,d*.61,48],119,15,.53)
  for(const s of sides){
    m.block([s*(width/2-64),y,46],[128,d,76],147,27,.56)
    m.block([s*(width/2-64),y,7],[106,d*.77,14],61,5,.45)
  }
}
function consolePlate(m,p,width,height,tilt) {
  const up=[0,Math.sin(tilt*rad),Math.cos(tilt*rad)]
  const back=unit(cross(up,X))
  const slab=(offset,w,h,d,tone)=>{
    const C=add(p,back,offset)
    m.skin([[-1,-26],[-.96,-8],[-.86,0],[.86,0],[.96,-8],[1,-26]].map(([f,dw])=>
      [...add(C,up,h*.5*f),w/2+dw,d]),X,back,tone,.38)
  }
  slab(0,width,height,22,157)
  slab(-21,width-8,height-9,9,92)
  slab(-31,width-59,height-58,3,68)
}

function saddle(m,hip,slim=false){
  const [,y,z]=hip
  // Highest section under the pelvis is the same 103 mm below the hip
  // used by the approved seated studies. Round out the rear and narrow nose.
  const k=slim?.68:1
  const rows=[[-124,39,-15,14],[-110,93,-10,21],[-73,132,-4,30],
    [-25,136,0,31],[15,116,0,30],[64,75,-3,27],[127,49,-6,26],[160,41,-5,24],[174,21,-4,17]]
  m.group='saddle'
  m.skin(spline(rows.map(([v,w,u,h])=>[0,y+v,z-134+u,k*w,h]),3),X,Z,114,.6)
  m.rod([0,y-68,z-167],[0,y+65,z-167],14,77)
  m.block([0,y,z-168],[74,94,30],87,11)
}

function grips(m,p,span=84){
  m.group='bar'
  for(const {hand,rail} of p.arms)
    m.rod(add(hand,rail,-span),add(hand,rail,span),16.5,65,'rail-grip')
}
function pedals(m,k){
  m.group='crank'
  const lateral=k.variant==='studio'?64.5:k.fan?125:87
  disc(m,k.axis,lateral,30,116)
  for(const [i,s] of sides.entries()){
    const axle=add(k.axis,X,s*lateral)
    const center=k.centers[i]
    const end=[s*lateral,center[1],center[2]]
    m.tube([axle,end],[13,21],107,X,.5)
    disc(m,axle,15,34,81)
    disc(m,end,13,22,80)
    m.rod(end,center,10,113)
    const {toe,normal,sole}=k.p.legs[i]
    const foot=(d,x,z)=>add(add(add(sole,toe,d),normal,z),X,x)
    m.skin([69,79,159,168].map(d=>[...foot(d,0,-13),d===69||d===168?49:66,13]),X,normal,92,.42,24,'pedal')
    if(!k.fan){
      const shape=[[-59,-12],[-59,24],[-42,47],[-23,58],[0,61],[23,58],[42,47],[59,24],[59,-12]]
      m.tube(spline(shape.map(([x,z])=>foot(112,x,z)),3),[17,4.8],94,toe,.51,16,'strap')
    }
  }
}

function powered(m,k){
  const rec=k.rec, [,sy,sz]=k.p.hip
  base(m,rec?-1112:-266,598)
  base(m,rec?64:521,598)
  m.group='frame'
  if(rec){
    m.tube(spline([[-1158,491],[-1034,126],[-974,75],[-855,59],[-54,62]]
      .map(([y,z])=>[0,y,z]),4),[51,39],190,X,.49)
    m.tube(spline([[-483,54],[-560,79],[-587,127],[-541,433]]
      .map(([y,z])=>[0,y,z]),4),[62,42],145,X,.5)
    bar(m,[0,-1229,527],[0,-500,435],57,179)
    m.block([0,-730,468],[201,256,89],104,26,.42)
    m.block([0,sy,sz-151],[372,303,96],120,37,.58)
    const up=[0,Math.sin(-15*rad),Math.cos(-15*rad)],forward=unit(cross(up,X))
    const pt=(h,d)=>add(add(k.p.hip,up,h),forward,d)
    m.skin(spline([[-40,113,36],[16,149,55],[127,172,49],[267,169,45],[402,134,42],[453,88,26]].map(
      ([h,w,d])=>[...pt(h,-155),w,d]),4),X,forward,129,.65)
    m.tube(spline([[0,sy,sz-190],[0,sy-128,sz-183],pt(-117,-183),pt(29,-203),pt(377,-200)],4),[61,28],129,X,.5)
    for(const s of sides){
      m.tube(spline([[0,sy,sz-170],[s*177,sy,sz-157],[s*239,sy,sz-109],[s*264,-775,660],[s*264,-742,671]],4),20,98,X)
      m.rod([s*264,-624,671],[s*264,-596,671],19,153)
    }
  }else{
    saddle(m,k.p.hip)
    m.group='frame'
    bar(m,[0,-71,473],[0,sy,sz-163],35,116)
    bar(m,[0,-69,519],[0,-139,723],64,162)
    m.tube(spline([[0,-155,77],[0,402,77],[0,469,97],[0,534,168],[0,555,219]],3),[78,52],157,X,.49)
  }
  const u=[0,-.294,.956],v=unit(cross(u,X))
  const P=add(k.axis,[0,rec?48:-61,-121])
  const profile=[[-201,58,87],[-167,90,183],[-91,91,197],[160,84,199],[234,80,183],[281,67,148],[304,37,105]]
  const scale=rec?1.26:1
  m.skin(spline(profile.map(([h,w,d])=>[...add(P,u,h*scale),w,d]),4),X,v,143,.55)
  disc(m,k.axis,89,61,100)
  const post=rec?[[175,301],[162,538],[14,928],[-25,1021],[-13,1085],[45,1180]]
    :[[539,115],[567,186],[546,341],[361,935],[373,1041],[446,1131]]
  m.tube(spline(post.map(([y,z])=>[0,y,z]),4),[65,48],191,X,.53)
  if(rec){
    m.block([0,-94,988],[294,182,45],108,17,.51)
    consolePlate(m,[0,-4,1171],411,312,17)
    grips(m,k.p,66)
  }else{
    for(const s of sides){
      m.tube(spline([[s*27,397,1037],[s*182,393,1041],[s*277,364,1052],[s*289,292,1109]],4),19,109,Y)
      m.rod([s*151,295,1108],[s*87,305,1104],16,92)
    }
    m.rod([-102,305,1104],[102,305,1104],16,91)
    consolePlate(m,[0,512,1236],439,355,46)
    grips(m,k.p)
  }
}

function studio(m,k){
  const flywheel=[0,421,342]
  base(m,-295,572,98)
  base(m,579,572,98)
  m.group='frame'
  bar(m,[0,-294,69],[0,586,69],46,162)
  disc(m,flywheel,46,271,112)
  disc(m,flywheel,51,248,81)
  for(const s of sides)ring(m,add(flywheel,X,s*52),213,153,6)
  bar(m,[0,-110,583],[0,-211,913],36,115)
  bar(m,[0,-90,315],[0,-160,758],78,151)
  bar(m,[0,-189,887],[0,-264,887],28,107)
  bar(m,[0,-152,60],[0,-80,327],72,123)
  bar(m,[0,-74,377],[0,353,779],76,193)
  bar(m,[0,333,719],[0,303,1034],47,126)
  m.tube([[0,401,433],[0,343,911]],[75,59],192,X,.47)
  for(const s of sides){
    m.tube([[s*78,573,72],[s*72,364,860]],[23,36],193,X,.5)
    m.rod([s*48,421,342],[s*122,421,342],26,119)
    m.tube([[s*44,2,332],[s*44,423,341]],[7,102],100,X,.31)
    m.rod([s*48,0,333],[s*53,0,333],94,143)
  }
  m.rod([0,159,568],[0,151,717],15,132)
  m.rod([0,150,695],[0,150,742],35,74)
  m.tube([[-236,315,1028],[236,315,1028]],22,90)
  for(const s of sides){
    m.tube(spline([[s*213,315,1028],[s*287,336,1028],[s*302,441,1047],
      [s*302,481,1096],[s*302,597,1141]],4),18,78,X)
    m.rod([s*161,482,1096],[0,482,1096],17,103)
  }
  saddle(m,k.p.hip,true)
  grips(m,k.p)
}

function fanBike(m,k){
  const fan=[0,580,382],sy=k.p.hip[1]
  base(m,-301,613,81)
  base(m,686,613,81)
  m.group='frame'
  bar(m,[0,-302,73],[0,-12,358],57,137)
  bar(m,[0,-288,61],[0,91,90],41,110)
  bar(m,[0,89,87],[0,0,386],53,128)
  for(const s of sides)bar(m,[s*158,686,67],[s*158,580,382],19,131)
  bar(m,[0,0,355],[0,sy,951],29,122)
  bar(m,[0,12,326],[0,-145,782],63,168)
  m.block([0,sy-30,925],[56,147,51],113,12)
  m.tube([[0,0,372],[0,288,382]],[60,79],128,X,.47)
  for(const s of sides)m.tube([[s*54,0,372],[s*87,222,377],[s*91,580,382]],[9,39],124,X,.47)
  disc(m,k.axis,64,151,113)
  disc(m,k.axis,68,106,77)
  m.tube(spline([[0,152,377],[0,179,579],[0,302,841],[0,495,1091],[0,562,1195]],3),[41,35],168,X,.46)
  consolePlate(m,[0,575,1233],159,218,28)
  // Recessed blades behind a simplified cage. 27-inch steel fan.
  disc(m,fan,65,338,139)
  disc(m,fan,72,315,196)
  for(let i=0;i<10;i++){
    const a=2*Math.PI*i/10,at=(r,q=0)=>add(fan,[0,Math.sin(a+q),Math.cos(a+q)],r)
    m.tube([[...at(55),73,16],[...at(133,.045),73,28],[...at(283,.18),73,50]],20,118,X,.38)
  }
  disc(m,fan,85,79,110)
  for(const s of sides){
    const c=add(fan,X,s*78)
    ring(m,c,336,73,11)
    ring(m,c,291,95)
    ring(m,c,178,94,5)
    for(const p of arc(c,Y,Z,328,0,Math.PI*2,8).slice(0,8))m.rod(c,p,5,96)
  }
  m.group='crank'
  for(const l of k.links){
    m.rod(l.pin,l.eye,13,139)
    disc(m,l.pin,15,24,91)
    disc(m,l.bearing,48,44,106)
    m.tube(spline(l.shaftPath,4),21,154,X)
    disc(m,l.eye,16,24,82)
  }
  saddle(m,k.p.hip)
  grips(m,k.p)
}
function armCycle(m,k){
  base(m,452,638)
  m.group='base'
  for(const s of sides){
    m.block([s*161,-498,24],[273,727,48],147,14)
    m.block([s*161,-496,43],[232,687,10],95,5)
  }
  m.group='frame'
  m.tube(spline([[0,-256,22],[0,-74,31],[0,85,97],[0,478,337]],3),[125,41],170,X,.52)
  m.tube(spline([[0,417,64],[0,536,87],[0,597,159],[0,598,985],[0,521,1114]],4),[88,45],180,X,.55)
  const shoulder=[0,462,1094]
  m.skin(spline([[305,66,87],[365,122,138],[571,140,159],[964,159,172],[1104,136,152]]
    .map(([h,x,y])=>[0,462,h,x,y]),4),X,Y,151,.55)
  disc(m,shoulder,166,193,142)
  disc(m,shoulder,178,128,167)
  bar(m,shoulder,k.axis,103,170)
  bar(m,shoulder,[0,372,1362],42,143)
  consolePlate(m,[0,380,1426],359,225,12)
  m.group='crank'
  disc(m,k.axis,111,57,102)
  for(const [i,s] of sides.entries()){
    const center=k.centers[i],shaft=add(k.axis,X,s*95)
    const tip=[s*95,center[1],center[2]]
    bar(m,shaft,tip,27,135)
    disc(m,tip,31,34,86)
    m.rod(tip,add(center,X,-s*71),14,112)
    const vertical=unit(cross(X,k.p.arms[i].direction))
    m.tube(arc(center,X,vertical,81),9,112,null,1,14)
  }
  grips(m,k.p,81)
}

export function hardware(m,k){
  if(k.arm)return armCycle(m,k)
  if(k.fan)fanBike(m,k)
  else if(k.variant==='studio')studio(m,k)
  else powered(m,k)
  pedals(m,k)
}

import {X,Y,Z,add,spline,rad} from '../../renderer/geometry.mjs'
import {fore,up,sides} from './motion.mjs'

const disc=(m,p,w,r,c)=>m.rod(add(p,X,-w),add(p,X,w),r,c)
function panel(m,P,xr){
  const pitch=xr?-.49:-.58,u=up(pitch),v=fore(pitch)
  const slab=(offset,w,h,r,tone)=>{
    const start=add(P,v,offset)
    m.skin([[-1,-23],[-.96,-7],[-.89,0],[.89,0],[.96,-7],[1,-23]].map(([f,d])=>
      [...add(start,u,h*f/2),w/2+d,r]),X,v,tone,.38)
  }
  const w=xr?405:288,h=xr?335:244
  slab(0,w,h,34,152)
  slab(-30,w-11,h-11,13,113)
  slab(-43,w-54,h-64,5,72)
}
function seat(m,{xr,p}){
  m.group='saddle'
  const {hip,lean}=p,h=hip[2]
  m.block([0,5,h-214],[305,292,84],145,23)
  if(!xr)disc(m,[0,-79,456],242,38,151)
  m.block([0,33,h-148],[xr?402:441,xr?321:380,90],91,35,.48)
  const a=-lean*rad,u=up(a),v=fore(a)
  const pt=(z,d)=>add(add(hip,u,z),v,d)
  const profile=xr?[[-27,104,28],[26,140,51],[143,168,53],[279,169,46],[380,154,40],[431,91,26]]:
    [[48,95,28],[91,147,53],[135,181,54],[259,182,45],[317,163,43],[352,127,25]]
  m.skin(spline(profile.map(([z,w,d])=>[...pt(z,xr?-152:-142),w,d]),3),X,v,113,.65)
  m.tube(spline([[0,27,h-180],[0,-133,h-176],pt(-117,-206),pt(25,xr?-207:-192),pt(xr?391:319,xr?-196:-182)],3),[57,25],155,X,.49)
  for(const s of sides){
    const x=s*246
    m.tube(spline([[s*133,-77,h-180],[s*226,-124,h-100],[x,-143,h-12],[x,-134,h+34],[x,-84,h+42],[x,147,h+42]],3),17,133,Y)
    m.rod([x,-77,h+42],[x,147,h+42],19,81)
    if(xr)m.block([s*219,-164,h-124],[133,164,103],107,32)
  }
}
function xride(m){
  m.group='base'
  for(const y of [-330,1270]){
    m.tube([[-368,y,53],[368,y,53]],[39,42],161,Z,.48)
    for(const s of sides)m.block([s*317,y,45],[137,119,84],101,28)
  }
  m.tube([[0,-330,88],[0,1270,88]],[138,56],150,X,.36)
  m.group='frame'
  m.skin(spline([[-340,113,43],[-216,256,57],[-86,416,71],[44,475,71],[198,502,87],[269,517,52]]
    .map(([y,z,d])=>[0,y,z,121,d]),3),X,Z,158,.43)
  m.tube([[0,-190,556],[0,279,494]],[105,28],184,X,.31)
  disc(m,[0,126,216],348,46,142)
  m.skin(spline([[96,111,881,403],[163,125,1035,318],[351,123,1177,234],
    [568,136,1269,173],[738,136,1263,187],[811,109,1282,134]]
    .map(([z,w,y,d])=>[0,y,z,w,d]),3),X,Y,145,.55)
  const hub=[0,1189,337]
  disc(m,hub,204,258,123)
  disc(m,hub,216,218,156)
  disc(m,hub,223,56,95)
  m.tube(spline([[0,1232,687],[0,1217,783],[0,1106,891],[0,904,1023],[0,881,1198]],4),[62,40],173,X,.46)
  m.block([0,865,1055],[253,191,36],102,12)
  panel(m,[0,899,1218],true)
  for(const s of sides)m.tube(spline([[0,1036,924],[s*131,1017,927],[s*192,966,917],[s*184,849,892]],3),17,104,Z)
}
function stepper(m){
  m.group='base'
  const chassis=[[-374,60,65],[-320,165,141],[-195,205,172],[45,205,151],[294,184,99],[557,138,63],[856,111,51],[1009,108,48]]
  m.skin(spline(chassis.map(([y,w,h])=>[0,y,h+53,w,h]),4),X,Z,155,.53)
  m.skin(spline(chassis.map(([y,w,h])=>[0,y,2*h+31,w*.89,37]),4),X,Z,112,.49)
  m.tube([[0,-212,437],[0,267,382]],[105,26],178,X,.32)
  for(const s of sides){
    disc(m,[s*198,-281,58],30,56,95)
    m.block([s*277,897,43],[115,173,85],92,23)
  }
  m.tube([[-301,897,66],[301,897,66]],[37,52],154,Z,.36)
  m.group='frame'
  disc(m,[0,1018,507],52,50,157)
  m.tube(spline([[0,938,95],[0,1025,127],[0,1102,249],[0,1100,535],[0,1024,751],[0,881,889],[0,694,1003]],4),38,185,X)
  panel(m,[0,709,1032],false)
  m.block([0,645,923],[195,166,32],99,13)
  for(const s of sides){
    const x=s*255
    m.tube(spline([[0,907,87],[x*.74,904,92],[x,973,171],[x,1021,328],[x,1018,507]],4),[34,45],138,X,.63)
    disc(m,[s*288,1018,507],52,44,149)
  }
}
function pedals(m,g,xr){
  const {center,toe,normal,s}=g
  const pt=(y,z)=>add(add(center,toe,y),normal,z)
  m.group='drive'
  if(xr){
    const stem=pt(71,-41)
    m.tube([stem,[s*152,1177,545]],[39,23],127,X,.42)
    disc(m,stem,60,27,105)
  }else{
    const base=pt(22,-45)
    m.rod(base,[s*221,base[1],base[2]],23,123)
    m.tube([[s*221,base[1],base[2]],[s*221,1017,365]],[24,22],139,X,.48)
  }
  m.group='pedal'
  m.skin([-171,-143,157,175].map(d=>[...pt(d,-16),Math.abs(d)>160?77:91,16]),X,normal,95,.38,24,'platform')
  m.tube([pt(-141,-29),pt(127,-29)],[54,15],121,X,.41)
  m.rod(add(pt(-155,6),X,-78),add(pt(-155,6),X,78),14,121)
}
function arm(m,g,xr){
  const {hand,rail,bearing,P,s}=g
  m.group='drive'
  disc(m,bearing,34,51,127)
  disc(m,bearing,38,28,98)
  if(xr){
    m.tube(spline([bearing,P(57,113),P(113,333),P(164,670),P(166,809)],4),[22,25],158,X,.75)
    const inner=add(hand,X,-101*s)
    for(const z of [-85,98]){
      const edge=add(hand,rail,z)
      m.tube(spline([edge,add(edge,X,-58*s),add(inner,rail,z),add(inner,rail,z*.4)],3),16,83,Z)
    }
    m.rod(add(inner,rail,-45),add(inner,rail,50),16,83)
  }else{
    m.tube(spline([bearing,P(-6,103),P(-48,162),P(-117,193),P(-396,265)],4),[26,29],180,X,.68)
    m.rod(P(-340,252),P(-421,272),34,113)
    m.tube(spline([P(-384,259),P(-571,315),P(-639,369),add(hand,rail,-64)],3),19,120,X)
  }
  m.group='bar'
  m.rod(add(hand,rail,-93),add(hand,rail,111),16.5,65,'rail-grip')
  if(!xr)m.rod(add(hand,rail,111),add(hand,rail,127),18,99)
}
export function hardware(m,q){
  if(q.xr)xride(m)
  else stepper(m)
  seat(m,q)
  for(const g of q.parts){
    pedals(m,g,q.xr)
    arm(m,g,q.xr)
  }
}

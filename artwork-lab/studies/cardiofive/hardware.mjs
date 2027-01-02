import {add,X,Y,Z,spline,rad} from '../../renderer/geometry.mjs'
import {sides,fore,up,track,rung} from './motion.mjs'

const disc=(m,p,w,r,c)=>m.rod(add(p,X,-w),add(p,X,w),r,c)
const curve=(m,path,r,tone)=>m.tube(spline(path,4),r,tone,X,.71)
function panel(m,P,w,h,a=-.45){
  const u=up(a),v=fore(a)
  for(const [d,b,r,tone] of [[0,0,29,148],[-27,11,11,102],[-39,52,4,67]]){
    const c=add(P,v,d)
    m.skin([[-1,-19],[-.94,-4],[-.87,0],[.87,0],[.94,-4],[1,-19]].map(([f,j])=>
      [...add(c,u,(h-b)*f/2),(w-b)/2+j,r]),X,v,tone,.37)
  }
}
function feet(m,A,B,w){
  m.group='base'
  for(const y of [A,B]){
    m.tube([[-w,y,53],[w,y,53]],[41,44],144,Z,.52)
    for(const s of sides)m.block([s*(w-42),y,44],[136,148,86],117,19)
  }
  m.group='frame'
}
function deck(m,g,l,toe,normal,w=90){
  const pt=(y,z)=>add(add(g.center,toe,y),normal,z)
  m.group='pedal'
  m.skin([-l,-l+23,l-21,l].map(x=>[...pt(x,-16),Math.abs(x)===l?w-13:w,16]),X,normal,95,.41,28,'platform')
  m.tube([pt(-l+38,-36),pt(l-43,-36)],[48,18],127,X,.46)
  m.rod(add(pt(-l+11,4),X,-w+7),add(pt(-l+11,4),X,w-7),11,133)
  return pt
}
function arc(m){
  m.group='frame'
  m.skin(spline([[96,126,1003,145],[221,167,999,233],[536,157,982,236],
    [766,136,923,216],[956,122,915,131]].map(([z,w,y,d])=>[0,y,z,w,d]),4),X,Y,137,.62)
  disc(m,[0,1013,503],171,222,117)
  disc(m,[0,1013,503],180,174,138)
  curve(m,[[0,919,887],[0,830,1046],[0,738,1186],[0,943,1473]],[93,43],167)
  panel(m,[0,924,1451],394,299)
  m.block([0,687,1232],[254,206,42],104,16)
  for(const s of sides){
    const x=s*382
    m.block([x,-632,34],[128,173,63],104,19)
    m.block([x,1121,34],[125,169,63],104,19)
    curve(m,[[x,-662,46],[x,-85,658],[x,208,966],[x,425,1030],[x,648,933],[x,1136,58]],[39,46],177)
    m.tube([[x,-430,995],[x,469,947]],[43,67],129,X,.52)
    m.rod([x,-153,997],[x,-161,1081],36,128)
    m.rod([x,-161,1081],[s*261,-161,1081],33,118)
    m.rod([x,602,914],[s*105,602,914],35,139)
    curve(m,[[s*302,602,914],[s*218,792,939],[s*112,885,934]],33,157)
    curve(m,[[x,-323,999],[x,-365,1128],[x,-431,1176],[x,-675,1169]],18,96)
  }
}
function lateral(m){
  m.group='base'
  for(const s of sides){
    const x=s*452
    curve(m,[[x,-589,68],[x,108,68],[x,552,65],[s*336,773,76],[s*204,854,76]],[58,49],137)
    m.block([x,-576,56],[139,182,105],106,27)
  }
  m.group='frame'
  m.skin(spline([[27,279,642,310],[113,326,617,360],[442,332,629,365],
    [692,297,667,308],[777,224,707,193]].map(([z,w,y,d])=>[0,y,z,w,d]),4),X,Y,134,.56)
  disc(m,[0,553,386],336,239,121)
  disc(m,[0,553,386],349,165,146)
  disc(m,[0,586,674],325,74,108)
  curve(m,[[0,848,618],[0,861,772],[0,758,1056],[0,604,1329]],[63,42],169)
  panel(m,[0,644,1333],380,323,-.54)
  for(const s of sides)curve(m,[[0,715,1111],[s*125,647,1114],[s*147,492,1126],[s*148,517,1257]],16,90)
}
function crossmotion(m,g,arc){
  const {s,hand,rail,P,bearing}=g
  const pt=deck(m,g,180,fore(g.pitch),up(g.pitch))
  m.group='drive'
  if(arc){
    m.tube([g.pivot,g.eye],[27,38],147,X,.49)
    m.rod(g.eye,pt(0,-45),25,119)
    disc(m,g.pivot,40,52,102)
    disc(m,g.eye,36,47,114)
    const end=P(132,-134)
    m.tube([g.pin,g.joint],[22,19],137,X,.53)
    m.tube([g.joint,g.drive],[23,28],129,X,.52)
    disc(m,g.joint,27,34,106)
    m.rod(g.drive,add(g.drive,X,-173*s),33,129)
    curve(m,[end,bearing,P(-45,141),P(-184,261),P(-184,341),add(hand,rail,-96)],24,116)
    curve(m,[add(hand,rail,98),P(-121,639),P(-53,656),P(-17,617),P(-25,543)],18,84)
  }else{
    const anchor=[g.center[0],477,366]
    m.tube([pt(23,-44),anchor],[48,31],142,X,.39)
    m.rod(anchor,[0,526,375],33,131)
    curve(m,[bearing,P(-124,103),P(-232,360),P(-212,507),add(hand,rail,-105)],22,123)
    const inner=add(hand,X,-107*s)
    for(const h of [-109,108])m.tube(spline([add(hand,rail,h),add(inner,rail,h),add(inner,rail,.62*h)],4),15,83)
    m.rod(add(inner,rail,-78),add(inner,rail,78),15,83)
  }
  disc(m,bearing,38,51,110)
  m.group='bar'
  m.rod(add(hand,rail,-118),add(hand,rail,121),16.5,65,'rail-grip')
}
function tsa(m,q){
  feet(m,-548,813,436)
  m.tube([[0,-548,67],[0,818,67]],[83,44],144,X,.42)
  m.tube([track(56),track(2318)],[94,80],157,X,.36)
  m.block(track(2278),[193,173,137],103,26)
  for(const s of sides){
    const C=z=>add(track(z),X,s*103)
    m.tube([C(119),C(2247)],[14,45],91,X,.31)
    curve(m,[C(718),[s*217,306,762],[s*346,153,958],[s*343,72,1148],
      [s*337,89,1227],[s*310,222,1258],C(1302)],18,110)
  }
  m.rod(track(1522),[0,501,1552],43,133)
  panel(m,[0,502,1556],283,212,-.33)
  for(const g of q.parts){
    const {slide,bar,s,hand}=g
    const pt=deck(m,g,132,Y,Z,83)
    m.group='drive'
    for(const p of [slide,bar])m.tube([add(p,[s*123,-18,-64]),add(p,[s*123,18,64])],[26,58],113,X,.5)
    m.rod(add(slide,X,s*123),pt(25,-38),28,125)
    m.rod(add(bar,X,s*123),add(hand,X,-90*s),21,137)
    m.group='bar'
    m.rod(add(hand,X,-97*s),add(hand,X,121*s),16.5,65,'rail-grip')
  }
}
function jlx(m,q){
  const right=up(40*rad)
  m.group='frame'
  for(const s of sides){
    const F=(i,h,x=355)=>add(add(rung(i),X,s*x),right,h)
    m.skin(spline([[32,638,764],[157,631,863],[789,943,460],[1426,1228,218],[1611,1436,151]]
      .map(([z,y,d])=>[s*346,y,z,41,d]),3),X,Y,141,.51)
    m.tube([F(-.45,-23),F(8.7,-23)],[42,59],110,X,.45)
    disc(m,F(8.7,-71),47,118,148)
    disc(m,[s*346,1265,185],49,164,119)
    curve(m,[F(4.77,-19),F(5.16,104),F(6.24,184),F(7.18,222),F(7.39,285),F(6.07,518)],19,99)
    m.tube([F(-.28,-33),F(-.84,-53)],[43,60],121,X,.41)
  }
  m.tube([add(rung(-.4),right,-101),add(rung(8.7),right,-101)],[317,21],76,X,.39)
  const offset=(1-Math.cos(q.p.t*Math.PI))*.5
  m.group='bar'
  for(let i=0;i<10;i++){
    const f=i-offset
    if(f<-.47||f>8.61)continue
    disc(m,rung(f),347,25.4,177)
    for(const s of sides)disc(m,add(rung(f),X,s*303),26,33,133)
  }
  m.group='frame'
  const ctr=add(rung(8.01),right,35)
  disc(m,ctr,374,29,115)
  panel(m,add(ctr,right,31),298,211,-.81)
  const belt=add(q.p.hip,[0,Math.sin(61*rad),Math.cos(61*rad)],121)
  m.group='belt'
  const u=up(-61*rad)
  m.skin([-35,35].map(z=>[...add(belt,u,z),162,126]),X,fore(-61*rad),77,.86)
  m.rod(add(belt,X,157),add(rung(.24),X,322),5,55)
}
function rope(m){
  feet(m,439,1129,411)
  for(const s of sides){
    const x=s*363
    m.tube([[x,429,64],[x,1129,64]],[41,39],149,X,.39)
    m.tube([[x,936,61],[x,936,2328]],[44,44],134,X,.32)
    m.rod([x,489,76],[x,933,442],24,163)
  }
  m.block([0,936,2201],[769,91,93],136,12)
  m.block([0,804,2157],[115,297,98],149,16)
  m.block([0,706,2154],[176,154,202],108,22)
  const hub=[0,591,2118]
  disc(m,hub,146,172,137)
  disc(m,hub,154,136,106)
  disc(m,hub,159,68,149)
  disc(m,hub,164,33,87)
  m.group='bar'
  m.rod([0,449,309],[0,449,2118],16.5,71,'rail-grip')
  m.rod([0,733,309],[0,733,2118],16.5,94)
  for(const s of sides)m.tube(Array.from({length:25},(_,i)=>[0,591+142*Math.cos(i*Math.PI/24),
    (s<0?309:2118)+s*142*Math.sin(i*Math.PI/24)]),16.5,84,X)
  for(let z=340;z<2094;z+=49)m.line([[-11,436,z+15],[0,432,z+8],[13,438,z],[16,449,z-5]],3,46)
}
export function equipment(m,q){
  if(q.name==='arc'||q.name==='lateralx'){
    if(q.name==='arc')arc(m)
    else lateral(m)
    q.parts.forEach(g=>crossmotion(m,g,q.name==='arc'))
  }else if(q.name==='jlx')jlx(m,q)
  else if(q.name==='tsa')tsa(m,q)
  else rope(m)
}

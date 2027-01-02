import {X,Y,Z,rad,add,sub,mul,len,unit,dot} from '../../renderer/geometry.mjs'
import {solveSeated} from '../../character/articulated.mjs'

export const sides=[-1,1]
const table={
  upright:{code:'DFC-DGE',hip:[0,-204,1066],lean:18,hub:322,r:168,phase:9,x:170},
  recline:{code:'DFD-DGE',hip:[0,-772,691],lean:-15,hub:421,r:166,phase:124,x:164},
  studio:{code:'D92RNN',hip:[0,-195,1077],lean:39,hub:333,r:172.5,phase:54,x:161},
  fan:{code:'OTHER-AIR-BIKE',hip:[0,-201,1111],lean:24,hub:370,r:170,phase:53,x:203},
  arm:{code:'DF7-DGE',hip:[0,-490,977],lean:5,hub:1375,r:152,phase:-35,x:224}
}

export const pedalOffset=118
export const pedalDepth=13
const YZ=a=>[0,Math.sin(a),Math.cos(a)]
const angle=d=>Math.atan2(d[1],d[2])
// Each moving handle on the fan bike is a rocker. Its lower eye must lie
// on two circles, one about the fan pivot and one about the driving pin.
function linkage(s,crank,hub) {
  const shaft=add(hub,X,s*118)
  const pin=add(shaft,crank,43)
  const bearing=[118*s,580,382],lower=192,tie=610
  const offset=sub(pin,bearing),d=len(offset)
  const a=angle(offset)-Math.acos((lower*lower+d*d-tie*tie)/(2*lower*d))
  const eye=add(bearing,YZ(a),lower)
  const lift=YZ(a+Math.PI)
  const fore=[0,lift[2],-lift[1]]
  const point=(h,y=0,x=0)=>add(add(add(bearing,lift,h),fore,y),X,s*x)
  const hand=point(855,-279,107)
  const shaftPath=[eye,bearing,point(101,-2,81),point(285,-21,171),point(648,-125,191),
    point(763,-176,191),point(816,-217,191),point(855,-279,191)]
  return {pin,eye,bearing,hand,shaftPath,lower,tie}
}

export function motion(variant,t){
  const cfg=table[variant]
  if(!cfg)throw Error('Unknown cycle')
  const {hip,hub,r,x,lean,phase}=cfg
  const axis=[0,0,hub]
  const crank=sides.map(s=>mul(YZ(phase*rad+t*Math.PI),s))
  const arm=variant==='arm',fan=variant==='fan',rec=variant==='recline'
  const centers=sides.map((s,i)=>add(add(axis,X,s*x),crank[i],r))
  const links=fan?sides.map((s,i)=>linkage(s,crank[i],axis)):[]
  const hands=sides.map((s,i)=>{
    const pole=add(hip,[s*391,174,82])
    if(rec)return {hand:[s*264,-685,671],rail:Y,palm:-s,pole:add(hip,[s*355,-325,76])}
    if(arm)return {hand:centers[i],rail:X,palm:1,pole}
    if(fan)return {hand:links[i].hand,rail:X,palm:1,pole}
    const hand=variant==='studio'?[s*218,482,1096]:[s*211,295,1108]
    return {hand,rail:X,palm:1,pole}
  })
  const feet=sides.map((s,i)=>{
    if(arm)return {sole:[s*157,-466,48],normal:Z,toe:Y,kneePole:[s*140,-150,1190]}
    const theta=(rec?31+8*crank[i][2]+13*crank[i][1]:-16-11*crank[i][2]+11*crank[i][1])*rad
    const toe=[0,Math.cos(theta),Math.sin(theta)],normal=[0,-toe[2],toe[1]]
    const sole=add(add(centers[i],toe,-pedalOffset),normal,pedalDepth)
    const kneePole=add(hip,[s*131,420,439])
    return {sole,normal,toe,kneePole}
  })
  const p=solveSeated({hip,lean,drop:rec?23:12,reach:rec?0:18,hands,feet,t})
  p.ties=[]
  for(const l of p.legs)l.ankleAngle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
  return {variant,code:cfg.code,r,axis,centers,links,crank,p,rec,fan,arm}
}

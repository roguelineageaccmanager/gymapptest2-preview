// Guided pulldowns, kept separate from the cable MNLC. Dimensions in millimetres.
import assert from 'node:assert/strict'
import {Model, X,Y,Z,rad,add,sub,mul,unit,cross,dot,len,mix,spline,ortho} from '../../renderer/geometry.mjs'
import {solveArm} from '../../character/articulated.mjs'
import {arm,leg,pelvis,torso} from '../../character/figure.mjs'
import {pose as seated} from '../../poses/pulldown.mjs'

import {checkFingers,meshPoints} from '../../studies/pulldowns/quality.mjs'
import {enclosure} from '../../studies/mnac/tower.mjs'
import {beam,tube,pad,disc,sleeve,tilt} from '../../studies/mg50/parts.mjs'
export const variants=['mnvp','mnvpSingle','mngc','mngcSingle','mg20','mg20Single','mg20Under']
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','bar','link','support']}}
export const detailTime=()=>.27
const sides=[-1,1]
const legs=seated('overhand',0).legs
const distance=(a,b)=>len(sub(a,b))

const units={
 mnvp:{pivot:[175,600,1370],hand:[321,38,1692],axis:[1,.11,0],rail:[1,.22,-.04],span:40},
 mngc:{pivot:[145,-661,1210],hand:[229,-107,1750],axis:[1,-.22,0],rail:[1,.04,.32],span:-47},
 mg20:{pivot:[159,886,1215],hand:[302,244,1947],axis:[1,.08,0],rail:[1,-.12,0],start:18,span:33}
}
function motion(code,s,t){
 const u=units[code],side=([x,y,z])=>[x*s,y,z],across=([x,y,z])=>unit([x,y*s,z*s])
 const pivot=side(u.pivot),axis=across(u.axis),angle=((u.start||0)+u.span*t)*rad
 const rot=v=>add(add(mul(v,Math.cos(angle)),cross(axis,v),Math.sin(angle)),axis,dot(v,axis)*(1-Math.cos(angle)))
 const at=(x,y,z)=>add(pivot,rot(sub(side([x,y,z]),pivot)))
 const hand=at(...u.hand),rail=rot(across(u.rail)),horn=rot(unit([s,.03,.015]))
 const load=add(at(291,1410,886),horn,82.5)
 return {s,t,angle,pivot,axis,at,rot,hand,rail,horn,load}
}
function assembly(v,t){
 const code=v.slice(0,4),single=v.endsWith('Single'),under=v.endsWith('Under')
 const actions=sides.map(s=>motion(code,s,single&&s===-1?-(units[code].start||0)/units[code].span:t))
 const arms=actions.map(({s,hand,rail})=>{
  if(single&&s===-1)return restHand(code==='mngc')
  const S=[s*(192+10*t),-221-12*t,1134-41*t]
  const pole=mix([s*(under?202:354),-67,1340],[s*(under?251:383),-236,762],t)
  return solveArm(S,s,{hand,rail,palm:under?-1:1,pole,wristLimit:23})
 })
 return {code,single,under,actions,arms,legs,t,rise:actions.reduce((sum,a)=>sum+Math.abs(a.angle)*96,0)}
}
function restHand(lap){
 const S=[-197,-224,1107],wrist=lap?[-198,12,650]:[-204,95,744],axis=unit(sub(wrist,S)),d=distance(S,wrist)
 const a=(322**2-267**2+d*d)/(2*d),r=Math.sqrt(322**2-a*a)
 const elbow=add(add(S,axis,a),ortho(sub([-297,-198,821],S),axis),r)
 const direction=unit(lap?[.45,.85,-.28]:[.38,.93,0]),hand=add(wrist,direction,67)
 return {s:-1,S,rail:unit([.93,-.38,0]),palm:1,rest:true,lap,wrist,hand,elbow,direction,flex:Math.acos(dot(unit(sub(elbow,S)),unit(sub(wrist,elbow))))/rad,
  bend:Math.acos(dot(unit(sub(wrist,elbow)),direction))/rad}
}

function drawFree(m,a){
 const layer=new Model()
 arm(layer,a)
 m.meshes.push(...layer.meshes.filter(o=>o.group!=='hand'))
 m.lines.push(...layer.lines.filter(o=>o.group!=='hand'))
 m.group='hand'
 if(!a.lap){
  m.skin(spline([[-206,87,744,23,17],[-204,95,744,27,22],[-193,119,744,33,22],[-184,145,745,40,20],[-176,166,742,43,17],[-169,182,739,41,15],[-166,190,735,37,12]]),X,Z,255,.82,32)
  for(const [j,end] of [74,83,78,64].entries()){
   const x=-139-21*j
   const pts=[[11,0,10.6],[26,4,10.4],[end*.62,10,10],[end*.84,13,9],[end-3,14,8.5],[end,14,5],[end+1,14,2]]
   m.tube(spline(pts.map(([th,d,r])=>[x+d,167+(65+r)*Math.sin(th*rad),660+(65+r)*Math.cos(th*rad),r])),10,255,X,.88,16,'finger')
  }
  m.tube(spline([[-177,126,742,14],[-157,135,741,15],[-135,147,739,13],[-117,162,737,11],[-108,176,735,10],[-105,179,735,4]]),11,255,Z,.96,20,'finger')
  return
 }
 m.skin(spline([[-201,5,653,22,18],[-198,13,651,26,21],[-181,43,640,37,18],[-163,79,630,43,16],[-152,98,624,38,12]]),X,Z,255,.82,32)
 for(let j=0;j<4;j++){
  const x=-127-j*20,extra=j===3?14:0,h=[1,5,6,3][j]
  m.tube(spline([[x-2,86,625+h,10],[x+8,110,616+h,10],[x+13,135-extra,607+h,9],[x+10,157-extra,597+h,8],[x+9,161-extra,594+h,4]]),9,255,X,.88,16,'finger')
 }
 m.tube(spline([[-156,32,645,13],[-140,52,640,13],[-115,68,630,11],[-104,83,617,9],[-101,90,613,4]]),11,255,Z,.96,20,'finger')
}
const pipe=(m,points,r,tone=155,axis=X)=>m.tube(spline(points),r,tone,axis,.62)
function saddle(m,back){
 m.group='base'
 m.block([0,-124,411],[293,319,64],102,21,.43)
 m.block([0,-124,370],[222,302,31],79,11)
 if(back){
  tube(m,[[0,-460,58],[0,-368,310],[0,-318,495],[0,-453,1026],[0,-491,1314]],88,77,165)
  beam(m,[0,-335,354],[0,-19,354],92,48)
  m.block([0,-465,10],[126,125,20],72,8)
  m.group='pad'
  pad(m,[0,-320,790],tilt(103),275,558,82,106)
  pad(m,[0,-365,1170],Z,279,207,82,106)
  return
 }
 tube(m,[[0,206,35],[0,205,390],[0,209,662]],86,74,155)
 beam(m,[0,-247,348],[0,206,382],80,66)
 m.block([0,202,359],[99,96,164],90,10)
 for(let j=0;j<5;j++)m.rod([42,207,305+j*27],[53,207,305+j*27],8,195)
 m.group='support'
 m.rod([-287,167,660],[287,167,660],19,135)
 m.rod([0,167,660],[0,210,660],28,130)
 for(const s of sides){
  const pt=x=>[s*x,167,660]
  m.rod(pt(74),pt(274),65,86,'roller')
  m.rod(pt(269),pt(279),58,101)
  m.rod(pt(276),pt(282),26,82)
  m.rod(pt(281),pt(286),15,166)
 }
}
function selector(m,p){
 const back=p.code==='mngc',d=back?-1:1,baseY=back?-454:206,postY=back?-661:600,pz=units[p.code].pivot[2]
 const tower=new Model()
 enclosure(tower,[0,0,0],p.rise)
 for(const o of tower.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>[-665-x,postY-290*d+y,z])})
 m.group='base'
 beam(m,[0,baseY,59],[0,postY,59],96,88)
 m.block([-333,postY,72],[690,100,85],151,14)
 m.block([0,postY,10],[136,148,20],70,7)
 m.block([0,baseY,10],[132,115,20],70,7)
 m.rod([0,postY,64],[0,postY,pz-5],47,166)
 m.block([-332,postY,795],[676,89,80],152,18)
 m.rod([-258,postY,pz],[258,postY,pz],42,156)
 if(back){
  beam(m,[0,postY,1050],[0,-435,1050],70,70)
  beam(m,[0,-438,1170],[0,-381,1170],148,94)
 }else{
  tube(m,[[0,202,590],[0,231,926],[0,329,1007],[0,postY,1070]],85,88,157)
  beam(m,[0,243,920],[0,-11,947],52,56)
  m.group='pad'
  pad(m,[0,-13,938],Z,198,228,93,105)
  m.group='base'
  pipe(m,[[-221,206,1271],[-166,211,1139],[0,215,1109],[166,211,1139],[221,206,1271]],24,86)
  m.rod([0,212,923],[0,215,1112],36,132)
 }
 for(const a of p.actions){
  const {s,pivot,axis,at}=a,o=mul(axis,s),ax=d=>add(pivot,o,d)
  const axleDistance=back?145:175
  m.group='base'
  m.rod(ax(-81),ax(89),31,82)
  m.rod(ax(76),ax(94),18,206)
  const cam=ax(-65),low=[cam[0],postY,808]
  m.rod(add(low,X,-24),add(low,X,24),57,105)
  m.rod(add(low,X,-26),add(low,X,26),18,202)
  m.tube([add(cam,Y,d*154),add(low,Y,d*56),add(low,Z,-55),[-561,postY,748]],4,51)
  m.group='lever'
  m.rod(ax(-90),ax(-40),153,122,'cam')
  m.rod(ax(-40),ax(-35),145,157)
  const weight=at(axleDistance,postY+215*d,pz-94)
  beam(m,pivot,weight,47,62,138)
  m.rod(add(weight,X,-36),add(weight,X,36),66,94)
  m.rod(add(weight,X,-41),add(weight,X,41),18,180)
  pipe(m,[pivot,at(axleDistance,postY-102*d,pz+70),at(99,postY-217*d,1610),at(80,postY-284*d,1676),at(71,back?-234:167,1712)],30,150)
 }
}
function plates(m,p){
 m.group='base'
 tube(m,[[0,205,56],[0,1170,56],[0,1340,56]],94,89,166)
 m.block([0,205,13],[117,95,26],69,7)
 m.block([0,908,76],[1050,84,86],147,12)
 tube(m,[[0,201,635],[0,209,899],[0,296,1057],[0,870,1083]],93,86,159)
 m.block([0,870,1084],[420,99,66],155,10)
 for(const a of p.actions){
  const {s,pivot,at,horn,axis}=a
  const pt=(x,y,z)=>[x*s,y,z],ax=d=>add(pivot,axis,d*s)
  m.group='base'
  pipe(m,[pt(444,910,60),pt(458,1322,60),pt(365,1400,60),pt(0,1400,60)],[49,35],156,Z)
  m.block(pt(445,910,15),[97,114,30],74,9)
  tube(m,[pt(191,908,70),pt(173,822,307),pt(165,758,844),pt(156,814,1109),pivot],94,93,153)
  m.rod(ax(-58),ax(63),50,97)
  m.rod(ax(57),ax(67),26,205)
  tube(m,[pt(312,1390,75),pt(310,1392,502),pt(299,1402,842)],57,64,126)
  const storage=x=>pt(194+x,825,352)
  sleeve(m,storage,-26,285)
  disc(m,storage,39,true,322)
  m.group='lever'
  const front=at(115,424,1700),hub=at(291,1410,886)
  beam(m,front,pivot,112,96,177)
  beam(m,pivot,hub,101,93,184)
  m.rod(ax(-68),ax(70),32,144)
  m.rod(ax(67),ax(77),17,197)
  m.rod(add(front,X,-55),add(front,X,55),48,146)
  m.group='load'
  const peg=x=>add(hub,horn,x)
  sleeve(m,peg,5,327)
  disc(m,peg,55,false)
 }
}
function handles(m,p){
 for(const a of p.actions){
  const {s,at,hand,rail}=a
  const point=d=>add(hand,rail,d*s)
  const pure=p.code==='mg20',back=p.code==='mngc'
  m.group='link'
  if(pure)pipe(m,[at(115,424,1700),at(348,387,1733),at(481,321,1832),at(458,246,1931),point(95)],17,151)
  else pipe(m,[at(71,back?-234:167,1712),at(56,back?-154:73,1729),point(-115),point(-79)],19,146)
  m.group='bar'
  m.rod(point(-102),point(102),16.5,102,'rail-grip')
  for(const d of [-101,101])m.rod(point(d-6),point(d+6),18,72)
 }
}
export function scene(v,t){
 const p=assembly(v,t),m=new Model()
 saddle(m,p.code==='mngc')
 if(p.code==='mg20')plates(m,p)
 else selector(m,p)
 handles(m,p)
 torso(m,t)
 pelvis(m)
 for(const l of p.legs)leg(m,l)
 for(const a of p.arms){
  if(!a.rest)arm(m,a)
  else drawFree(m,a)
 }
 m.pose=p
 m.audit={machine:p.code,grips:p.actions.map(a=>a.hand),contacts:p.arms.map(a=>a.hand),rotation:p.actions.map(a=>a.angle/rad),
  ...(p.code==='mg20'?{loads:p.actions.map(a=>a.load)}:{stackRise:p.rise})}
 return m
}

const near=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,'Expected '+b+', saw '+a)
function auditMesh(m){
 const {code,single}=m.pose
 checkFingers(m)
 const feet=meshPoints(m,'leg')
 for(const s of sides)near(Math.min(...feet.filter(p=>p[0]*s>0).map(p=>p[2])),0)
 if(code!=='mngc'){
  const thigh=feet.filter(([x,y,z])=>Math.abs(x)>75&&Math.abs(x)<275&&z>400&&Math.abs(y-167)<70)
  near(Math.min(...thigh.map(([,y,z])=>Math.hypot(y-167,z-660))),65,1)
 }
 const body=meshPoints(m,'body')
 if(code==='mngc'){
  const points=body.filter(([x,,z])=>Math.abs(x)<100&&z>562&&z<1067)
  near(Math.min(...points.map(p=>dot(sub(p,[0,-320,790]),tilt(13)))),41,1)
 }
 if(code==='mnvp')near(Math.max(...body.filter(([x,,z])=>Math.abs(x)<100&&z>830&&z<1052).map(p=>p[1])),-59.5,1)
 if(code==='mg20'){
  for(const [j,obj] of m.meshes.filter(o=>o.tag==='disc').entries()){
   const a=m.pose.actions[j]
   near(Math.max(...obj.verts.map(p=>len(cross(sub(p,a.load),a.horn)))),225)
  }
  assert.equal(m.meshes.filter(o=>o.tag==='disc').length,2)
 }
 if(single){
  const hand=m.meshes.filter(o=>o.group==='hand').slice(0,6)
  const lap=[...feet,...meshPoints(m,'shorts')].filter(([x,y,z])=>x<0&&y>=0&&z>480)
  for(const o of hand){
   let gap=Infinity
   for(const p of o.verts){
    if(code!=='mngc')gap=Math.min(gap,Math.hypot(p[1]-167,p[2]-660)-65)
    else for(const q of lap)if(Math.abs(p[0]-q[0])<4&&Math.abs(p[1]-q[1])<5)gap=Math.min(gap,p[2]-q[2])
   }
   near(gap,0,1.1)
  }
 }
}
export function validate(){
 const results={}
 for(const v of variants){
  const start=assembly(v,0)
  let prev,maxStep=0,maxWrist=0,maxFlex=0,minFlex=180
  for(let i=0;i<=100;i++){
   const p=assembly(v,i/100)
   for(const [j,a] of p.arms.entries()){
    const k=p.actions[j],b=start.actions[j]
    near(distance(a.S,a.elbow),322)
    near(distance(a.elbow,a.wrist),267)
    near(distance(a.wrist,a.hand),67)
    if(a.rest){
     near(distance(a.hand,start.arms[j].hand),0)
     near(distance(k.hand,b.hand),0)
     near(distance(k.load,b.load),0)
     near(k.angle,0)
    }else{
     near(distance(a.hand,k.hand),0)
     near(distance(a.hand,k.pivot),distance(b.hand,b.pivot))
     near(distance(k.load,k.pivot),distance(b.load,b.pivot))
     near(distance(k.load,k.hand),distance(b.load,b.hand))
     if(prev){
      assert.ok(a.hand[2]<prev.arms[j].hand[2])
      if(p.code==='mg20')assert.ok(k.load[2]>prev.actions[j].load[2])
      else assert.ok(p.rise>prev.rise)
     }
    }
    if(prev)maxStep=Math.max(maxStep,distance(a.elbow,prev.arms[j].elbow))
    maxWrist=Math.max(maxWrist,a.bend)
    minFlex=Math.min(minFlex,a.flex)
    maxFlex=Math.max(maxFlex,a.flex)
   }
   prev=p
  }
  assert.ok(maxStep<25&&maxWrist<24&&maxFlex<148&&minFlex>10,v+' '+[maxStep,maxWrist,maxFlex,minFlex])
  for(const t of [0,detailTime(v),1])auditMesh(scene(v,t))
  results[v]={samples:101,meshChecks:3,maxStep,maxWrist,minFlex,maxFlex,
    riseMm:prev.code==='mg20'?prev.actions[1].load[2]-start.actions[1].load[2]:prev.rise}
 }
 return results
}

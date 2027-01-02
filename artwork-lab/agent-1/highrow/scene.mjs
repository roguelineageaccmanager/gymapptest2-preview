// Single-arm IL-HR, fixed angled overhand grip. +Y faces the chest pad. mm.
import assert from 'node:assert/strict'
import {X,Y,Z,rad, Model, unit, dot, add, sub, mul, len, cross, spline} from '../../renderer/geometry.mjs'
import {solveSeated, drawSeated} from '../../character/articulated.mjs'
export const variants=['overhand','bothOverhand']
export const views={full:{yaw:65,elevation:32,pad:1.07,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['gripping','workingBar','forearm','body','arm','hand','pad','brace'],pad:1.08}}
export const detailTime=()=>.44
const sides=[-1,1],hip=[0,-65,643],lean=10
const brace=[-58,421,889],grip=unit([0,-.17,1])
function lever(s,t){
  const axle=unit([1,s*.16,s*.24]),axis=mul(axle,s),pivot=[s*324,-470,1770]
  const angle=-t*.737
  const rotate=v=>add(add(mul(v,Math.cos(angle)),cross(axle,v),Math.sin(angle)),axle,dot(axle,v)*(1-Math.cos(angle)))
  const map=(x,y,z)=>add(pivot,rotate(sub([s*x,y,z],pivot)))
  const rail=rotate(unit([1,s*.85,-s*.37])),hand=map(128,474,1696)
  const horn=map(501,-947,1406),out=rotate([s,0,0])
  return {s,t,pivot,axis,angle,rotate,map,hand,rail,horn,out}
}
export function assembly(t,both=false){
  const arms=[lever(-1,both?t:0),lever(1,t)],work=arms[1]
  const feet=sides.map(s=>({sole:[s*210,256,0],normal:Z,toe:unit([s*.14,1,0]),kneePole:[s*225,415,545]}))
  const hands=[{hand:brace,rail:grip,palm:1,pole:[-364,44,728]},
    {hand:work.hand,rail:work.rail,palm:1,pole:[450,-220,1580-t*450],wristLimit:24}]
  if(both)hands[0]={hand:arms[0].hand,rail:arms[0].rail,palm:1,pole:[-450,-220,1580-t*450],wristLimit:24}
  const pose=solveSeated({hip,lean,reach:[both?44-67*t:13,44-67*t],drop:[both?-20+32*t:18,-20+32*t],hands,feet,t})
  return {arms,pose}
}
const axle=(m,c,r,l,axis=X,tone=132,tag='')=>m.rod(add(c,axis,-l/2),add(c,axis,l/2),r,tone,tag)
const box=(m,a,b,w=39,h=25,tone=154,axis=X)=>m.tube([a,b],[w,h],tone,axis,.34)
const saddle=[0,183.26,985]
function station(m) {
  m.group='base'
  box(m,[0,-430,47],[0,575,47],44,36)
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    const bolt=(q)=>{axle(m,q,19,64,X,82);axle(m,q,10,70,X,208)}
    box(m,p(0,-328,52),p(528,-968,52),44,36,154,Z)
    m.block(p(498,-944,9),[140,114,18],72,8)
    m.block(p(52,547,9),[132,118,18],72,8)
    box(m,p(0,547,50),p(95,547,50),35,33,156,Y)
    bolt(p(46,540,49))
    const p1=p(424,-698,49),p2=p(512,-938,54)
    m.tube(spline([p1,p(391,-577,721),p(383,-556,970),p(365,-552,1100),p(348,-498,1360),p(324,-470,1770)]),[27,44],147,X,.3)
    m.tube(spline([p2,p(495,-831,865),p(466,-750,1310),p(449,-710,1410),p(393,-639,1465),p(326,-514,1530)]),[26,41],153,X,.32)
    for (const [y,z,x] of [[-845,622,498],[-792,1064,478]]){
      box(m,p(x,y,z),p(82,-305,z),24,24,142,Z)
      axle(m,p(x+92,y,z),18,212,X,207)
      axle(m,p(x+190,y,z),20,18,X,91)
      bolt(p(x,y,z))
    }
    box(m,p(82,-305,621),p(82,-305,1065),24,24,146)
    box(m,p(82,-305,625),p(0,-305,625),24,24,146,Y)
    const a=lever(s,0)
    box(m,p(367,-521,1462),a.pivot,40,44)
    axle(m,a.pivot,54,208,a.axis,96)
    axle(m,a.pivot,29,220,a.axis,212)
    axle(m,a.pivot,13,227,a.axis,77)
    box(m,p(316,-481,1643),p(0,-464,1643),29,31,158,Z)
    for(const z of [1410,1540,1660])bolt(p(363,-506,z))
  }
  box(m,[0,-68,66],[0,-68,480],35,33)
  box(m,[0,-232,437],[0,-66,437],42,28,110)
  for(let i=0;i<8;i++)axle(m,[0,-69,250+i*21],6,76,X,84)
  m.block([0,-68,324],[97,97,96],109,9)
  axle(m,[64,-68,325],14,47,X,188)
  axle(m,[85,-68,325],24,33,X,83)
  m.block([0,-56,448],[310,289,28],78,9)
  m.block([0,-56,500],[323,308,80],103,26,.46)
  box(m,[0,477,72],[0,477,894],34,33)
  m.tube(spline([[0,477,860],[0,477,1015],[0,464,1088],[0,420,1128],[0,340,1134],[0,265,1122]]),[29,29],147,X,.49)
  box(m,[0,264,1122],[0,222,838],45,22,92)
  m.group='pad'
  m.block([0,0,0],[202,114,307],96,19,.43)
  const c=Math.cos(lean*rad),d=Math.sin(lean*rad)
  m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>add(saddle,[x,c*y+d*z,c*z-d*y]))
  m.group='base'
  m.block([0,477,773],[101,94,189],89,13)
  box(m,[0,475,819],[0,296,819],46,24)
  box(m,[-286,296,788],[286,296,788],44,19,157,Y)
  for(const s of sides){
    axle(m,[s*161,296,738],58,239,X,90)
    axle(m,[s*161,296,738],28,255,X,122)
  }
  m.group='brace'
  box(m,[-58,436,788],[0,436,788],21,18,141,Y)
  axle(m,brace,16,194,grip,88,'grip')
  axle(m,add(brace,grip,-94),23,32,grip,150)
  axle(m,add(brace,grip,94),17,10,grip,154)
}
function leverMesh(m,a,both){
  const {s,pivot,map,axis,out,horn,hand,rail}=a
  const top=map(326,-503,1904),end=map(225,568,1929)
  m.group=s===1||both?'active':'parked'
  box(m,top,end,28,42,180,axis)
  box(m,top,pivot,35,47,154,axis)
  box(m,top,horn,36,43,177,axis)
  box(m,pivot,horn,35,38,151,axis)
  axle(m,horn,51,110,out,85)
  axle(m,horn,22,120,out,196)
  axle(m,add(horn,out,97),25,259,out,200)
  axle(m,add(horn,out,226),26,9,out,103)
  if(s>0||both){
    const disc=add(horn,out,91)
    axle(m,disc,222,44,out,75,'disc')
    axle(m,disc,201,49,out,136)
    axle(m,disc,163,51,out,121)
    axle(m,disc,68,57,out,84)
    axle(m,disc,46,61,out,193)
    axle(m,disc,185,50,out,158)
    for(const i of [-1,1])axle(m,add(disc,a.rotate(Z),i*132),20,55,out,86)
  }
  const q=d=>add(hand,rail,s*d)
  const root=map(236,567,1798)
  axle(m,end,20,127,a.rotate(Z),105)
  m.group=s>0||both?'workingBar':'bar'
  m.tube(spline([end,root,map(232,562,1708),map(224,557,1675),q(112),q(90)]),17,79)
  axle(m,hand,16.5,202,rail,72,'grip')
  axle(m,q(-98),18,10,rail,164)
}
export function scene(variant,t){
  assert.ok(variants.includes(variant))
  const both=variant==='bothOverhand'
  const m=new Model(),{arms,pose}=assembly(t,both)
  station(m)
  arms.forEach(a=>leverMesh(m,a,both))
  drawSeated(m,pose)
  for(const o of m.meshes)if(o.verts[0][0]>0){
    if(o.group==='hand')o.group='gripping'
    if(o.group==='arm'&&o.verts.length===1312)o.group='forearm'
  }
  for(const o of m.lines)if(o.path[0][0]>0){
    if(o.group==='hand')o.group='gripping'
    if(o.group==='arm'&&[7,11].includes(o.width)&&o.path.every(p=>len(sub(p,pose.arms[1].wrist))<258))o.group='forearm'
  }
  m.audit={contacts:pose.arms.map(a=>a.hand),pivots:arms.map(a=>a.pivot),movingHorn:arms[1].horn,...(both?{leftMovingHorn:arms[0].horn}:{parkedHorn:arms[0].horn}),
    elbowFlex:pose.arms.map(a=>a.flex),wristBend:pose.arms.map(a=>a.bend),rails:pose.arms.map(a=>a.rail),activeSide:both?'both':1}
  return m
}
const check=(x,y,tol=1e-4)=>assert.ok(Math.abs(x-y)<tol,'Expected '+y+', got '+x)
const distance=(a,b)=>len(sub(a,b))
function checkMesh(m){
  const {pose,meshes}=m
  const fingers=meshes.filter(o=>o.tag==='finger')
  assert.equal(fingers.length,10)
  let gap=Infinity
  for(const [i,arm] of pose.arms.entries()){
    const {hand,rail}=arm
    const g=meshes.find(o=>o.tag==='grip'&&o.group===(i||m.audit.activeSide==='both'?'workingBar':'brace')&&o.verts[0][0]*arm.s>0)
    const ring=vs=>vs.reduce((a,p)=>add(a,p,1/vs.length),[0,0,0])
    const a=ring(g.verts.slice(0,24)),b=ring(g.verts.slice(-24))
    check(len(cross(sub(hand,a),rail)),0)
    assert.ok(dot(sub(hand,a),sub(hand,b))<0)
    for(const f of fingers.filter(o=>o.group===(i?'gripping':'hand'))){
      const d=Math.min(...f.verts.map(p=>len(cross(sub(p,hand),rail))))
      assert.ok(d>11&&d<17.5)
    }
  }
  const n=[0,Math.cos(lean*rad),-Math.sin(lean*rad)]
  for(const o of meshes.filter(o=>o.group==='body'))for(const p of o.verts)
    if(Math.abs(p[0])<100&&p[2]>846&&p[2]<1129)gap=Math.min(gap,dot(n,sub(saddle,p))-57)
  check(gap,0,.1)
  const plate=meshes.find(o=>o.tag==='disc'&&o.verts[0][0]>0)
  const arm=lever(1,pose.t)
  check(Math.max(...plate.verts.map(p=>len(cross(sub(p,arm.horn),arm.out)))),222)
  return gap
}
function inspect(variant){
  const both=variant==='bothOverhand'
  const initial=assembly(0,both),final=assembly(1,both)
  let maxBend=0,maxStep=0,last
  for(let n=0;n<=100;n++){
    const {arms,pose}=assembly(n/100,both),active=pose.arms[1]
    for(const a of pose.arms){
      check(distance(a.S,a.elbow),322)
      check(distance(a.elbow,a.wrist),267)
      check(distance(a.wrist,a.hand),67)
      assert.ok(a.flex>10&&a.flex<145&&a.bend<25)
      maxBend=Math.max(maxBend,a.bend)
    }
    for(const l of pose.legs){
      check(distance(l.hip,l.knee),434);check(distance(l.knee,l.ankle),435);check(l.sole[2],0)
    }
    check(distance(pose.arms[0].hand,both?arms[0].hand:brace),0)
    check(distance(active.hand,arms[1].hand),0)
    if(both)check(arms[0].horn[2],arms[1].horn[2])
    else check(distance(arms[0].horn,initial.arms[0].horn),0)
    check(distance(arms[1].horn,active.hand),distance(initial.arms[1].horn,initial.arms[1].hand))
    if(last){
      assert.ok(arms[1].horn[2]>last.horn[2]&&active.hand[2]<last.hand[2]&&active.hand[1]<last.hand[1])
      maxStep=Math.max(maxStep,distance(active.elbow,last.elbow))
    }
    last={...active,horn:arms[1].horn}
  }
  assert.ok(maxStep<25)
  const samples=[0,.25,detailTime(),.5,.75,1].map(t=>scene(variant,t))
  const fixed=m=>m.meshes.filter(o=>['base','pad','brace','parked','bar'].includes(o.group))
  for(const m of samples)assert.deepEqual(fixed(m),fixed(samples[0]))
  const gap=Math.max(...samples.map(checkMesh))
  return {samples:101,meshChecks:samples.length,plateRiseMm:final.arms[1].horn[2]-initial.arms[1].horn[2],
    handDescentMm:initial.arms[1].hand[2]-final.arms[1].hand[2],maxBend,maxStep,chestGapMm:gap}
}
export const validate=()=>Object.fromEntries(variants.map(v=>[v,inspect(v)]))

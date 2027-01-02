// Panatta FreeWeight One 1FO003. Approximate kinematics from the product photo.
import assert from 'node:assert/strict'
import {X,Y,Z,rad, Model, unit, dot, add, sub, mul, len, cross, spline} from '../../renderer/geometry.mjs'
import {solveSeated, drawSeated} from '../../character/articulated.mjs'
export const variants=['neutral','semiUnderhand','bothNeutral','bothSemiUnderhand']
export const views={full:{yaw:65,elevation:32,pad:1.07,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['gripping','workingBar','forearm','body','arm','hand','pad','brace'],pad:1.08}}
export const detailTime=()=>.27
const sides=[-1,1],hip=[0,-65,568],lean=10
const brace=[0,448,884],grip=unit([0,.09,1])
function lever(s,t,semi){
  const axle=unit([1,s*.052,s*.085]),axis=mul(axle,s),pivot=[s*212,-294,1682]
  const angle=-t*(semi?.718:.756)
  const rotate=v=>add(add(mul(v,Math.cos(angle)),cross(axle,v),Math.sin(angle)),axle,dot(axle,v)*(1-Math.cos(angle)))
  const map=(x,y,z)=>add(pivot,rotate(sub([s*x,y,z],pivot)))
  const neutral={hand:map(149,542,1564),rail:rotate(unit([s*.16,-.77,1])),palm:-s}
  const under={hand:map(327,514,1565),rail:rotate(unit([1,-s*.55,s*.50])),palm:-1}
  const horn=map(462,-819,1180),out=rotate([s,0,0])
  return {s,t,pivot,axis,angle,rotate,map,horn,out,neutral,under,...(semi?under:neutral)}
}
export function assembly(t,both=false,semi=false){
  const arms=[lever(-1,both?t:0,semi),lever(1,t,semi)]
  const feet=sides.map(s=>({sole:[s*210,300,0],normal:Z,toe:unit([s*.14,1,0]),kneePole:[s*225,415,545]}))
  const hands=arms.map(a=>a.s<0&&!both?{hand:brace,rail:grip,palm:1,pole:[-342,110,770]}:
    {hand:a.hand,rail:a.rail,palm:a.palm,pole:[a.s*325,-320,semi?790:900],wristLimit:22})
  const pose=solveSeated({hip,lean,reach:[both?44-67*t:13,44-67*t],drop:[both?-20+32*t:18,-20+32*t],hands,feet,t})
  return {arms,pose}
}
const axle=(m,c,r,l,axis=X,tone=132,tag='')=>m.rod(add(c,axis,-l/2),add(c,axis,l/2),r,tone,tag)
const box=(m,a,b,w=39,h=25,tone=154,axis=X)=>m.tube([a,b],[w,h],tone,axis,.34)
const saddle=[0,183.26,910]
function station(m) {
  m.group='base'
  box(m,[0,-930,101],[0,495,101],43,52)
  box(m,[0,477,152],[0,548,30],44,47)
  box(m,[-498,-930,103],[498,-930,103],44,50,149,Y)
  axle(m,[0,548,16],70,30,Z,76)
  box(m,[0,-430,110],[0,-408,1573],35,54,164)
  box(m,[0,-930,992],[0,-447,1516],50,55,139)
  box(m,[0,-428,1361],[0,-223,1391],46,56,126)
  box(m,[0,-214,1358],[0,-184,1622],44,42,128)
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    axle(m,p(475,-937,16),74,30,Z,76)
    box(m,p(475,-935,26),p(320,-900,1058),32,48,153)
    box(m,p(327,-900,1003),p(0,-919,1003),30,43,157,Y)
    box(m,p(0,-406,1558),p(180,-294,1682),35,38,151,Z)
    const {pivot,axis}=lever(s,0)
    axle(m,pivot,52,153,axis,90)
    axle(m,pivot,34,168,axis,201)
    axle(m,pivot,17,177,axis,72)
    for (const [x,y,z,r] of [[432,-930,294,195],[376,-915,687,155]]){
      axle(m,p(x+90,y,z),23,196,X,212)
      axle(m,p(x+54,y,z),r,42,X,72)
      axle(m,p(x+54,y,z),r-21,47,X,141)
      axle(m,p(x+54,y,z),r*.37,55,X,87)
      for(const sign of sides)m.tube([p(x+79,y+r*.65*sign,z-53),p(x+79,y+r*.65*sign,z+53)],14,79)
    }
  }
  const piston=(y,z)=>{
    axle(m,[0,y,(z+120)/2],31,z-120,Z,185)
    axle(m,[0,y,(z+95)/2],42,z-208,Z,122)
    axle(m,[0,y,z-92],49,36,Z,89)
    axle(m,[57,y,z-98],14,64,X,211)
    m.rod([80,y,z-99],[111,y+55,z-119],10,77)
  }
  piston(-61,404)
  piston(308,655)
  axle(m,[0,-60,404],144,32,Z,78)
  m.block([0,-60,432],[326,302,76],98,32,.65)
  m.tube(spline([[0,310,626],[0,308,805],[0,295,876],[0,269,954],[0,249,979]]),[28,33],121,X,.36)
  box(m,[0,278,1012],[0,221,755],64,20,76)
  m.group='pad'
  m.block([0,0,0],[207,114,311],96,26,.51)
  const c=Math.cos(lean*rad),d=Math.sin(lean*rad)
  m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>add(saddle,[x,c*y+d*z,c*z-d*y]))
  m.group='base'
  axle(m,[0,305,668],24,551,X,156)
  for(const s of sides){
    axle(m,[s*176,305,668],73,245,X,93)
    axle(m,[s*176,305,668],64,250,X,80)
    axle(m,[s*176,305,668],24,258,X,201)
  }
  m.group='brace'
  m.tube(spline([[0,287,760],[0,362,765],[0,421,773],[0,440,788],[0,443,815]]),15,144)
  axle(m,brace,16,168,grip,88,'grip')
  axle(m,add(brace,grip,-81),18,10,grip,174)
  axle(m,add(brace,grip,81),18,10,grip,193)
}
function leverMesh(m,a,both){
  const {s,pivot,map,axis,out,horn,neutral,under}=a
  const end=map(230,454,1658)
  m.group=s===1||both?'active':'parked'
  axle(m,end,43,76,axis,98)
  axle(m,end,23,82,axis,194)
  m.rod(pivot,end,42,177)
  m.rod(pivot,horn,32,151)
  axle(m,horn,46,87,out,85)
  axle(m,add(horn,out,103),25,224,out,200)
  axle(m,add(horn,out,216),25,9,out,103)
  if(s>0||both){
    const disc=add(horn,out,83)
    axle(m,disc,222,44,out,75,'disc')
    axle(m,disc,201,49,out,136)
    axle(m,disc,68,57,out,84)
    axle(m,disc,46,61,out,193)
    for(const i of [-1,1]) {
      const side=add(add(disc,out,25),a.rotate(Y),i*144)
      axle(m,side,21,119,a.rotate(Z),76)
    }
  }
  for(const r of [neutral,under]){
    const rail=r===neutral?r.rail:mul(r.rail,s)
    const q=d=>add(r.hand,rail,d)
    m.group=s>0||both?'active':'bar'
    if(r===neutral)m.tube(spline([end,add(end,axis,-47),q(112),q(75)]),14,170)
    else m.tube(spline([end,add(end,axis,54),map(343,435,1654),map(414,445,1640),q(108),q(75)]),14,170)
    if((s>0||both)&&r.hand===a.hand)m.group='workingBar'
    axle(m,r.hand,16.5,174,rail,72,r.hand===a.hand?'grip':'unoccupied')
    axle(m,q(-87),18,10,rail,184)
    axle(m,q(84),18,9,rail,158)
  }
}
export function scene(variant,t){
  assert.ok(variants.includes(variant))
  const both=variant.startsWith('both'),semi=variant.toLowerCase().includes('semi')
  const m=new Model(),{arms,pose}=assembly(t,both,semi)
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
  m.audit={semi,contacts:pose.arms.map(a=>a.hand),pivots:arms.map(a=>a.pivot),movingHorn:arms[1].horn,...(both?{leftMovingHorn:arms[0].horn}:{parkedHorn:arms[0].horn}),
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
    const g=meshes.find(o=>o.tag==='grip'&&o.group===(i||m.audit.activeSide==='both'?'workingBar':'brace')&&(o.group==='brace'||o.verts[0][0]*arm.s>0))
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
    if(Math.abs(p[0])<100&&p[2]>771&&p[2]<1054)gap=Math.min(gap,dot(n,sub(saddle,p))-57)
  check(gap,0,.1)
  const plate=meshes.find(o=>o.tag==='disc'&&o.verts[0][0]>0)
  const arm=lever(1,pose.t,m.audit.semi)
  check(Math.max(...plate.verts.map(p=>len(cross(sub(p,arm.horn),arm.out)))),222)
  return gap
}
function inspect(variant){
  const both=variant.startsWith('both'),semi=variant.toLowerCase().includes('semi')
  const initial=assembly(0,both,semi),final=assembly(1,both,semi)
  let maxBend=0,maxStep=0,last
  for(let n=0;n<=100;n++){
    const {arms,pose}=assembly(n/100,both,semi),active=pose.arms[1]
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


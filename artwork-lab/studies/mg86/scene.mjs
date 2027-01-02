import assert from 'node:assert/strict'
import { Model, X, Y, Z, add, sub, dot, rad, unit, spline } from '../../renderer/geometry.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, close, range, beam, tube, pad, grip, sleeve, disc, checkHands, checkLimbs, checkDisc, dist } from '../mg50/parts.mjs'
export const variants=['belt']
export const hasDetail=false
export const views={full:{yaw:-115,elevation:15}}
const pivot=[0,1164,525],reach=1154,chain=416
const hand=s=>[176*s,537,1340]
function setup(t) {
  const hip=[0,-58-162*t,1062-360*t],lean=10+20*t
  const belt=add(hip,tilt(90-lean),53)
  const buckle=add(belt,Y,151)
  const feet=sides.map(s=>({sole:[s*225,0,140],toe:unit([s*.206,1,0]),normal:Z,kneePole:[s*262,510,770]}))
  const hands=sides.map(s=>({hand:hand(s),rail:X,palm:1,pole:add(hip,[s*295,-30,37])}))
  const arm=(d,a)=>add(pivot,tilt(180+a),d)
  let lo=-28,hi=28
  for(let i=0;i<38;i++) {
    const a=(lo+hi)/2
    if(dist(arm(reach,a),buckle)<chain)lo=a
    else hi=a
  }
  const point=d=>arm(d,hi)
  return {options:{hip,lean,reach:19,hands,feet,t},point,hook:point(reach),buckle,belt,angle:hi}
}
function bench(m) {
  m.group='base'
  for(const s of sides) {
    const x=439*s
    m.block([x,422,71],[61,1609,81],150,9)
    m.block([s*111,-14,70],[54,736,80],145,7)
    for(const y of [-328,1127])m.block([x,y,22],[75,90,44],69,7)
    pad(m,[s*266,-4,120],Y,344,729,40,169)
    for(const y of [-256,-168,-80,8,96,184,272])m.line([[s*141,y,140],[s*268,y,140],[s*388,y,140]],7,117)
    m.rod(add(pivot,X,s*160),add(pivot,X,s*359),45,124)
    m.rod(add(pivot,X,s*344),add(pivot,X,s*365),20,186)
    tube(m,[[s*289,1194,75],[s*289,1194,285],[s*289,1164,525]],58,86,151)
    const park=d=>[s*d,1184,283]
    sleeve(m,park,275,494,'parked')
    disc(m,park,337,true,400)
    const shaft=[s*272,537,1340]
    m.tube(spline([[0,451,1004],[s*194,451,1004],[s*244,456,1016],[s*274,497,1161],
      [s*275,529,1303],shaft,[s*226,537,1340],[s*171,537,1340]]),17,113)
    grip(m,hand(s),X)
  }
  m.rod([-264,537,1340],[264,537,1340],15,125)
  for(const y of [-343,339,495,1163])m.block([0,y,73],[888,65,84],145,10)
  tube(m,[[0,477,79],[0,477,811],[0,463,984],[0,475,1092],[0,537,1348]],109,92,137)
  m.rod([-47,479,925],[49,479,925],34,105)
  m.rod([0,487,952],[0,722,780],24,127)
  m.rod([0,690,803],[0,763,750],26,91)
}
function lever(m,st) {
  const {point,hook,buckle,belt}=st
  m.group='lever'
  const p=(x,d)=>add(point(d),X,x)
  for(const s of sides) {
    const x=183*s
    tube(m,[p(x,0),p(x,385),p(x,812),p(x,926),p(134*s,974),p(29*s,1005)],71,113,178)
    const horn=n=>p(s*n,546)
    m.rod(horn(157),horn(298),41,151)
    sleeve(m,horn,235,635)
    disc(m,horn,303)
  }
  beam(m,p(-213,0),p(213,0),92,86)
  beam(m,p(0,970),add(hook,Z,-20),91,76,151)
  for(const d of [reach-103,reach-51,reach]) {
    const c=point(d)
    m.tube(spline([add(c,[0,20,-21]),add(c,[0,-6,-12]),c,add(c,[0,12,20])]),10,199)
  }
  m.group='belt'
  m.skin([[-55,154,123],[-47,171,139],[36,171,139],[49,159,127]].map(([h,x,y])=>[...add(belt,Z,h),x,y]),X,Y,82,.78,48)
  m.block(buckle,[96,27,64],136,9)
  const dir=unit(sub(buckle,hook))
  m.rod(hook,buckle,8,94,'connection')
  for(let d=19;d<chain-6;d+=31) {
    const c=add(hook,dir,d)
    m.rod(add(c,dir,-9),add(c,dir,9),13,172)
  }
}
export function scene(v,t) {
  assert.equal(v,'belt')
  const m=new Model(),st=setup(t)
  bench(m)
  const p=solveSeated(st.options)
  drawSeated(m,p)
  shoes(m,p)
  lever(m,st)
  m.audit={feet:p.legs.map(l=>l.sole.map(rnd)),kneeFlex:p.legs.map(l=>rnd(l.flex)),
    hands:p.arms.map(a=>a.hand.map(rnd)),wristBend:p.arms.map(a=>rnd(a.bend)),leverAngleDeg:rnd(st.angle),
    discCenters:sides.map(s=>add(st.point(546),X,s*330).map(rnd)),discDiameterMm:450,
    beltPoint:st.buckle.map(rnd),lowerHook:st.hook.map(rnd),connectionMm:chain}
  return m
}
export function validate() {
  const q={samples:0,meshSamples:0,connectionMm:chain,armMm:reach}
  let prev=-Infinity
  for(let i=0;i<=100;i++) {
    const st=setup(i/100),p=solveSeated(st.options)
    checkLimbs(p)
    close(dist(st.buckle,st.hook),chain)
    close(dist(st.hook,pivot),reach)
    close(dist(st.point(546),pivot),546)
    assert.ok(st.angle>prev)
    prev=st.angle
    range(st.hook[2],200,800)
    for(const l of p.legs) {
      range(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad,59,110)
      close(l.sole[2],140)
    }
    q.samples++
  }
  for(const t of [0,.25,.5,.75,1]) {
    const m=scene('belt',t)
    checkHands(m)
    assert.equal(checkDisc(m),2)
    const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
    assert.equal(soles.length,2)
    for(const o of soles) {
      close(Math.min(...o.verts.map(p=>p[2])),140)
      for(const p of o.verts) {
        range(Math.abs(p[0]),94,438)
        range(p[1],-368,360)
      }
    }
    const hook=m.audit.lowerHook,axis=unit(sub(m.audit.beltPoint,hook))
    for(const obj of m.meshes.filter(o=>['leg','shorts','shin'].includes(o.group)))for(const point of obj.verts) {
      const d=sub(point,hook),axial=dot(d,axis)
      if(axial>0&&axial<chain-36)assert.ok(dist(d,add([0,0,0],axis,axial))>13)
    }
    q.meshSamples++
  }
  return q
}

// MG75. Local coordinates in mm, +Y along the floor toward the upright.
// The rear support, linear guides and fixed handrails are common to every stance.
import assert from 'node:assert/strict'
import { Model, X, add, sub, mul, dot, len, unit, cross, rad, spline } from '../../renderer/geometry.mjs'
import { seated, solveSeated } from '../../character/articulated.mjs'

const sides = [-1, 1]
const stance = {
  feetStandard: [164, -66, 9],
  feetNarrow: [88, -66, 6],
  feetWide: [218, -66, 12],
  feetHigh: [164, 10, 9],
  feetLow: [164, -142, 9],
}
export const variants = Object.keys(stance)
export const views = {
  full: {yaw: -46, elevation: 24},
  detail: {yaw: 0, elevation: 14, groups: ['plate','shin'], travelMm: -80},
}
const floorY = 880, hip = [0,0,356]
const machine = (x,y,z) => [x, y-floorY, z]
const tilt = a => [0,Math.cos(a*rad),Math.sin(a*rad)]
const track = tilt(40), normal = tilt(205), rising = tilt(115)
const panel = {width:668, height:484}, anchor = machine(0,1474,1097)
const grip = s => machine(s*264,895,190)
const weights = [[1579,982],[1996,1246]]
const sleeve = [450,1080]
const railStart = machine(0,1269,481), railEnd = add(railStart,track,1450)
const rnd = v => Math.round(v*1000)/1000
const rounding = p => p.map(rnd)

// Select ankle centres on the same board. Solve displacement along the rails
// from bone lengths and flexion, without scaling or rotating the footplate.
function setup(variant,t) {
  const [offset,height,turn] = stance[variant]
  const foot = add(add(anchor,rising,height),X,offset)
  const v = sub(add(foot,normal,76),add(hip,X,94)), axial = dot(v,track)
  const moveAt = flex => Math.sqrt(434**2+435**2+2*434*435*Math.cos(flex*rad)-dot(v,v)+axial**2)-axial
  const start = moveAt(89), end = moveAt(18), travel = start+t*(end-start)
  const center=add(anchor,track,travel)
  const translate = (x,y,z) => add(machine(x,y,z), track, travel)
  const feet = sides.map(s => ({
    sole: add(add(center,X,offset*s),rising,height),
    normal, toe: unit(add(rising, X, s*Math.tan(turn*rad))),
    kneePole: [s*(offset+20),0,850],
  }))
  const hands = sides.map(s=>({hand:grip(s),rail:track,palm:-s,pole:[s*302,-270,260]}))
  const options = {hip,lean:-60,reach:33,drop:0,hands,feet,t}
  return {options,center,start,end,travel,translate}
}
// Register every shoe view on the same physical carriage position. The
// height of a foot changes the amount of travel available for a given knee angle.
export function detailTime(variant) {
  const {start,end}=setup(variant,0)
  const t=(views.detail.travelMm-start)/(end-start)
  assert.ok(t>0&&t<1)
  return t
}
function bench(m) {
  const v=machine
  const tube=(p,r,c,e=0.5) => m.tube(spline(p),r,c,X,e,20)
  const beam=(p,q,w,h,tone) => m.tube([p,q],[w/2,h/2],tone,X,0.42,24)
  m.group='base'
  m.block(v(0,573,70),[54,1132,80],144,10)
  m.block(v(0,1144,70),[1290,60,80],145,9)
  m.block(v(0,1916,70),[1200,50,80],144,7)
  m.block(v(0,2595,839),[608,50,78],143,10)
  m.block(v(0,2479,1364),[759,128,112],153,17)
  m.block(v(0,690,120),[263,60,125],129,7)
  m.block(v(0,190,173),[63,120,286],155,11)
  beam(v(0,193,300),v(0,250,493),30,46,207)
  m.rod(v(24,190,268),v(97,190,268),16,187)
  m.rod(v(91,190,268),v(118,190,268),24,79)
  tube([v(-619,1132,70),v(-619,2380,70),v(-619,2496,70),v(-592,2590,70),v(-499,2647,70),v(-324,2656,70),v(324,2656,70),v(499,2647,70),v(592,2590,70),v(619,2496,70),v(619,2380,70),v(619,1132,70)], [40,26],151,0.5)
  m.block(v(0,45,24),[70,70,48],64,9)
  for(const s of sides) {
    const at=(y,z)=>v(s*300,y,z)
    for (const y of [1220,2402])m.block(v(s*619,y,23),[72,76,46],63,8)
    tube([at(2595,80),at(2595,1050),at(2595,1150),at(2569,1257),at(2482,1364)],[59,32],153)
    tube([at(1200,70),at(1200,196),at(1225,287),at(1305,374),at(1405,458),at(2434,1321)],[59,33],157)
    m.rod(add(railStart,X,s*300),add(railEnd,X,s*300),25,224,'rail')
    for(const tail of [false,true]) {
      const o=add(tail?railEnd:railStart,X,s*300)
      m.rod(add(o,track,-23),add(o,track,23),57,81)
      m.rod(add(o,track,-8),add(o,track,3),58,181)
      beam(o,add(o,tilt(-50),119),101,39,112)
    }
  }
  // Restrictor brace, with an unobstructed channel between the rails.
  beam(v(0,1916,86),v(0,1520,552),90,71,150)
  beam(v(0,1490,549),v(0,2040,1010),114,47,105)
  m.block(v(0,1635,660),[108,94,67],95,8)

  m.group='seat'
  beam(v(0,70,526),v(0,750,133),315,70,142)
  m.rod(v(-175,690,170),v(175,690,170),35,74)
  m.rod(v(-186,690,170),v(186,690,170),19,186)
  beam(v(0,904,146),v(0,1117,325),338,57,139)
  const angledPad = (o,dir,length,w,h,shade) => {
    const path = [[-0.5,0.83,0.6],[-0.482,0.97,0.88],[-0.45,1,1],[0.45,1,1],[0.482,0.97,0.88],[0.5,0.83,0.6]]
    m.skin(path.map(([f,x,z])=>[...add(o,dir,f*length),w*x/2,h*z/2]),X,unit(cross(X,dir)),shade,0.43,36)
  }
  angledPad(v(0,451,415),tilt(-30),901,380,98,87)
  angledPad(v(0,1025,251),track,250,378,98,90)
  for(const s of sides) {
    const h=grip(s)
    tube([v(s*128,739,100),v(s*231,745,100),v(s*264,786,105),add(h,track,-80),add(h,track,140),v(s*133,1088,227)],16,97,1)
    m.rod(add(h,track,-95),add(h,track,97),17,59,'rail-grip')
    // Lever in the released position above the independent grip.
    tube([v(s*141,1103,226),v(s*305,1103,226),v(s*350,1103,233),v(s*350,1103,302),v(s*350,1066,342),v(s*350,1005,342)],16,113,1)
    m.rod(v(s*350,1015,342),v(s*350,822,342),18,188)
  }
}

// Separate the flush two-piece tread, plate spine, guide sleeves and loaded shafts.
// Every translated point uses a single scalar along the same 40 degree unit vector.
function carriage(m,state) {
  const {center,translate:v} = state
  const p = (x,h,d=0) => add(add(add(center,X,x),rising,h),normal,d)
  const beam=(a,b,w,h,tone)=>m.tube([a,b],[w/2,h/2],tone,X,0.44,24)
  m.group='plate'
  beam(p(0,-308,-45),p(0,254,-45),670,80,155)
  for(const s of sides) {
    const x=173*s
    m.skin([[-242,147],[-238,157],[-230,161],[230,161],[238,157],[242,147]].map(([h,w])=>[...p(x,h,-2.5),w,2.5]),X,normal,201,.33,24)
    // Recessed antislip tread marks are inked so they cannot lift the shoes.
    for(let i=-3;i<=3;i++)for(let j=0;j<4;j++) {
      const u=s*(54+j*78),h=i*57
      m.line([p(u-23,h,0),p(u,h,0),p(u+23,h,0)],6,135,2)
    }
  }
  m.tube(spline([p(0,224,-43),p(0,258,-40),p(0,277,-7),p(0,278,27),p(0,253,56),p(0,224,61),p(0,153,61)]),15,166,X)
  m.rod(p(0,163,61),p(0,-41,61),18,64)
  m.group='sled'
  for(const s of sides) {
    const x=300*s
    const ends=sleeve.map(k=>add(add(railStart,X,x),track,k+state.travel))
    m.rod(...ends,44,138,'slider')
    beam(v(314*s,1550,1124),v(314*s,1931,1304),51,75,171)
    beam(v(314*s,1931,1304),v(314*s,2080,1166),51,75,171)
    beam(v(314*s,1568,960),v(314*s,1623,782),55,83,166)
    for(const [y,z] of weights) {
      const at = a => v(s*a,y,z)
      m.rod(at(285),at(386),46,115)
      m.rod(at(332),at(782),24,206,'horn')
      m.rod(at(759),at(782),25,150)
      m.rod(at(780),at(785),21,211)
    }
    const [y,z]=weights[0]
    const axis=a=>v(s*a,y,z)
    m.group='load'
    // One Olympic-size full disc on each lower loading horn.
    m.rod(axis(390),axis(447),225,84,'disc')
    m.rod(axis(387),axis(450),201,150)
    m.rod(axis(384),axis(453),50,97)
    m.rod(axis(380),axis(458),33,195)
    for(const sign of sides) {
      const at=d=>v(s*451,y+sign*142,z+d)
      m.tube([[-48,18],[-39,26],[39,26],[48,18]].map(([d,w])=>[...at(d),2,w]),1,69,X,.6)
    }
    m.group='sled'
  }
  for(const [y,z] of weights)m.rod(v(-300,y,z),v(300,y,z),29,133)
  m.rod(v(-300,1880,1017),v(300,1880,1017),33,155)
}
export function scene(variant,t) {
  const m=new Model()
  const state=setup(variant,t)
  bench(m)
  carriage(m,state)
  const pose=seated(m,state.options)
  const headTilt=supportHead(m)
  shoes(m,pose)
  m.audit={
    headRecline:rnd(headTilt),feet:pose.legs.map(l=>rounding(l.sole)),kneeFlex:pose.legs.map(l=>rnd(l.flex)),
    hands:pose.arms.map(a=>rounding(a.hand)),wristBend:pose.arms.map(a=>rnd(a.bend)),
    footplateMm:[panel.width,panel.height],plateCenter:rounding(state.center),
    trackDeg:40,sledTravelMm:rnd(state.travel-state.start),strokeMm:rnd(state.end-state.start),
    discDiameterMm:450,discCenters:sides.map(s=>rounding(state.translate(418*s,...weights[0]))),
  }
  return m
}

// Ease the neck into the backrest. The general rig starts with a vertical head.
// Here the head rotates as a rigid unit about the neck, blended into the upper spine.
function supportHead(m) {
  const axis = tilt(150),pivot=add(hip,axis,558)
  const lift = tilt(60)
  const body = m.meshes.filter(o=>o.group==='body')
  const gap = a => Math.min(...body[1].verts.map(p=>dot(sub(turn(p,a),machine(0,451,415)),lift)))-49
  function turn(p,a) {
    const [x,y,z]=sub(p,pivot), k=Math.max(0,Math.min(1,dot(sub(p,pivot),axis)/74))
    const b=a*k*k*(3-2*k)
    return add(pivot,[x,Math.cos(b)*y-Math.sin(b)*z,Math.sin(b)*y+Math.cos(b)*z])
  }
  let lo=0,hi=30*rad
  for(let i=0;i<17;i++) {
    const a=(lo+hi)/2
    if(gap(a)>0)lo=a
    else hi=a
  }
  for(const o of body)o.verts=o.verts.map(p=>turn(p,lo))
  for(const l of m.lines)if(l.group==='body')l.path=l.path.map(p=>turn(p,lo))
  return lo/rad
}
// Shoe details follow the ankle and toe directions in every view.
function shoes(m,pose) {
  m.group='shin'
  for(const {sole,toe,normal} of pose.legs) {
    const across=unit(cross(toe,normal))
    const p=(x,d,h)=>add(add(add(sole,toe,d),normal,h),across,x)
    const ink=(path,w=8)=>m.line(path.map(v=>p(...v)),w,25,9)
    for(const s of sides) {
      ink([[40*s,0,66],[39*s,27,83],[32*s,49,82],[26*s,81,69],[25*s,116,53],[34*s,148,44]],8)
      ink([[39*s,-31,47],[42*s,-4,59],[36*s,23,87],[24*s,38,95],[0,41,98]],10)
    }
    for (const [d,h] of [[58,84],[83,71],[108,59]]) {
      ink([[-28,d,h-7],[-18,d+3,h],[1,d+5,h+2],[18,d+3,h],[28,d,h-7]],8)
    }
    ink([[-47,143,32],[-29,134,46],[0,132,51],[29,134,46],[47,143,32]],7)
  }
}

// In addition to trajectory checks, compare transformed mesh vertices against one
// common machine. This detects a change in hardware dimensions on a single variant.
export function validate() {
  const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,'Expected '+b+', got '+a)
  const distance=(a,b)=>len(sub(a,b))
  const checkVec=(a,b,tol=1e-5)=>close(distance(a,b),0,tol)
  const inRange=(x,a,b)=>assert.ok(x>=a&&x<=b,'Outside interval '+[x,a,b].join(', '))
  const moving=new Set(['plate','sled','load'])
  const all=scene(variants[0],0), ref=setup(variants[0],0)
  const ring=(obj,end)=>obj.verts.slice(end*24,end*24+24).reduce((a,p)=>add(a,p,1/24),[0,0,0])
  const distanceToAxis=(p,origin,axis)=>len(cross(sub(p,origin),axis))
  const rigid=new Set(['base','seat','body','arm','hand'])
  const tagged=(m,tag)=>m.meshes.filter(o=>o.tag===tag)
  const rails=tagged(all,'rail')
  assert.equal(rails.length,2)
  assert.equal(tagged(all,'horn').length,4)
  assert.equal(tagged(all,'rail-grip').length,2)
  const discs=tagged(all,'disc')
  assert.equal(discs.length,2)
  for(const d of discs) for (const p of d.verts) close(distanceToAxis(p,ring(d,0),X),225)
  const body=all.meshes.filter(o=>o.group==='body')
  const shorts=all.meshes.find(o=>o.group==='shorts')
  const contact=(obj,center,n)=>Math.min(...obj.verts.map(p=>dot(sub(p,center),n)))-49
  const headGap=contact(body[1],machine(0,451,415),tilt(60))
  const backGap=contact(body[0],machine(0,451,415),tilt(60))
  const seatGap=contact(shorts,machine(0,1025,251),tilt(130))
  for (const gap of [headGap,backGap,seatGap])inRange(gap,-2,1)
  const q={samples:0,meshSamples:0,discDiameterMm:450,panelMm:[668,484],trackDeg:40,
    headGapMm:rnd(headGap),backGapMm:rnd(backGap),seatGapMm:rnd(seatGap),variants:{}}
  for (const v of variants) {
    let edge=Infinity,stop=Infinity,gap=0,previous=Infinity, lastTravel=-Infinity
    let minAnkle=180,maxAnkle=0
    const [offset,height]=stance[v]
    for (let i=0;i<=100;i++) {
      const t=i/100,state=setup(v,t),p=solveSeated(state.options)
      assert.ok(state.travel>lastTravel)
      lastTravel=state.travel
      assert.ok(p.legs[0].flex<previous)
      previous=p.legs[0].flex
      checkVec(sub(state.center,anchor),mul(track,state.travel))
      for(const [j,l] of p.legs.entries()) {
        close(distance(l.hip,l.knee),434)
        close(distance(l.knee,l.ankle),435)
        inRange(l.flex,17.99,89.01)
        close(l.sole[0],offset*l.s)
        close(dot(sub(l.sole,state.center),rising),height)
        for(const pt of [l.sole,l.tip,l.heel])close(dot(sub(pt,state.center),normal),0)
        const ankle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
        minAnkle=Math.min(minAnkle,ankle)
        maxAnkle=Math.max(maxAnkle,ankle)
        inRange(ankle,63,118)
        const arm=p.arms[j],rail=tagged(all,'rail-grip')[j]
        close(distance(arm.S,arm.elbow),322)
        close(distance(arm.elbow,arm.wrist),267)
        close(distance(arm.wrist,arm.hand),67)
        checkVec(arm.hand,grip(l.s))
        close(distanceToAxis(arm.hand,ring(rail,0),track),0)
        inRange(arm.bend,0,20)
        const span=distance(ring(rails[j],1),ring(rails[j],0))
        stop=Math.min(stop,state.travel+sleeve[0]-23,span-state.travel-sleeve[1]-23)
      }
      q.samples++
    }
    for(const t of [0,detailTime(v),1]) {
      const state=setup(v,t),m=scene(v,t)
      if(t===detailTime(v))checkVec(state.center,add(anchor,track,views.detail.travelMm))
      assert.equal(m.meshes.length,all.meshes.length)
      for (const [k,obj] of m.meshes.entries()) {
        if(!moving.has(obj.group)&&!rigid.has(obj.group))continue
        const base=all.meshes[k],shift=moving.has(obj.group)?sub(state.center,ref.center):[0,0,0]
        assert.equal(base.group,obj.group)
        assert.equal(base.verts.length,obj.verts.length)
        for(const [i,p] of obj.verts.entries())checkVec(p,add(base.verts[i],shift))
      }
      for(const [i,o] of tagged(m,'slider').entries()) {
        for(const j of [0,1]) {
          const point=ring(o,j),base=ring(rails[i],0)
          close(distanceToAxis(point,base,track),0,0.001)
          close(dot(sub(point,base),track),sleeve[j]+state.travel)
        }
      }
      assert.equal(tagged(m,'finger').length,10)
      for (const digit of tagged(m,'finger')) {
        const s=Math.sign(digit.verts[0][0])
        const closest=Math.min(...digit.verts.map(p=>distanceToAxis(p,grip(s),track)))
        inRange(closest,10,17.1)
      }
      const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
      assert.equal(soles.length,2)
      for(const o of soles) {
        const contact=o.verts.filter(pt=>Math.abs(dot(sub(pt,state.center),normal))<1e-4)
        assert.ok(contact.length>=8)
        for(const p of o.verts) {
          const x=Math.abs(p[0]),y=Math.abs(dot(sub(p,state.center),rising))
          edge=Math.min(edge,x-12,panel.width/2-x,panel.height/2-y)
          gap=Math.max(gap,-dot(sub(p,state.center),normal))
        }
      }
      q.meshSamples++
    }
    assert.ok(edge>25&&gap<1e-5&&stop>100)
    const {start,end}=setup(v,1)
    q.variants[v]={travelMm:rnd(end-start),edgeClearanceMm:rnd(edge),minStopClearanceMm:rnd(stop),
      kneeFlexionDeg:[89,18],ankleAngleDeg:[rnd(minAnkle),rnd(maxAnkle)],solePenetrationMm:rnd(gap)}
  }
  return q
}

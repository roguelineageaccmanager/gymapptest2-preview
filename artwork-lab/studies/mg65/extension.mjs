// Both stations drive a single roller with an axle coaxial with the working knee.
import assert from 'node:assert/strict'
import { Model, X, add, sub, dot, spline } from '../../renderer/geometry.mjs'
import { seated, solveSeated } from '../../character/articulated.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, dist, close, range, beam, pad, grip, checkHands, checkLimbs, checkDisc } from '../mg50/parts.mjs'

export const variants=['bilateral','single']
export const hasDetail=false
const angle=7,thigh=tilt(angle),lift=tilt(90+angle)
const center=(p,x)=>add(p,X,x)
const ringCenter=obj=>obj.verts.slice(0,24).reduce((a,p)=>add(a,p,1/24),[0,0,0])
const axleDistance=(p,o)=>Math.hypot(p[1]-o[1],p[2]-o[2])
// Local anterior shin surface from the two sampled contact distances in figure.mjs.
const shinOffset=spec=>spec.loaded?21.857:21.945
function motion(spec,variant,t) {
  const {height,lean,radius,span}=spec
  const pivot=[0,0,height],hip=add(pivot,thigh,-434),shaft=tilt(6)
  const flex=90-79*t,theta=angle-flex
  const lever=(down,forward)=>add(add(pivot,tilt(theta),down),tilt(theta+90),forward)
  const roller=lever(span,radius+shinOffset(spec))
  const feet=sides.map(s=>{
    const idle=variant==='single'&&s===-1
    const a=idle?-98:theta
    const kneePole=center(pivot,s*94)
    const ankle=add(kneePole,tilt(a),435)
    const toe=tilt(a+82),normal=tilt(a+172)
    return {sole:add(ankle,normal,-76),toe,normal,kneePole,idle}
  })
  const hands=sides.map(s=>({hand:add(hip,[s*272,58,-76]),rail:shaft,palm:-s,pole:add(hip,[s*317,-250,142])}))
  return {variant,hip,pivot,roller,lever,flex,theta,options:{hip,lean,reach:20,hands,feet,t}}
}
export function cushions(m,{hip,options},spec) {
  const {lean,backHeight}=spec
  const spine=tilt(90-lean),front=tilt(-lean)
  const back=add(add(hip,front,-156),spine,backHeight/2+21)
  const bottom=add(add(hip,lift,-153),thigh,135)
  m.group='support'
  beam(m,add(add(back,spine,-backHeight*.45),front,-58),add(add(back,spine,backHeight*.43),front,-58),250,44,142)
  pad(m,back,spine,314,backHeight,84,91,'back-pad')
  beam(m,add(add(bottom,thigh,-208),lift,-57),add(add(bottom,thigh,179),lift,-57),339,44,130)
  pad(m,bottom,thigh,423,452,88,93,'seat-pad')
  const rise=add(add(bottom,thigh,132),lift,14)
  pad(m,rise,thigh,425,188,85,91,'thigh-pad')
  for(const [j,{hand,rail}]of options.hands.entries()) {
    const s=sides[j]
    const profile=[add(hip,[s*165,-125,-182]),add(hip,[s*244,-125,-182]),add(hip,[s*270,-122,-146]),
      add(hip,[s*272,-111,-103]),add(hand,rail,-117),add(hand,rail,101)]
    m.tube(spline(profile),16,139)
    grip(m,hand,rail)
  }
  return {back,bottom}
}
function rollerPad(m,st,spec) {
  const {roller}=st,{radius:r}=spec
  const axis=x=>center(roller,x)
  m.group='roller'
  m.rod(axis(-247),axis(340),23,136,'roller-axle')
  m.tube([[-228,.75],[-222,.95],[-206,1],[206,1],[222,.95],[228,.75]].map(([x,f])=>[...axis(x),r*f]),1,95,null,1,32,'roller')
  for(const s of sides) {
    m.rod(axis(223*s),axis(232*s),r*.63,78)
    m.rod(axis(232*s),axis(242*s),r*.31,133)
  }
  m.rod(axis(-244),axis(-253),16,188)
}
export function extension(spec) {
  const scene=(variant,t)=>{
    const m=new Model(),st=motion(spec,variant,t)
    const pads=cushions(m,st,spec)
    const extra=spec.machine(m,st,pads)
    rollerPad(m,st,spec)
    const pose=seated(m,st.options)
    shoes(m,pose)
    m.audit={pivotMm:st.pivot,rollerMm:st.roller.map(rnd),rollerRadiusMm:spec.radius,
      knees:pose.legs.map(l=>l.knee.map(rnd)),kneeFlex:pose.legs.map(l=>rnd(l.flex)),
      ankleCenters:pose.legs.map(l=>l.ankle.map(rnd)),hands:pose.arms.map(a=>a.hand.map(rnd)),
      wristBend:pose.arms.map(a=>rnd(a.bend)),...extra}
    return m
  }
  function validate() {
    const q={samples:0,meshSamples:0,minShinGapMm:Infinity,maxShinGapMm:-Infinity,
      minShoeGapMm:Infinity,inactiveShinClearanceMm:Infinity,variants:{}}
    const reference=motion(spec,'bilateral',0)
    const axisLength=dist(reference.pivot,reference.roller)
    const first=scene('bilateral',0)
    const stationary=m=>m.meshes.filter(o=>['base','support','arm','hand','body','leg','shorts'].includes(o.group))
    for(const v of variants) {
      let lastAngle=91
      const inactive=solveSeated(motion(spec,v,0).options).legs[0]
      for(let i=0;i<=100;i++) {
        const st=motion(spec,v,i/100),p=solveSeated(st.options)
        checkLimbs(p)
        close(dist(st.roller,st.pivot),axisLength)
        assert.ok(st.flex<lastAngle)
        lastAngle=st.flex
        for(const [j,l] of p.legs.entries()) {
          close(dist(l.knee,center(st.pivot,l.s*94)),0)
          if(v==='single'&&j===0)close(dist(l.ankle,inactive.ankle),0)
          else {
            close(l.flex,st.flex)
            close(dot(sub(st.roller,st.pivot),tilt(st.theta)),spec.span)
            close(dot(sub(st.roller,st.pivot),tilt(st.theta+90)),spec.radius+shinOffset(spec))
          }
        }
        q.samples++
      }
      for(const t of [0,.25,.5,.75,1]) {
        const st=motion(spec,v,t),m=scene(v,t)
        checkHands(m)
        if(spec.loaded)assert.equal(checkDisc(m,400),1)
        const axis=m.meshes.find(o=>o.tag==='roller-axle')
        const pivot=m.meshes.find(o=>o.tag==='pivot')
        close(axleDistance(ringCenter(axis),st.roller),0)
        close(axleDistance(ringCenter(pivot),st.pivot),0)
        const ref=stationary(first),now=stationary(m)
        assert.equal(ref.length,now.length)
        for(const [j,obj] of now.entries())for(const [k,p] of obj.verts.entries())close(dist(p,ref[j].verts[k]),0)
        const lower=m.meshes.filter(o=>o.group==='shin')
        assert.equal(lower.length,6)
        const gap=o=>Math.min(...o.verts.map(p=>axleDistance(p,st.roller)))-spec.radius
        for(const [j,obj] of lower.entries()) {
          const g=gap(obj)
          if(j%3!==0) {
            q.minShoeGapMm=Math.min(q.minShoeGapMm,g)
            assert.ok(g>0)
          } else if(v==='single'&&j===0) {
            assert.ok(g>0)
            q.inactiveShinClearanceMm=Math.min(q.inactiveShinClearanceMm,g)
          } else {
            range(g,-.1,.1)
            q.minShinGapMm=Math.min(q.minShinGapMm,g)
            q.maxShinGapMm=Math.max(q.maxShinGapMm,g)
          }
        }
        q.meshSamples++
      }
      q.variants[v]={kneeFlexionDeg:[90,11],rollerArmLengthMm:rnd(axisLength)}
    }
    for(const k in q)if(typeof q[k]==='number')q[k]=rnd(q[k])
    return q
  }
  return {scene,validate}
}

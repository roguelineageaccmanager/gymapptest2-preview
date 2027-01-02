import assert from 'node:assert/strict'
import { Model, X, add, sub, dot } from '../../renderer/geometry.mjs'
import { drawSeated, solveSeated } from '../../character/articulated.mjs'
import { leg } from '../../character/figure.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, dist, close, range, checkHands, checkLimbs, checkDisc } from '../mg50/parts.mjs'

const axleDistance=(p,o)=>Math.hypot(p[1]-o[1],p[2]-o[2])
const ringCenter=obj=>obj.verts.slice(0,24).reduce((a,p)=>add(a,p,1/24),[0,0,0])
const gap=(obj,center,radius)=>Math.min(...obj.verts.map(p=>axleDistance(p,center)))-radius
// Calibrate once against the original sculpt, then rotate the roller assembly
// rigidly about the knee for the entire stroke.
function clearance(spec) {
  const shape=new Model()
  leg(shape,{s:1,hip:[94,-434,0],knee:[94,0,0],ankle:[94,435,0],
    toe:tilt(82),normal:tilt(172),sole:[94,511,0]})
  const shin=shape.meshes.find(o=>o.group==='shin')
  let low=spec.radius,high=spec.radius+110
  for(let i=0;i<32;i++) {
    const d=(low+high)*.5
    if(gap(shin,[94,spec.span,-d],spec.radius)<.01)low=d
    else high=d
  }
  return high
}
function motion(spec,offset,variant,t) {
  const {hip,thigh,lean,arms,span,begin,end,restFlex,planted}=spec
  const flex=begin+(end-begin)*t
  const pivot=add(hip,tilt(thigh),434)
  const theta=thigh-flex
  const lever=(d,h)=>add(add(pivot,tilt(theta),d),tilt(theta-90),h)
  const roller=lever(span,offset)
  const feet=sides.map(s=>{
    const idle=s===(spec.idleSide??1)&&variant==='single'
    if(idle&&planted)return {...planted,idle}
    const a=idle?thigh-restFlex:theta
    const kneePole=add(pivot,X,s*94)
    const ankle=add(kneePole,tilt(a),435)
    const toe=tilt(a+(spec.toeAngle??79)),normal=tilt(a+(spec.toeAngle??79)+90)
    return {sole:add(ankle,normal,-76),toe,normal,kneePole,idle}
  })
  const options={hip,lean,reach:20,hands:arms(hip),feet,t}
  return {variant,hip,pivot,roller,lever,flex,theta,options}
}
function rollerPad(m,st,spec) {
  const {roller}=st,{radius:r}=spec
  const axis=x=>add(roller,X,x)
  const [a,b]=spec.ends??[-219,219]
  m.group='roller'
  m.rod(axis(a-24),axis(spec.shaftEnd??343),22,139,'roller-axle')
  m.tube([[a,.77],[a+6,.95],[a+21,1],[b-21,1],[b-6,.95],[b,.77]].map(([x,f])=>[...axis(x),r*f]),1,91,null,1,32,'roller')
  for(const s of sides) {
    const x=s>0?b:a
    m.rod(axis(x-3*s),axis(x+7*s),r*.63,78)
    m.rod(axis(x+7*s),axis(x+18*s),r*.31,133)
  }
  m.rod(axis(a-25),axis(a-16),14,199)
}
export function curl(spec) {
  const offset=clearance(spec)
  const setup=(v,t)=>motion(spec,offset,v,t)
  const scene=(v,t)=>{
    const m=new Model(),st=setup(v,t)
    const extra=spec.machine(m,st)
    rollerPad(m,st,spec)
    const pose=solveSeated(st.options)
    drawSeated(m,pose)
    shoes(m,pose)
    m.audit={pivotMm:st.pivot.map(rnd),rollerMm:st.roller.map(rnd),rollerRadiusMm:spec.radius,
      knees:pose.legs.map(l=>l.knee.map(rnd)),kneeFlex:pose.legs.map(l=>rnd(l.flex)),
      ankleCenters:pose.legs.map(l=>l.ankle.map(rnd)),hands:pose.arms.map(a=>a.hand.map(rnd)),
      wristBend:pose.arms.map(a=>rnd(a.bend)),...extra}
    return m
  }
  function validate() {
    const q={samples:0,meshSamples:0,minShinGapMm:Infinity,maxShinGapMm:-Infinity,minShoeGapMm:Infinity,variants:{}}
    const first=scene(spec.variants[0],0)
    const stationary=m=>m.meshes.filter(o=>['base','arm','hand','body'].includes(o.group))
    for(const v of spec.variants) {
      let lastAngle=0
      const inactive=solveSeated(setup(v,0).options).legs
      for(let i=0;i<=100;i++) {
        const st=setup(v,i/100),p=solveSeated(st.options)
        checkLimbs(p)
        close(dist(st.roller,st.pivot),Math.hypot(spec.span,offset))
        assert.ok(st.flex>lastAngle)
        lastAngle=st.flex
        for(const [j,l] of p.legs.entries()) {
          if(st.options.feet[j].idle) {
            close(dist(l.ankle,inactive[j].ankle),0)
            close(dist(l.knee,inactive[j].knee),0)
          } else {
            close(dist(l.knee,add(st.pivot,X,l.s*94)),0)
            close(l.flex,st.flex)
            close(dot(sub(st.roller,st.pivot),tilt(st.theta)),spec.span)
          }
        }
        q.samples++
      }
      for(const t of [0,.25,.5,.75,1]) {
        const st=setup(v,t),m=scene(v,t)
        checkHands(m)
        if(spec.loaded)assert.equal(checkDisc(m,400),1)
        close(axleDistance(ringCenter(m.meshes.find(o=>o.tag==='roller-axle')),st.roller),0)
        close(axleDistance(ringCenter(m.meshes.find(o=>o.tag==='pivot')),st.pivot),0)
        const ref=stationary(first),now=stationary(m)
        assert.equal(ref.length,now.length)
        for(const [j,obj] of now.entries())for(const [k,p] of obj.verts.entries())close(dist(p,ref[j].verts[k]),0)
        const lower=m.meshes.filter(o=>o.group==='shin')
        assert.equal(lower.length,6)
        for(const [j,obj] of lower.entries()) {
          const idle=st.options.feet[Math.floor(j/3)].idle
          if(idle&&spec.planted) {
            if(obj.tone===173)close(Math.min(...obj.verts.map(p=>p[2])),spec.planted.sole[2])
            continue
          }
          const g=gap(obj,st.roller,spec.radius)
          if(j%3!==0) {
            q.minShoeGapMm=Math.min(q.minShoeGapMm,g)
            assert.ok(g>0,'Shoe clearance '+g)
          } else if(idle)assert.ok(g>0,'Idle leg clearance '+g)
          else {
            range(g,-.1,.1)
            q.minShinGapMm=Math.min(q.minShinGapMm,g)
            q.maxShinGapMm=Math.max(q.maxShinGapMm,g)
          }
        }
        q.meshSamples++
      }
      q.variants[v]={kneeFlexionDeg:[spec.begin,spec.end],rollerArmLengthMm:rnd(Math.hypot(spec.span,offset))}
    }
    for(const k in q)if(typeof q[k]==='number')q[k]=rnd(q[k])
    return q
  }
  return {scene,validate}
}

import assert from 'node:assert/strict'
import { Model,X,add,sub,dot,len,cross,unit,ortho,spline,mix } from '../../renderer/geometry.mjs'
import { arm,leg } from '../../character/figure.mjs'
import { drawSeated,solveLeg,solveArm } from '../../character/articulated.mjs'
import { sin,cos,blend,moveMeshes } from '../../library/athlete.mjs'
import { checkLimbs,close,range,rnd,sides } from '../mg50/parts.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { outlet,line,checkRoute } from '../mq0b/machine.mjs'
import { column } from '../reversecable/column.mjs'
import { connector } from '../pulldowns/handles.mjs'
import { wearable } from '../accessories/wearable.mjs'
import { avg,meshPoints } from '../pulldowns/quality.mjs'
import { idle,drawIdle } from '../singlecable/free.mjs'

export const variants=['kickback-ankle','abduction-ankle','adduction-ankle']
export const views={
  full:{yaw:-71,elevation:16,pad:1.074},
  detail:{yaw:-99,elevation:12,groups:['shin','band','link','lead'],pad:1.096},
}
export const detailTime=()=>.43
const hip=[0,0,932],dist=(a,b)=>len(sub(a,b)),scale=.81
const horizontal=(angle,s,pitch)=>[s*sin(angle)*cos(pitch),sin(pitch),-cos(angle)*cos(pitch)]
const towerView=([x,y,z])=>[-y*cos(24)-x*sin(24),x*cos(24)-y*sin(24),z]
// The two opposed steel tubes are part of the frame. Use a straight
// interval of the same sampled curve to locate each supporting hand.
function grip(station,o,S,s,kick) {
  const edge=spline([[183,587,287],[217,532,296],[238,412,329],[238,386,407],
    [238,386,1820],[227,412,1940],[195,580,2197]].map(([x,y,z])=>station.point([s*x,y+o.y,z])))
  const [a,b]=edge.slice(14,16),hand=mix(a,b,kick?.45:.66),rail=unit(sub(b,a))
  return solveArm(S,s,{hand,rail,palm:-s,pole:kick?[s*323,418,1012]:[437,-214,1230]})
}
function foot(s,kick,theta,t) {
  const root=add(hip,X,s*94)
  const angle=kick?3.8:theta,thigh=kick?theta:26,shin=kick?theta-33+14*t:11
  const kneePole=add(root,horizontal(angle,s,thigh),434)
  const ankle=add(kneePole,horizontal(angle,s,shin),435)
  const pitch=kick?blend(-5,-19,t):0
  const toe=[0,cos(pitch),sin(pitch)]
  const normal=kick?[0,-sin(pitch),cos(pitch)]:[-s*sin(angle),0,cos(angle)]
  return {sole:add(ankle,normal,-76),toe,normal,kneePole}
}
function cuff(m,l,station,o) {
  const shaft=unit(sub(l.knee,l.ankle))
  const anterior=unit(cross(shaft,ortho(X,shaft)))
  const center=add(add(l.ankle,shaft,85),anterior,-7)
  const toward=ortho(sub(station.point([0,o.y,o.h]),center),shaft)
  const layer=m?new Model():null
  const fit=q=>{
    const d=sub(q,center)
    return add(add(center,shaft,dot(d,shaft)*(1-scale)),d,scale)
  }
  const eye=fit(wearable(layer,'ankle',center,shaft,toward).eye)
  const run=line(o,station.from(eye)),axis=station.axis(run.up),P=station.point(run.contact)
  if(m) {
    // Replace the display clip with the same swivel used by the MQ0B.
    m.meshes.push(...layer.meshes.slice(0,-3).map(q=>({...q,verts:q.verts.map(fit)})))
    const link=new Model()
    connector(link,add(eye,axis,-49),axis,cross(shaft,axis))
    m.meshes.push(...link.meshes.slice(1))
    station.draw(m,new Model(),run)
  }
  return {eye,center,toward,shaft,run,P}
}
function geometry(v,t,m) {
  assert.ok(variants.includes(v))
  const kick=v==='kickback-ankle',ad=v==='adduction-ankle',active=ad?1:0
  const lean=kick?27:0,station=kick?column(0,[-137,0,0]):column(-90,[0,253,0])
  const o=outlet(kick?467:445,238)
  const S=s=>add(hip,[197*s,548*sin(lean),548*cos(lean)])
  const theta=kick?blend(11,-24,t):ad?blend(9,-28,t):blend(4,38,t)
  const legs=sides.map((s,i)=>solveLeg(add(hip,X,s*94),s,
    i===active?foot(s,kick,theta,t):{sole:[s*149,-69,0],toe:[s*.08,1,0],kneePole:[s*144,414,531]}))
  const arms=sides.map(s=>!kick&&s<0?idle(S(s)):grip(station,o,S(s),s,kick))
  const attachment=cuff(m,legs[active],station,o)
  return {p:{hip,lean,legs,arms,t,drop:0,reach:0},active,kick,theta,...attachment}
}
function model(v,t,inset=false) {
  const m=new Model(),st=geometry(v,t,m),{p}=st
  drawSeated(m,{...p,arms:[],legs:[]})
  for(const [j,l] of p.legs.entries()) {
    if(inset&&j!==st.active)continue
    leg(m,l)
    shoes(m,{legs:[l]})
  }
  for(const a of p.arms)if(a.rest)drawIdle(m,a);else arm(m,a)
  m.pose=p
  return {m,st}
}
export function scene(v,t) {
  const {m,st}=model(v,t,t===detailTime(v))
  const {p,active,kick,center,eye,P,run}=st
  // Present the tower in a common direction. Only the inset is recentered.
  const inset=t===detailTime(v)
  let orient=q=>kick?q:towerView(q)
  if(inset) {
    // Keep the loaded foot and clip in the attachment close-up.
    orient=kick?q=>q:([x,y,z])=>[-y,x,z]
  }
  const world=q=>orient(inset?sub(q,center):q)
  moveMeshes(m,world)
  const pos=q=>world(q).map(rnd)
  m.audit={workingSide:active?'right':'left',outletMm:run.o.h,loadRiseMm:rnd(run.lift),
    pulley:pos(P),eye:pos(eye),cuff:pos(center),ankle:pos(p.legs[active].ankle),
    support:p.arms.map(a=>a.rest?null:pos(a.hand)),feet:p.legs.map(l=>pos(l.sole)),
    wristBend:p.arms.map(a=>rnd(a.bend)),kneeFlex:p.legs.map(l=>rnd(l.flex)),inset}
  return m
}
export function validate() {
  const report={samples:0,meshSamples:0,checks:[]}
  for(const v of variants) {
    const lift=[],shoe=[],pulley=[],fitted=[]
    let clearance=Infinity
    for(let i=0;i<=100;i++) {
      const {p,active,run,eye,center,toward,shaft,P}=geometry(v,i/100,null)
      checkLimbs(p)
      checkRoute(run)
      close(dot(sub(center,p.legs[active].ankle),shaft),85)
      close(dist(eye,center),79*scale)
      close(dot(toward,shaft),0)
      assert.ok(dot(toward,unit(sub(P,eye)))>.42)
      assert.ok(!i||run.lift>lift.at(-1),v+' stack reversal '+i)
      lift.push(run.lift)
      pulley.push(Math.abs(run.eye[0]))
      report.samples++
    }
    for(const t of [0,.16,.3,detailTime(v),.55,.7,.85,1]) {
      const {m,st}=model(v,t),{p,active,P,eye,center,shaft}=st
      const axis=unit(sub(P,eye))
      for(const q of meshPoints(m,'shin')) {
        const d=Math.min(dist(P,eye),Math.max(0,dot(sub(q,eye),axis)))
        clearance=Math.min(clearance,dist(add(eye,axis,d),q)-(d<100?22:4))
      }
      const cable=meshPoints(m,'cable'),lead=meshPoints(m,'lead')
      close(dist(avg(cable.slice(-16)),avg(lead.slice(-24))),0)
      const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
      close(Math.min(...soles[1-active].verts.map(q=>q[2])),0)
      shoe.push(rnd(Math.min(...soles[active].verts.map(q=>q[2]))))
      const outer=m.meshes.filter(o=>o.group==='shin')[active*3].verts
        .map(q=>sub(q,center)).filter(q=>Math.abs(dot(q,shaft))<14)
        .map(q=>len(cross(q,shaft)))
      fitted.push(rnd(Math.max(...outer)))
      for(const [j,a] of p.arms.entries())if(!a.rest) {
        const r=q=>len(cross(sub(q,a.hand),a.rail))
        const steel=meshPoints(m,'frame').filter(q=>dist(q,a.hand)<360&&Math.abs(r(q)-16)<.16)
        assert.ok(steel.length>=32,v+' rail '+steel.length)
        for(const f of m.meshes.filter(o=>o.tag==='finger').slice(j*5,j*5+5))
          range(Math.min(...f.verts.map(r)),11,17.5)
      }
      report.meshSamples++
    }
    assert.ok(clearance>10,v+' cable clearance')
    assert.ok(Math.max(...pulley)<9,v+' lateral outlet alignment')
    assert.ok(Math.min(...shoe)>4,v+' moving shoe lift')
    for(const r of fitted)range(r,38*scale,42*scale)
    report.checks.push({v,travel:rnd(lift.at(-1)-lift[0]),minimumClearance:rnd(clearance),
      minimumShoeLift:Math.min(...shoe),maximumEyeOffset:rnd(Math.max(...pulley)),ankleRadii:fitted})
  }
  return report
}

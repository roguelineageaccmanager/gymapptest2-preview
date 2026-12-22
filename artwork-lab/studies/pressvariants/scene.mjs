// Provisional calf-raise studies on the reviewed MG75. Keep the approved
// machine and upper body intact. Translate only the original carriage groups.
import assert from 'node:assert/strict'
import { Model, X, Y, Z, add, sub, dot, rad } from '../../renderer/geometry.mjs'
import { solveLeg } from '../../character/articulated.mjs'
import { leg } from '../../character/figure.mjs'
import { scene as original } from '../mg75/scene.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, close, range, checkDisc, checkLimbs } from '../mg50/parts.mjs'

export const variants=['calves','single']
export const views={full:{yaw:-42,elevation:29},detail:{yaw:-50,elevation:14,groups:['plate','shin'],t:1}}
const ref=original('feetLow',1)
const track=tilt(40),rise=tilt(115),out=tilt(205),anchor=[0,594,1097]
const referenceCenter=add(add(ref.pose.legs[0].sole,X,164),rise,142)
const moving=new Set(['plate','sled','load'])
const selected=new Set(['leg','shin'])
const trim=objects=>objects.filter(o=>!selected.has(o.group)&&
  (o.group!=='shorts'||o===objects.find(x=>x.group==='shorts')))
const flex=17,ball=137,ballHeight=-205
const reach=Math.sqrt(434**2+435**2+2*434*435*Math.cos(flex*rad))
function setup(v,t) {
  const offset=v==='single'?120:155
  const toe=tilt(115-28*t),normal=tilt(205-28*t)
  const toeBase=add(add(anchor,X,offset),rise,ballHeight)
  const foot=add(toeBase,toe,-ball)
  const d=sub(add(foot,normal,76),ref.pose.legs[1].hip),along=dot(d,track)
  const travel=Math.sqrt(reach**2-dot(d,d)+along**2)-along
  const center=add(anchor,track,travel)
  const legs=sides.map((s,i)=>{
    const hip=ref.pose.legs[i].hip
    if(s===-1&&v==='single') {
      const idleToe=tilt(-27),hinge=[-184,501,0]
      return {...solveLeg(hip,s,{sole:add(hinge,idleToe,-ball),toe:idleToe,normal:tilt(63),
        kneePole:[-235,590,567]}),idle:true,hinge}
    }
    const hinge=add(add(center,X,s*offset),rise,ballHeight)
    const sole=add(hinge,toe,-ball)
    return {...solveLeg(hip,s,{sole,normal,toe,kneePole:[s*(offset+20),0,850]}),hinge}
  })
  return {legs,travel,center,delta:sub(center,referenceCenter)}
}
// The metatarsal joint takes up the change in angle. Toe caps stay tangent to
// the tread while the rear segment and heel rotate as one about the ball.
function bendToe(shoe,p) {
  const tangent=shoe.idle?Y:rise,axis=shoe.idle?Z:out
  const {hinge,toe,normal}=shoe
  const v=sub(p,hinge),d=dot(v,toe)
  if(d<=0)return p
  return add(add(add(hinge,X,v[0]),tangent,d),axis,dot(v,normal))
}
export function scene(v,t) {
  const m=new Model(),{legs,travel,center,delta}=setup(v,t)
  m.meshes=trim(ref.meshes).map(o=>moving.has(o.group)?{...o,verts:o.verts.map(p=>add(p,delta))}:o)
  m.lines=trim(ref.lines).map(o=>moving.has(o.group)?{...o,path:o.path.map(p=>add(p,delta))}:o)
  for(const l of legs) {
    const part=new Model()
    leg(part,l)
    shoes(part,{legs:[l]})
    for(const obj of part.meshes) {
      if(obj.group==='shin')obj.verts=obj.verts.map(p=>bendToe(l,p))
      if(l.idle&&obj.group==='shin')obj.group='parked'
      m.meshes.push(obj)
    }
    for(const line of part.lines) {
      if(line.group==='shin')line.path=line.path.map(p=>bendToe(l,p))
      if(l.idle&&line.group==='shin')line.group='parked'
      m.lines.push(line)
    }
  }
  m.pose={...ref.pose,t,legs}
  const stroke=setup(v,1).travel-setup(v,0).travel
  m.audit={...ref.audit,plateCenter:center.map(rnd),feet:legs.map(l=>l.sole.map(rnd)),
    kneeFlex:legs.map(l=>rnd(l.flex)),heelLiftMm:legs.map(l=>l.idle?0:rnd(dot(sub(l.heel,center),out))),
    forefootHeightMm:ballHeight,discCenters:ref.audit.discCenters.map(p=>add(p,delta).map(rnd)),
    sledTravelMm:rnd(travel-setup(v,0).travel),strokeMm:rnd(stroke),provisional:true}
  return m
}
export function validate() {
  const q={samples:0,meshSamples:0,variants:{}}
  for(const v of variants) {
    let last=-Infinity,angleMin=180,angleMax=0
    for(let i=0;i<=100;i++) {
      const t=i/100,state=setup(v,t)
      checkLimbs({...ref.pose,legs:state.legs})
      assert.ok(state.travel>last)
      last=state.travel
      range(state.travel,-317,247)
      for(const l of state.legs) {
        if(l.idle){close(l.hinge[2],0);continue}
        close(l.flex,flex)
        close(dot(sub(l.hinge,state.center),out),0)
        close(dot(sub(l.hinge,state.center),rise),ballHeight)
        const angle=Math.acos(dot(l.toe,sub(l.knee,l.ankle))/435)/rad
        angleMin=Math.min(angleMin,angle)
        angleMax=Math.max(angleMax,angle)
        range(angle,59,124)
      }
      q.samples++
    }
    for(const t of [0,.25,.5,.75,1]) {
      const m=scene(v,t),{center}=setup(v,t)
      assert.equal(checkDisc(m),2)
      const upper=m.meshes.filter(o=>['shorts','leg'].includes(o.group)).flatMap(o=>o.verts)
      for(const pt of upper) {
        const d=sub(pt,[0,145,251])
        if(Math.abs(pt[0])<183&&Math.abs(dot(d,track))<120)assert.ok(dot(d,tilt(130))>=47)
      }
      const soles=m.meshes.filter(o=>['shin','parked'].includes(o.group)&&o.tone===173)
      assert.equal(soles.length,2)
      for(const [j,obj] of soles.entries()) {
        const l=m.pose.legs[j]
        if(l.idle){close(Math.min(...obj.verts.map(p=>p[2])),0);continue}
        let contacts=0
        for(const p of obj.verts) {
          const h=dot(sub(p,center),rise),gap=dot(sub(p,center),out)
          assert.ok(gap>=-1e-4)
          if(h>=-242&&Math.abs(gap)<1e-5)contacts++
          range(Math.abs(p[0]),12,334)
        }
        assert.ok(contacts>=3)
      }
      q.meshSamples++
    }
    q.variants[v]={ankleAngleDeg:[rnd(angleMin),rnd(angleMax)],travelMm:rnd(setup(v,1).travel-setup(v,0).travel)}
  }
  return q
}

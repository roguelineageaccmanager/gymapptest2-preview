import assert from 'node:assert/strict'
import { Model, X, add, sub, dot, rad, unit } from '../../renderer/geometry.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, close, range, checkLimbs, checkHands, checkDisc } from '../mg50/parts.mjs'
export const variants=['bilateral','single']
export const hasDetail=false
const ball=137
export function shoe(hinge,plane,angle) {
  const toe=tilt(plane-angle),normal=tilt(90+plane-angle)
  return {hinge,sole:add(hinge,toe,-ball),toe,normal,along:tilt(plane),lift:tilt(90+plane)}
}
export function lineHip(origin,axis,active,flex) {
  const length=Math.sqrt(434**2+435**2+2*434*435*Math.cos(flex*rad))
  const ankle=add(active.sole,active.normal,76)
  const d=sub(add(origin,X,94),ankle),along=dot(d,axis)
  return add(origin,axis,Math.sqrt(length**2-dot(d,d)+along**2)-along)
}
function forefoot(m,feet) {
  const bend=p=>{
    const f=feet[p[0]<0?0:1]
    if(!f.hinge)return p
    const v=sub(p,f.hinge),d=dot(v,f.toe)
    if(d<=0)return p
    return add(add(add(f.hinge,X,v[0]),f.along,d),f.lift,dot(v,f.normal))
  }
  for(const o of m.meshes)if(o.group==='shin')o.verts=o.verts.map(bend)
  for(const o of m.lines)if(o.group==='shin')o.path=o.path.map(bend)
}
export function calf({setup,machine,loaded=0,diameter=400,check=()=>{}}) {
  const scene=(v,t)=>{
    const st=setup(v,t),m=new Model(),pose=solveSeated(st.options)
    const extra=machine(m,st,pose)
    drawSeated(m,pose)
    shoes(m,pose)
    forefoot(m,st.options.feet)
    m.audit={hands:pose.arms.map(a=>a.hand.map(rnd)),wristBend:pose.arms.map(a=>rnd(a.bend)),
      hip:pose.hip.map(rnd),kneeFlex:pose.legs.map(l=>rnd(l.flex)),
      ankleCenters:pose.legs.map(l=>l.ankle.map(rnd)),heelLiftMm:pose.legs.map((l,i)=>{
        const f=st.options.feet[i]
        return f.hinge?rnd(dot(sub(l.heel,f.hinge),f.lift)):null
      }),...extra}
    return m
  }
  function validate() {
    const q={samples:0,meshSamples:0,variants:{}}
    const first=scene('bilateral',0)
    const fixed=m=>m.meshes.filter(o=>o.group==='base')
    for(const v of variants) {
      let minAngle=180,maxAngle=0,prev=-Infinity
      for(let i=0;i<=100;i++) {
        const st=setup(v,i/100),p=solveSeated(st.options)
        checkLimbs(p)
        const f=st.options.feet[1],l=p.legs[1]
        const angle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
        minAngle=Math.min(minAngle,angle)
        maxAngle=Math.max(maxAngle,angle)
        range(angle,59,126)
        const lift=dot(sub(l.heel,f.hinge),f.lift)
        assert.ok(lift>prev)
        prev=lift
        check(st,p)
        q.samples++
      }
      for(const t of [0,.25,.5,.75,1]) {
        const st=setup(v,t),m=scene(v,t)
        checkHands(m)
        if(loaded)assert.equal(checkDisc(m,diameter),loaded)
        const ref=fixed(first),now=fixed(m)
        assert.equal(ref.length,now.length)
        for(const [j,obj] of now.entries())for(const [k,p] of obj.verts.entries())close(Math.hypot(...sub(p,ref[j].verts[k])),0)
        const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
        assert.equal(soles.length,2)
        for(const [i,s]of sides.entries()) {
          const foot=st.options.feet[i]
          if(!foot.hinge)continue
          let contact=0
          for(const pt of soles[i].verts) {
            assert.equal(Math.sign(pt[0]),s)
            const d=dot(sub(pt,foot.hinge),foot.lift)
            assert.ok(d>=-.00001)
            if(Math.abs(d)<1e-5&&dot(sub(pt,foot.hinge),foot.along)>-1e-4)contact++
          }
          assert.ok(contact>=3)
        }
        q.meshSamples++
      }
      q.variants[v]={ankleAngleDeg:[rnd(minAngle),rnd(maxAngle)],heelLiftMm:rnd(prev)}
    }
    return q
  }
  return {scene,validate}
}

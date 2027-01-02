import assert from 'node:assert/strict'
import { Model, X, Z, add, sub, dot, unit } from '../../renderer/geometry.mjs'
import { solveLeg, solveSeated, drawSeated } from '../../character/articulated.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, close, range, beam, tube, pad, grip, dist, checkHands, checkLimbs, checkDisc } from '../mg50/parts.mjs'
export const variants=['thrust']
export const hasDetail=false
const contactVertices=m=>m.meshes.filter(o=>['shorts','leg','body'].includes(o.group)).flatMap(o=>o.verts).filter(p=>Math.abs(p[0])<167)
const gap=(verts,c,r)=>Math.sqrt(verts.reduce((d,p)=>Math.min(d,(p[1]-c[1])**2+(p[2]-c[2])**2),Infinity))-r
const cached=new Map()
function setup(spec,t) {
  const {height,reach,radius}=spec
  const shoulder=[0,-470,height],pivot=[0,84-reach,height+181]
  const lean=-56-t*33,axis=tilt(90-lean),front=tilt(-lean)
  const hip=add(add(shoulder,axis,-466),front,164)
  const feet=sides.map(s=>({sole:[144*s,465,height-347],toe:unit([s*.12,1,0]),normal:Z,kneePole:[160*s,482,height+295]}))
  const options={hip,lean,feet,reach:18,t}
  const cacheKey=[height,reach,radius,t].join(',')
  let angle=cached.get(cacheKey)
  if(angle===undefined) {
    const body=new Model()
    drawSeated(body,{...options,drop:0,arms:[],legs:feet.map((f,i)=>solveLeg(add(hip,X,sides[i]*94),sides[i],f))})
    const verts=contactVertices(body).filter(p=>p[1]>-176)
    let lo=-18,hi=38
    for(let i=0;i<30;i++) {
      const a=(lo+hi)/2
      if(gap(verts,add(pivot,tilt(a),reach),radius)>0)hi=a
      else lo=a
    }
    angle=hi
    cached.set(cacheKey,angle)
  }
  const pos=(x,d,h=0)=>add(add(add(pivot,X,x),tilt(angle),d),tilt(angle+90),h)
  const roller=pos(0,reach)
  const hands=sides.map(s=>({hand:pos(s*126,reach-92,118),rail:X,palm:1,pole:add(hip,[s*289,-240,-150])}))
  return {options:{...options,hands},pivot,shoulder,pos,roller,angle}
}
function bench(m,st,spec) {
  const {height,loaded,radius,reach}=spec
  const {roller,shoulder,pos,pivot}=st
  m.group='base'
  const floor=(x,y)=>[x,y,73]
  const deck=height-347
  for(const s of sides) {
    const x=345*s
    tube(m,[floor(0,868),floor(s*246,868),floor(x,824),floor(x,672),floor(x,-537),floor(x,-724)],62,83,151)
    m.block([x,746,23],[94,112,46],65,9)
    m.block([x,-642,23],[94,112,46],65,9)
    beam(m,floor(s*265,-566),[s*265,-566,height-36],64,81)
    beam(m,floor(x,396),[x,396,deck-39],62,73)
    beam(m,[x,188,deck-59],[x,629,deck-59],70,65,136)
  }
  for(const y of [-571,353,708])m.block([0,y,73],[775,66,79],149,9)
  pad(m,[0,428,deck-28],[0,1,0],744,598,56,loaded?159:95)
  pad(m,[0,810,deck+8],tilt(18),739,241,58,loaded?150:105)
  for(const s of sides)for(const y of [239,318,397,476,555,634])
    m.line([[s*27,y,deck],[s*163,y,deck],[s*309,y,deck]],6,loaded?103:61,2)
  const dir=tilt(loaded?0:-9)
  const cushion=add(shoulder,dir,-175)
  beam(m,add(cushion,dir,-186),add(cushion,dir,172),541,55,142)
  pad(m,cushion,dir,579,363,100,89,'shoulder-pad')
  m.rod(add(shoulder,X,-279),add(shoulder,X,279),50,89,'shoulder-edge')
  const ax=x=>add(pivot,X,x)
  tube(m,[[313,-561,92],[313,-562,height-121],[313,-519,height+64],ax(313)],68,96,152)
  m.rod(ax(253),ax(418),49,105,'pivot')
  m.rod(ax(241),ax(255),31,185)
  m.group='lever'
  beam(m,pos(325,0),pos(325,reach),68,93,167)
  m.rod(pos(212,reach),pos(365,reach),40,102)
  const ring=x=>add(roller,X,x)
  m.rod(ring(-248),ring(345),21,145,'roller-axis')
  for(const s of sides) {
    m.rod(ring(9*s),ring(218*s),radius,92,'roller')
    m.rod(ring(207*s),ring(224*s),radius*.77,80)
    m.rod(ring(222*s),ring(232*s),radius*.46,133)
    tube(m,[ring(236*s),pos(s*236,reach-41,99),pos(s*236,reach-92,118)],27,27,118)
    grip(m,st.options.hands[(s+1)/2].hand,X)
  }
  m.rod(pos(-243,reach-92,118),pos(243,reach-92,118),14,119)
}
export function bridge(spec) {
  const scene=(v,t)=>{
    assert.equal(v,'thrust')
    const m=new Model(),st=setup(spec,t)
    bench(m,st,spec)
    const extras=spec.drive(m,st,spec)
    const pose=solveSeated(st.options)
    drawSeated(m,pose)
    shoes(m,pose)
    const verts=contactVertices(m)
    m.audit={leverAngleDeg:rnd(st.angle),hip:pose.hip.map(rnd),pivot:st.pivot.map(rnd),roller:st.roller.map(rnd),
      padClearanceMm:rnd(gap(verts,st.roller,spec.radius)),backClearanceMm:rnd(gap(verts,st.shoulder,50)),
      hands:pose.arms.map(a=>a.hand.map(rnd)),wristBend:pose.arms.map(a=>rnd(a.bend)),
      kneeFlex:pose.legs.map(l=>rnd(l.flex)),feet:pose.legs.map(l=>l.sole.map(rnd)),...extras}
    return m
  }
  function validate() {
    const q={samples:0,meshSamples:0,leverMm:spec.reach}
    let prev=-Infinity
    for(let i=0;i<=100;i++) {
      const st=setup(spec,i/100),p=solveSeated(st.options)
      checkLimbs(p)
      close(dist(st.roller,st.pivot),spec.reach)
      assert.ok(st.roller[2]>prev)
      prev=st.roller[2]
      for(const l of p.legs) {
        close(l.sole[2],spec.height-347)
        range(l.flex,82,117)
        if(i===100)range(dot(unit(sub(l.knee,l.hip)),tilt(-1)),.987,1)
      }
      q.samples++
    }
    for(const t of [0,.25,.5,.75,1]) {
      const m=scene('thrust',t)
      checkHands(m)
      for(const sole of m.meshes.filter(o=>o.group==='shin'&&o.tone===173)) {
        let touches=0
        for(const [x,y,z]of sole.verts) {
          range(y,129,726);range(Math.abs(x),10,300)
          range(z,spec.height-347.001,spec.height-227)
          if(Math.abs(z-spec.height+347)<1e-5)touches++
        }
        assert.ok(touches>=8)
      }
      if(spec.loaded)assert.equal(checkDisc(m,400),1)
      range(m.audit.padClearanceMm,-.5,.5)
      range(m.audit.backClearanceMm,-2,3)
      q.meshSamples++
    }
    return q
  }
  return {scene,validate}
}

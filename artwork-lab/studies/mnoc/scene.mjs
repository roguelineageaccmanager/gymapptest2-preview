import assert from 'node:assert/strict'
import { Model, X, Y, Z, add, sub, dot, rad, spline } from '../../renderer/geometry.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { enclosure } from '../mnac/tower.mjs'
import { sides, rnd, tilt, dist, close, beam, tube, pad, grip, checkHands, checkLimbs } from '../mg50/parts.mjs'
import { shoes } from '../mg50/shoes.mjs'

export const variants=['abduction','adduction']
export const hasDetail=false
export const views={full:{yaw:-73,elevation:39}}
const hip=[0,0,655],lean=-17
const hold=s=>add(hip,[s*282,-36,-103])
function setup(v,t) {
  const opening=v==='abduction',angle=opening?2+35*t:37-23*t
  const side=opening?1:-1
  const a=angle*rad
  const limbs=sides.map(s=>{
    const f=[s*Math.sin(a),Math.cos(a),0],out=[s*Math.cos(a),-Math.sin(a),0]
    const root=add(hip,X,s*94)
    const knee=add(root,f,434)
    const ankle=add(add(knee,f,106),Z,-Math.sqrt(435**2-106**2))
    const sole=add(ankle,Z,-76)
    const support=add(sole,f,47)
    const contact=add(add(root,f,368),out,side*109.2)
    return {f,out,s,root,knee,sole,support,contact}
  })
  const feet=limbs.map(({knee,sole,f})=>({kneePole:knee,sole,toe:f,normal:Z}))
  const hands=sides.map(s=>({hand:hold(s),rail:Y,pole:add(hip,[s*325,-190,162]),palm:-s}))
  return {options:{hip,lean,reach:19,hands,feet,t},opening,angle,limbs,side}
}
function bench(m,t) {
  const layer=new Model()
  enclosure(layer,[0,0,0],106*t)
  for(const o of layer.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>[y,929+x,z])})
  m.group='base'
  beam(m,[0,-487,71],[0,932,71],81,83)
  m.block([0,-484,23],[94,122,46],70,9)
  tube(m,[[0,-482,50],[0,-481,307],[0,-460,397],[0,-391,449],[0,-271,462],[0,109,462]],72,87,152)
  const back=add(add(hip,tilt(17),-156),tilt(107),313)
  beam(m,[0,-236,463],add(back,tilt(17),-58),73,83,147)
  beam(m,add(add(back,tilt(107),-259),tilt(17),-58),add(add(back,tilt(107),266),tilt(17),-58),250,52,146)
  pad(m,back,tilt(107),308,578,84,93)
  pad(m,[0,43,511],Y,454,373,90,90)
  m.rod([0,24,90],[0,24,469],72,141)
  m.rod([0,24,207],[0,24,292],170,116)
  m.rod([0,24,283],[0,24,298],151,146)
  m.rod([0,100,217],[0,832,217],6,61)
  m.rod([-53,834,164],[53,834,164],58,79)
  m.rod([-60,834,164],[60,834,164],19,164)
  m.rod([0,891,161],[0,891,502],6,56)
  for(const s of sides) {
    const hand=hold(s)
    m.tube(spline([[s*132,-169,456],[s*247,-169,456],[s*282,-153,482],add(hand,Y,-122),add(hand,Y,121)]),16,137)
    grip(m,hand,Y)
  }
}
function mechanism(m,st) {
  m.group='pivot'
  for(const l of st.limbs) {
    const {root,contact,support,f,out}=l
    const base=add(root,Z,-314)
    const at=(d,x,z)=>add(add(add(base,f,d),out,x),Z,z)
    m.rod(add(base,Z,-46),add(base,Z,103),51,115,'pivot')
    beam(m,at(0,0,0),at(378,0,0),66,74,152)
    const bracket=add(contact,Z,-144)
    beam(m,at(369,0,0),add(bracket,Z,-154),63,58,139)
    beam(m,add(bracket,Z,-154),bracket,57,79,158)
    const plate=add(contact,Z,-14)
    m.skin([[-141,58,26],[-132,81,39],[-114,93,42],[71,93,42],[87,87,40],[100,69,32]]
      .map(([z,w,d])=>[...add(plate,Z,z),w,d]),f,out,92,.46,36,'thigh-rest')
    const low=add(support,Z,-21)
    tube(m,[at(207,0,0),at(305,0,-12),at(369,0,-109),at(407,0,-165),at(498,0,-184),low],44,47,146)
    m.rod(add(low,out,-77),add(low,out,77),21,92,'foot-rail')
    const upper=add(add(low,f,-144),Z,25)
    m.rod(add(upper,out,-77),add(upper,out,77),18,121)
    beam(m,add(upper,Z,-7),at(446,0,-185),33,37,134)
  }
}
export function scene(v,t) {
  const st=setup(v,t),m=new Model()
  bench(m,t)
  mechanism(m,st)
  const p=solveSeated(st.options)
  drawSeated(m,p)
  shoes(m,p)
  m.audit={spreadDeg:rnd(2*st.angle),padContact:st.opening?'outer':'inner',
    hands:p.arms.map(a=>a.hand.map(rnd)),wristBend:p.arms.map(a=>rnd(a.bend)),
    feet:p.legs.map(l=>l.sole.map(rnd)),kneeFlex:p.legs.map(l=>rnd(l.flex)),
    padCenters:st.limbs.map(l=>l.contact.map(rnd))}
  return m
}
export function validate() {
  const q={samples:0,meshSamples:0,variants:{}}
  for(const v of variants) {
    let previous=v==='adduction'?100:0
    let minGap=Infinity,maxGap=-Infinity
    for(let i=0;i<=100;i++) {
      const t=i/100,st=setup(v,t),p=solveSeated(st.options)
      checkLimbs(p)
      assert.ok(st.opening?st.angle>previous:st.angle<previous)
      previous=st.angle
      for(const [j,l] of st.limbs.entries()) {
        close(dist(l.knee,p.legs[j].knee),0)
        close(dot(sub(l.contact,l.root),l.out),109.2*st.side)
        close(dot(sub(p.legs[j].sole,l.support),Z),0)
      }
      q.samples++
    }
    for(const t of [0,.25,.5,.75,1]) {
      const st=setup(v,t),m=scene(v,t)
      checkHands(m)
      const thighs=m.meshes.filter(o=>o.group==='leg')
      const pads=m.meshes.filter(o=>o.tag==='thigh-rest')
      for(const [j,l]of st.limbs.entries()) {
        const points=thighs[j].verts.filter(p=>Math.abs(dot(sub(p,l.contact),l.f))<74)
        const gap=Math.min(...points.map(p=>st.side*dot(sub(l.contact,p),l.out)))-42
        assert.ok(Math.abs(gap)<.5)
        minGap=Math.min(gap,minGap)
        maxGap=Math.max(gap,maxGap)
        assert.ok(pads[j].verts.every(p=>p[0]*l.s>0))
      }
      q.meshSamples++
    }
    q.variants[v]={minimumPadGapMm:rnd(minGap),maximumPadGapMm:rnd(maxGap)}
  }
  return q
}

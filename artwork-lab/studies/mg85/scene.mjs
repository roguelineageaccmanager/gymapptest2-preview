import assert from 'node:assert/strict'
import { Model, X, add, sub, dot, rad, unit, spline } from '../../renderer/geometry.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { sides, rnd, tilt, close, range, beam, tube, pad, grip, sleeve, disc, checkHands, checkLimbs, checkDisc } from '../mg50/parts.mjs'
import { lineHip } from '../mg45/calf.mjs'
export const variants=['standard','narrow']
export const hasDetail=false
export const views={full:{yaw:-125,elevation:35}}
const track=tilt(135),front=tilt(45),tread=tilt(31),normal=tilt(121)
const board=[0,702,412],anchor=[0,0,1036]
const rail=(s,d)=>add(add(anchor,X,s*298),track,d)
const guide=(s,d)=>add(rail(s,d),front,-314)
function setup(v,t) {
  const x=v==='standard'?167:84,turn=v==='standard'?10:5
  const feet=sides.map(s=>({sole:add(board,X,x*s),normal,toe:unit(add(tread,X,s*Math.tan(turn*rad))),kneePole:[s*(x+35),673,771]}))
  const hip=lineHip(anchor,track,feet[1],16+77*t)
  const hands=sides.map(s=>({hand:add(hip,[s*272,-187,591]),rail:tilt(20),palm:-s,pole:add(hip,[s*324,-74,135])}))
  return {options:{hip,lean:-45,reach:24,hands,feet,t},offset:dot(sub(hip,anchor),track)}
}
function station(m) {
  m.group='base'
  const floor=(x,y)=>[x,y,74]
  m.block([0,-1103,74],[1268,73,88],152,11)
  m.block([0,474,74],[1033,76,88],148,11)
  pad(m,add(add(board,tread,85),normal,-51),tread,979,660,96,134)
  pad(m,add(add(board,tread,85),normal,-4),tread,951,641,8,172)
  for(const s of sides) {
    const x=481*s
    tube(m,[floor(x,-1134),floor(x,828),floor(x,932),floor(s*439,1024),floor(s*339,1055),floor(0,1055)],70,87,148)
    for(const y of [-1103,934])m.block([x,y,25],[94,97,50],68,9)
    const p=(d,h)=>add(add(add(board,X,s*304),tread,d),normal,h)
    beam(m,p(-245,-73),p(347,-73),70,91,144)
    beam(m,floor(s*304,1052),p(316,-67),64,80,149)
    beam(m,floor(s*304,471),p(-192,-69),57,82,145)
    for(let d=-165;d<380;d+=61)m.line([p(d,0),add(p(d,0),X,-s*132),add(p(d,0),X,-s*247)],6,118,2)
    const end=guide(s,1115)
    tube(m,[floor(s*298,-1101),[s*298,-1100,1383],[s*298,-1075,1490],end],64,90,153)
    beam(m,add(guide(s,-720),front,-84),add(guide(s,1106),front,-84),79,102,151)
    m.rod(guide(s,-715),end,23,222,'guide')
    for(const d of [-694,1084]) {
      const o=guide(s,d)
      m.rod(add(o,track,-25),add(o,track,25),45,89)
      m.rod(add(o,track,-10),add(o,track,7),46,187)
      beam(m,o,add(o,front,-95),74,54,149)
    }
    for(const z of [371,925]) {
      const horn=d=>[s*d,-1102,z]
      sleeve(m,horn,279,631,'parked')
      disc(m,horn,346,true,400)
    }
    tube(m,[floor(s*298,318),[s*298,407,125],guide(s,-605)],69,76,142)
  }
  for(const d of [1085,-658])beam(m,guide(-1,d),guide(1,d),62,74,151)
  beam(m,[0,-1100,724],add(guide(0,244),front,-81),72,87,153)
  m.block([0,-1103,718],[648,75,95],149,9)
}
function sled(m,state) {
  const {hip,hands}=state.options
  const p=(x,d,h)=>add(add(add(hip,X,x),track,d),front,h)
  m.group='carrier'
  pad(m,p(0,255,-157),track,397,697,86,91)
  beam(m,p(0,-95,-221),p(0,650,-221),311,58,139)
  beam(m,p(-338,392,-221),p(338,392,-221),94,114,158)
  const ax=(s,x)=>p(s*x,521,-135)
  for(const [j,s]of sides.entries()) {
    const x=298*s
    m.rod(p(x,106,-314),p(x,604,-314),42,134,'slider')
    beam(m,p(x,101,-270),p(x,632,-270),83,88,174)
    beam(m,p(x,526,-298),p(x,522,-115),75,81,172)
    beam(m,p(s*167,643,-213),p(s*167,643,164),103,76,166)
    pad(m,p(s*167,653.8,52),front,149,285,94,83)
    const {hand,rail}=hands[j]
    m.tube(spline([p(s*165,674,87),p(s*240,671,102),add(hand,rail,-119),add(hand,rail,95)]),16,129)
    grip(m,hand,rail)
    const horn=n=>ax(s,n)
    sleeve(m,horn,295,916)
    disc(m,horn,426)
    const stop=[p(x,98,-230),p(x+s*75,144,-220),p(x+s*95,288,-210),p(x,303,-230)]
    m.tube(spline(stop),16,104)
  }
  return sides.map(s=>ax(s,453).map(rnd))
}
export function scene(v,t) {
  const st=setup(v,t),m=new Model()
  station(m)
  const centers=sled(m,st)
  const p=solveSeated(st.options)
  drawSeated(m,p)
  shoes(m,p)
  m.audit={feet:p.legs.map(l=>l.sole.map(rnd)),kneeFlex:p.legs.map(l=>rnd(l.flex)),
    hands:p.arms.map(a=>a.hand.map(rnd)),wristBend:p.arms.map(a=>rnd(a.bend)),sledOffsetMm:rnd(st.offset),
    discCenters:centers,discDiameterMm:450}
  return m
}
export function validate() {
  const q={samples:0,meshSamples:0,variants:{}}
  for(const v of variants) {
    let last=Infinity,minAngle=180,maxAngle=0
    for(let i=0;i<=100;i++) {
      const st=setup(v,i/100),p=solveSeated(st.options)
      checkLimbs(p)
      close(dot(sub(p.hip,anchor),front),0)
      range(st.offset,-675,455)
      assert.ok(st.offset<last)
      last=st.offset
      for(const l of p.legs) {
        close(l.flex,16+77*i/100)
        const angle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
        minAngle=Math.min(minAngle,angle)
        maxAngle=Math.max(maxAngle,angle)
        range(angle,59,117)
      }
      q.samples++
    }
    for(const t of [0,.5,1]) {
      const m=scene(v,t)
      checkHands(m)
      assert.equal(checkDisc(m),2)
      const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
      assert.equal(soles.length,2)
      for(const o of soles) {
        close(Math.min(...o.verts.map(p=>dot(sub(p,board),normal))),0)
        for(const p of o.verts) {
          range(Math.abs(p[0]),0,475)
          range(dot(sub(p,board),tread),-222,395)
        }
      }
      q.meshSamples++
    }
    q.variants[v]={ankleAngleDeg:[rnd(minAngle),rnd(maxAngle)],travelMm:rnd(setup(v,0).offset-last)}
  }
  return q
}

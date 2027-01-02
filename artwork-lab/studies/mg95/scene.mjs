import assert from 'node:assert/strict'
import { Model, X, Z, add, sub, dot, rad, spline } from '../../renderer/geometry.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { sides, rnd, tilt, dist, close, range, beam, tube, grip, disc, sleeve, checkHands, checkLimbs, checkDisc } from '../mg50/parts.mjs'
import { shoes } from '../mg50/shoes.mjs'

export const variants=['standing']
export const hasDetail=false
export const views={full:{yaw:41,elevation:24}}
const deck=238,thigh=409,shin=-73
const hip=[0,0,deck+76+Math.sqrt(434**2-thigh**2)+Math.sqrt(435**2-shin**2)]
const pivot=[0,907,676],padAxis=113.2,rail=tilt(69)
function setup(t) {
  const opening=4+38*t,lever=-31+38*t
  const a=opening*rad
  const limbs=sides.map(s=>{
    const f=[s*Math.sin(a),Math.cos(a),0],out=[s*Math.cos(a),-Math.sin(a),0]
    const pt=(d,u,z)=>add(add([s*94,0,z],f,d),out,u)
    const knee=pt(thigh,0,deck+76+Math.sqrt(435**2-shin**2))
    const sole=pt(thigh+shin,0,deck)
    return {f,out,pt,knee,sole,contact:pt(365,padAxis,knee[2]+38)}
  })
  const feet=limbs.map(({knee,sole,f})=>({kneePole:knee,sole,toe:f,normal:Z}))
  const hands=sides.map(s=>({hand:[s*194,817,1330],rail,palm:-s,pole:add(hip,[s*326,422,146])}))
  const at=(x,d,h=0)=>add(add(add(pivot,X,x),tilt(lever),d),tilt(lever+90),h)
  return {options:{hip,lean:23,reach:12,hands,feet,t},opening,lever,at,limbs}
}
function frame(m,st) {
  m.group='base'
  for(const [j,s]of sides.entries()) {
    const x=s*369
    tube(m,[[0,-63,72],[x*.75,-63,72],[x,28,72],[x,319,72],[x,1283,72],[x,1521,72],[x*.8,1576,72],[0,1576,72]],78,89,145)
    for(const y of [65,1249])m.block([x,y,21],[88,112,42],72,10)
    const {hand}=st.options.hands[j]
    const low=add(hand,rail,-356),high=add(hand,rail,306)
    const edge=(p,dx,dz)=>add(add(p,X,s*dx),rail,dz)
    m.tube(spline([edge(low,-194,-21),edge(low,-45,-21),edge(low,-10,-11),low,
      add(hand,rail,-130),add(hand,rail,130),high,edge(high,-10,11),edge(high,-45,21),edge(high,-194,21)]),17,108)
    grip(m,hand,rail)
  }
  for(const y of [0,906,1437])m.block([0,y,76],[747,79,80],139,12)
  m.block([0,487,73],[154,926,72],127,12)
  tube(m,[[0,907,93],[0,907,608],pivot,[0,786,752],[0,675,919],[0,794,1276],[0,909,1573]],128,113,151)
  beam(m,[0,637,941],[0,873,1559],113,30,116)
  m.rod([-177,907,676],[177,907,676],41,120,'pivot')
  for(const s of sides) {
    const axis=x=>[s*x,907,218]
    m.rod(axis(38),axis(171),91,123)
    m.rod(axis(151),axis(177),45,80)
    m.rod(axis(172),axis(187),20,187)
    m.rod([s*131,907,127],[s*131,69,127],6,74)
  }
}
function carriage(m,st) {
  m.group='arms'
  for(const {pt,f,out,contact}of st.limbs) {
    m.rod(pt(0,0,85),pt(0,0,200),70,105,'pivot')
    beam(m,pt(0,0,155),pt(665,0,155),162,71,146)
    m.skin([[34,78,16],[47,95,28],[65,98,29],[627,98,29],[641,95,28],[657,78,16]]
      .map(([d,w,h])=>[...pt(d,0,deck-29),w,h]),out,Z,147,.42,32,'tread')
    for(let i=0;i<8;i++) {
      const row=98+i*71
      m.line([pt(row,-75,deck),pt(row,0,deck),pt(row,75,deck)],7,102,2)
    }
    beam(m,pt(416,60,159),pt(416,155,159),70,73,137)
    beam(m,pt(416,155,159),pt(416,155,858),65,52,157)
    m.skin([[-151,110,24],[-144,126,37],[-130,130,42],[130,130,42],[144,126,37],[151,110,24]]
      .map(([z,w,d])=>[...add(contact,Z,z),w,d]),f,out,90,.39,36,'leg-rest')
  }
}
function load(m,st) {
  m.group='load'
  const {at}=st
  for(const s of sides) {
    const base=x=>add(pivot,X,s*x)
    const horn=x=>at(s*x,467)
    const cam=x=>at(s*x,52,8)
    beam(m,base(105),horn(105),61,85,163)
    m.rod(cam(137),cam(163),161,116)
    m.rod(base(164),base(182),42,85)
    m.rod(base(183),base(189),21,192)
    for(const a of [-33,0,33]) {
      const p=add(cam(163),tilt(st.lever+a),110)
      m.rod(p,add(p,X,s*5),11,175)
    }
    m.rod(add(cam(141),tilt(0),156),[s*141,998,218],6,60)
    sleeve(m,horn,111,450)
    disc(m,horn,189,false,400)
  }
}
export function scene(v,t) {
  assert.equal(v,'standing')
  const m=new Model(),st=setup(t)
  frame(m,st)
  carriage(m,st)
  load(m,st)
  const p=solveSeated(st.options)
  drawSeated(m,p)
  shoes(m,p)
  m.audit={openingDeg:rnd(2*st.opening),loadAngleDeg:rnd(st.lever),
    hands:p.arms.map(a=>a.hand.map(rnd)),wristBend:p.arms.map(a=>rnd(a.bend)),
    feet:p.legs.map(l=>l.sole.map(rnd)),kneeFlex:p.legs.map(l=>rnd(l.flex)),
    padCenters:st.limbs.map(l=>l.contact.map(rnd)),discCenters:sides.map(s=>st.at(216*s,467).map(rnd))}
  return m
}
export function validate() {
  const q={samples:0,meshSamples:0,leverMm:467},gaps=[]
  let lastHeight=0,lastWidth=0
  for(let i=0;i<=100;i++) {
    const st=setup(i/100),p=solveSeated(st.options),horn=st.at(0,467)
    checkLimbs(p)
    close(dist(horn,pivot),467)
    assert.ok(horn[2]>lastHeight&&p.legs[1].knee[0]>lastWidth)
    lastHeight=horn[2]
    lastWidth=p.legs[1].knee[0]
    for(const [j,l]of st.limbs.entries()) {
      close(dist(l.knee,p.legs[j].knee),0)
      close(dot(sub(l.contact,l.knee),l.out),padAxis)
      close(p.legs[j].sole[2],deck)
    }
    q.samples++
  }
  for(const t of [0,.25,.5,.75,1]) {
    const st=setup(t),m=scene('standing',t)
    checkHands(m)
    assert.equal(checkDisc(m,400),2)
    const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
    const thighs=m.meshes.filter(o=>o.group==='leg')
    for(const [j,l]of st.limbs.entries()) {
      const points=thighs[j].verts.filter(p=>Math.abs(dot(sub(p,l.contact),l.f))<119)
      const gap=Math.min(...points.map(p=>dot(sub(l.contact,p),l.out)))-42
      range(gap,-.5,.5)
      gaps.push(rnd(gap))
      let touches=0
      for(const v of soles[j].verts) {
        const d=sub(v,l.pt(0,0,deck))
        range(dot(d,l.f),66,616)
        range(dot(d,l.out),-95,95)
        assert.ok(d[2]>=-1e-5)
        if(d[2]<1e-5)touches++
      }
      assert.ok(touches>=8)
    }
    q.meshSamples++
  }
  q.padClearanceMm=gaps
  return q
}

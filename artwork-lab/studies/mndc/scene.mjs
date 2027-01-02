import assert from 'node:assert/strict'
import { Model, X, Y, Z, add, sub, dot, rad, spline } from '../../renderer/geometry.mjs'
import { leg } from '../../character/figure.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { sides, rnd, tilt, dist, close, range, beam, grip, checkHands, checkLimbs } from '../mg50/parts.mjs'
import { shoes } from '../mg50/shoes.mjs'
import { enclosure } from '../mnac/tower.mjs'

const modes={
  abduction:{start:7,end:41,contact:'outer',side:1,turned:false},
  adduction:{start:41,end:16,contact:'inner',side:-1,turned:false},
  extension:{start:5,end:-23,contact:'posterior',side:-1,turned:true},
  flexion:{start:1,end:61,contact:'anterior',side:1,turned:true},
}
export const variants=Object.keys(modes)
export const hasDetail=false
export const views={full:{yaw:23,elevation:14}}
const deck=177,height=deck+76+Math.sqrt(434**2+435**2+2*434*435*Math.cos(8*rad))
const root=[0,150,height],hip=[0,0,height],radius=65,travel=303
const gripX=530,gripZ=1377
const plane=(a,len=1)=>[len*Math.sin(a*rad),0,-len*Math.cos(a*rad)]
const offsets=new Map()
function clearance(f,turned) {
  if(offsets.has(turned))return offsets.get(turned)
  const m=new Model()
  leg(m,f)
  const vertices=m.meshes.find(o=>o.group==='leg').verts
  // At zero hip angle the roller normal is horizontal in the direction of
  // travel. Find its first tangent to the actual tapered thigh surface.
  const a=turned?Y:X
  const gap=vertices.map(p=>sub(p,f.hip)).filter(q=>Math.abs(q[2]+travel)<radius)
    .map(q=>Math.abs(dot(q,a))+Math.sqrt(radius**2-(q[2]+travel)**2))
  const offset=Math.max(...gap)
  offsets.set(turned,offset)
  return offset
}
function movingFoot(v,t,theta) {
  const {turned}=modes[v]
  const s=turned?(v==='extension'?1:-1):1,base=add(hip,X,s*94)
  const kneeBend=turned?(v==='extension'?35-t*9:36+t*24):17
  const shinAngle=theta-kneeBend
  const d=turned?tilt(theta-90):plane(theta)
  const shin=turned?tilt(shinAngle-90):add(plane(theta,Math.cos(kneeBend*rad)),Y,-Math.sin(kneeBend*rad))
  const knee=add(base,d,434),ankle=add(knee,shin,435)
  const toe=turned?tilt(shinAngle*.38):Y
  const normal=turned?tilt(shinAngle*.38+90):plane(theta,-1)
  const sole=add(ankle,normal,-76)
  return {s,hip:base,kneePole:knee,knee,ankle,sole,toe,normal}
}
function setup(v,t) {
  const {start,end,turned,side,contact}=modes[v]
  const theta=start+t*(end-start)
  const front=v==='extension'?-1:1
  const world=turned?([x,y,z])=>[front*y,56-front*x,z]:([x,y,z])=>[x-94,y+150,z]
  const active=movingFoot(v,t,theta)
  const feet=sides.map(s=>s===active.s?active:{sole:[s*94,0,deck],normal:Z,toe:Y,kneePole:[s*94,400,784]})
  const hands=sides.map(s=>turned?
    {hand:[s*148,gripX,gripZ],rail:X,palm:1,pole:[s*319,131,1172]}:
    {hand:[s*gripX+94,-165,gripZ],rail:Y,palm:-s,pole:[s*326,-382,1270]})
  const offset=clearance(movingFoot(v,0,0),turned)
  const roller=add(add(root,plane(front*theta),travel),plane(front*theta+90),offset*side*front)
  return {v,t,contact,turned,world,active,theta,roller,offset,options:{hip,lean:0,reach:0,hands,feet,t}}
}
function machine(m,st) {
  const layer=new Model()
  enclosure(layer,[0,0,0],112*st.t)
  for(const o of layer.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>[y,670+x,z])})
  m.group='base'
  m.block([0,-38,119],[903,824,105],145,26)
  m.block([0,-38,172],[897,819,10],105,5)
  for(const n of sides) {
    for(let i=0;i<8;i++) {
      const y=-386+i*97
      m.line([[n*58,y,177],[n*201,y,177],[n*393,y,177]],7,78,2)
    }
    const x=n*354
    beam(m,[x,-383,62],[x,710,62],95,83,140)
    for(const y of [-328,640])m.block([x,y,20],[81,99,40],70,9)
    m.rod([x,443,131],[x,443,1401],29,201,'guide')
    m.rod([x,443,253],[x,443,332],47,106)
    m.rod([x,443,911],[x,443,1178],50,120)
    m.rod([x,443,1341],[x,443,1421],44,124)
    m.rod([x,443,1102],[x,598,1102],29,125)
    const railY=y=>[n*gripX,y,gripZ]
    m.tube(spline([[x,443,1050],[n*403,443,1117],[n*449,443,1247],[n*509,416,1348],railY(333),railY(305)]),24,137)
    m.rod(railY(-274),railY(318),17,80,'handle')
    m.rod(railY(-294),railY(-274),23,106)
    m.rod(railY(283),railY(315),22,129)
  }
  m.tube(spline([[-354,443,1391],[-309,443,1459],[-201,443,1499],[0,443,1519],[201,443,1499],[309,443,1459],[354,443,1391]]),25,137)
  m.block([0,442,1036],[726,112,123],160,26)
  m.rod([0,367,height],[0,452,height],142,111)
  m.rod([0,354,height],[0,370,height],128,144)
  for(let i=0;i<9;i++) {
    const p=add([0,349,height],plane(114+16*i),108)
    m.rod(p,add(p,Y,9),9,81)
  }
  m.group='lever'
  const center=add(root,Y,166),hub=add(st.roller,Y,166)
  m.tube([center,hub],[38,39],147,Y,.5,32,'link')
  m.rod(add(center,Y,-19),add(center,Y,61),64,100,'pivot')
  m.rod(add(center,Y,-26),center,21,195)
  const axis=y=>add(st.roller,Y,y)
  m.rod(axis(-119),axis(199),22,136,'roller-axle')
  m.tube([[-101,52],[-99,60],[-88,radius],[88,radius],[99,60],[101,52]].map(([y,r])=>[...axis(y),r]),1,89,null,1,32,'roller')
  m.rod(axis(-109),axis(-101),44,134)
  m.rod(axis(-120),axis(-108),19,177)
  m.rod(axis(132),axis(201),46,115)
}
function figure(st,check=false) {
  const m=new Model(),pose=solveSeated(st.options)
  m.group='contact'
  for(const h of st.options.hands)grip(m,h.hand,h.rail)
  drawSeated(m,pose)
  shoes(m,pose)
  if(check)checkHands(m)
  return m
}
export function scene(v,t) {
  const st=setup(v,t),m=new Model(),body=figure(st),world=st.world
  machine(m,st)
  for(const o of body.meshes)m.meshes.push({...o,verts:o.verts.map(world)})
  for(const line of body.lines)m.lines.push({...line,path:line.path.map(world)})
  const p=body.pose
  m.pose=p
  m.audit={thighDeg:rnd(st.theta),contact:st.contact,workingSide:st.active.s===-1?'left':'right',roller:st.roller.map(rnd),
    pivot:root.map(rnd),hands:p.arms.map(a=>world(a.hand).map(rnd)),wristBend:p.arms.map(a=>rnd(a.bend)),
    feet:p.legs.map(l=>world(l.sole).map(rnd)),kneeFlex:p.legs.map(l=>rnd(l.flex))}
  return m
}
export function validate() {
  const q={samples:0,meshSamples:0,variants:{}}
  for(const v of variants) {
    const mode=modes[v]
    const ref=setup(v,0),arm=dist(ref.roller,root),rest=ref.active.s===-1?1:0
    const initial=solveSeated(ref.options),gaps=[],support=[],floor=[]
    for(let i=0;i<=100;i++) {
      const st=setup(v,i/100),p=solveSeated(st.options)
      close(dist(root,st.roller),arm)
      close(st.theta,mode.start+(mode.end-mode.start)*i/100)
      for(const pt of [p.legs[1-rest].tip,p.legs[1-rest].heel])assert.ok(pt[2]>deck)
      close(dist(root,st.world(p.legs[1-rest].hip)),0)
      close(dist(p.legs[1-rest].knee,st.active.knee),0)
      close(dist(p.legs[rest].sole,initial.legs[rest].sole),0)
      for(const a of p.arms) {
        const [x,y,z]=st.world(a.hand)
        close(Math.abs(x),gripX)
        close(z,gripZ)
        range(y,-173,214)
      }
      checkLimbs(p)
      q.samples++
    }
    for(const t of [0,.25,.5,.75,1]) {
      const st=setup(v,t),m=figure(st,true)
      const thighs=m.meshes.filter(o=>o.group==='leg')
      const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
      const axisGap=o=>Math.min(...o.verts.map(st.world).map(p=>{
        const [x,y,z]=sub(p,st.roller)
        const dr=Math.hypot(x,z)-radius,ax=Math.abs(y)-101
        return Math.max(ax,dr)
      }))
      gaps.push(rnd(axisGap(thighs[1-rest])))
      support.push(rnd(axisGap(thighs[rest])))
      floor.push(rnd(Math.min(...soles[1-rest].verts.map(p=>p[2]-deck))))
      let touches=0
      for(const p of soles[rest].verts.map(st.world)) {
        range(Math.abs(p[0]),0,432)
        range(p[1],-430,360)
        range(p[2],deck-.001,deck+98)
        if(Math.abs(p[2]-deck)<1e-5)touches++
      }
      assert.ok(touches>=8)
      range(gaps.at(-1),-.1,.1)
      assert.ok(support.at(-1)>10)
      assert.ok(floor.at(-1)>10)
      q.meshSamples++
    }
    q.variants[v]={armLengthMm:rnd(arm),padClearanceMm:gaps,restingThighGapMm:support,shoeLiftMm:floor}
  }
  return q
}

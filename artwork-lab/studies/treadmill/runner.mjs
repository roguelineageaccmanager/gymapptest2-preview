import { add, sub, mul, ortho, unit, cross, spline, rad, X, mix } from '../../renderer/geometry.mjs'
import { arm, leg } from '../../character/figure.mjs'
import { drawSeated } from '../../character/articulated.mjs'

// A separate relaxed hand, with index toward the radius and thumb resting
// against the index. The common machine grasp remains unchanged on push bars.
export function looseHand(m,{wrist,s,direction}) {
  m.group='hand'
  const out=ortho(mul(X,s),direction)
  const radial=mul(unit(cross(out,direction)),s)
  const P=(d,x,z)=>add(add(add(wrist,direction,d),out,x),radial,z)
  const palm=[[-14,0,0,25,20],[8,0,0,30,22],[33,1,1,39,22],[56,4,0,43,17],[72,4,0,41,15],[84,3,1,35,10]]
  m.skin(spline(palm.map(([d,x,z,w,h])=>[...P(d,x,z),w,h]),3),radial,out,255,.82,24)
  for(let i=0;i<4;i++){
    const z=31-20.4*i,r=i===3?9.1:10.2,k=[0,5,0,-13][i]
    const path=[[69,5,z,r],[89+k*.5,4,z,r],[106+k,-3,z,r],[115+k,-20,z+1,r*.97],
      [114+k,-34,z+2,r*.91],[106+k,-44,z+3,r*.88],[99+k,-48,z+3,r*.74],[95+k,-48,z+3,2]]
    m.tube(spline(path.map(([d,x,u,w])=>[...P(d,x,u),w]),3),r,255,radial,.90,16,'finger')
    if(i<3)m.line([P(79,13,z-10),P(98+k,11,z-10),P(114+k,0,z-10),P(123+k,-21,z-9),P(121+k,-32,z-8)],3.3,36)
  }
  const thumb=[[20,-8,17,13],[37,-14,29,16],[57,-19,39,14],[74,-25,38,12],
    [89,-28,34,11],[97,-29,33,8],[101,-29,33,2]]
  m.tube(spline(thumb.map(([d,x,z,r])=>[...P(d,x,z),r]),3),10,255,null,.94,16,'finger')
  m.line([P(34,-17,41),P(63,-28,48),P(79,-32,45),P(92,-35,39)],4,25)
  m.line([P(13,20,13),P(32,22,18),P(56,21,21)],5,45)
}

export function runningArm(m,a) {
  arm(m,a.free?{...a,rail:[0,0,1],palm:-a.s}:a)
  if(a.free){
    while(m.meshes.at(-1)?.group==='hand')m.meshes.pop()
    while(m.lines.at(-1)?.group==='hand')m.lines.pop()
    looseHand(m,a)
  }
}

function resistance(m,p) {
  const up=[0,Math.sin(p.lean*rad),Math.cos(p.lean*rad)]
  const forward=[0,up[2],-up[1]]
  const section=(z,x,y)=>[...add(p.belt,up,z),x,y]
  m.group='harness'
  m.skin([section(-56,156,111),section(-47,158,113),section(40,151,108),section(53,150,107)],X,forward,65,.93)
  m.skin([section(-9,156,114),section(18,156,114)],X,forward,103,.93)
  for(const [i,tie] of p.ties.entries()){
    const [eye,hook]=tie
    const s=i*2-1
    m.rod(add(eye,X,-12*s),add(eye,X,19*s),24,93)
    m.group='link'
    m.tube([eye,hook],[17,9],56,up,.46)
    m.rod(mix(eye,hook,.08),mix(eye,hook,.15),19,168)
    m.rod(mix(eye,hook,.86),mix(eye,hook,.96),16,165)
  }
}
export function runner(m,p) {
  drawSeated(m,{...p,arms:[],legs:[]})
  const cervical=add(p.hip,[0,Math.sin(p.lean*rad),Math.cos(p.lean*rad)],650)
  // Remove excess neck flexion during a forward drive. Blend over the neck
  // before the skull to preserve a continuous jaw.
  const level=pt=>{
    const [x,y,z]=sub(pt,cervical)
    const angle=Math.min(1,Math.max(0,(z+87)/90))*Math.max(0,p.lean-6)*rad
    return add(cervical,[x,y*Math.cos(angle)-z*Math.sin(angle),z*Math.cos(angle)+y*Math.sin(angle)])
  }
  for(const mesh of m.meshes)if(mesh.group==='body')mesh.verts=mesh.verts.map(level)
  for(const line of m.lines)if(line.group==='body')line.path=line.path.map(level)
  for(const l of p.legs)leg(m,l)
  if(p.ties.length)resistance(m,p)
  for(const a of p.arms)runningArm(m,a)
  m.pose=p
}

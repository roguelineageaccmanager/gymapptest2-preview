import { Model,add,sub,len,dot,mul,cross,unit,ortho,spline } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { line,checkRoute } from '../mq0b/machine.mjs'
import { connector } from '../pulldowns/handles.mjs'
import { wearable } from '../accessories/wearable.mjs'
import { ensure,avg,meshPoints } from '../pulldowns/quality.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'

const scale=.86
const distance=(a,b)=>len(sub(a,b))

// Fit the open textile band to the distal forearm. Only the radial size is
// reduced. Its width along the forearm remains 57 mm. Swivel the metal clip
// from the pair of D-rings to the actual tangent point on the moving outlet.
export function strap(m,station,o,a) {
  const z=unit(sub(a.wrist,a.elbow)),center=add(a.wrist,z,-32)
  const toward=ortho(sub(station.point([0,o.y,o.h]),center),z)
  ensure(len(toward)>.999,'strap axis')
  const layer=m?new Model():null
  const radial=q=>{
    const d=sub(q,center)
    return add(add(center,z,dot(d,z)*(1-scale)),d,scale)
  }
  const raw=wearable(layer,'cuff',center,z,toward)
  const eye=radial(raw.eye)
  const run=line(o,station.from(eye)),axis=station.axis(run.up)
  if(m) {
    // Drop the three straight presentation-clip pieces and draw a swivel.
    m.meshes.push(...layer.meshes.slice(0,-3).map(q=>({...q,verts:q.verts.map(radial)})))
    const link=new Model()
    connector(link,add(eye,axis,-49),axis,cross(z,axis))
    m.meshes.push(...link.meshes.slice(1))
    station.draw(m,new Model(),run)
  }
  return {run,center,eye,z,toward,P:station.point(run.contact)}
}

// Open hand for a cuff. A short gap between each curved finger and thumb
// distinguishes this from the closed grip wrapped around a handle.
export function openArm(m,a) {
  const layer=new Model()
  arm(layer,a)
  m.meshes.push(...layer.meshes.filter(o=>o.group!=='hand'))
  m.lines.push(...layer.lines.filter(o=>o.group!=='hand'))
  const f=a.direction,b=mul(unit(cross(a.rail,f)),a.palm)
  const x=mul(unit(cross(f,b)),a.s)
  const pt=(i,j,k)=>add(add(add(a.wrist,x,i),b,j),f,k)
  m.group='hand'
  m.skin(spline([[-14,23,17],[0,26,21],[24,32,22],[51,38,19],[70,41,16],[82,38,13],[87,28,8]]
    .map(([k,w,d])=>[...pt(0,0,k),w,d])),x,b,255,.82,32)
  for(const [j,end] of [158,171,166,151].entries()) {
    const h=(j-1.5)*20
    const finger=[[78,0,10.6],[100,-1,10.4],[end-32,-5,9.7],
      [end-13,-15,8.8],[end-4,-23,8],[end,-30,6],[end,-32,2]]
    m.tube(spline(finger.map(([k,d,r])=>[...pt(h*(.97+(k-80)*.0012),d,k),r])),10,255,x,.88,16,'finger')
    if(j<3)m.line([pt(h+10,9,79),pt(h+10,8,101),pt(h+10,2,130),pt(h+10,-10,end-14)],3,27,4)
  }
  m.tube(spline([[-22,-2,18,14],[-33,-7,34,14],[-41,-14,51,13],
    [-46,-23,64,11],[-45,-32,79,9],[-42,-36,84,6],[-41,-37,85,2]]
    .map(([i,j,k,r])=>[...pt(i,j,k),r])),12,255,b,.95,20,'finger')
  m.line([pt(-21,13,22),pt(-32,5,39),pt(-40,-1,56),pt(-42,-15,71)],4,22,6)
}

export function checkCuffs({variants,geometry,scene,detailTime}) {
  const checks=[]
  for(const id of variants) {
    let prev,step=0,error=0,clearance=Infinity
    const lift=[],flex=[],bend=[]
    for(let i=0;i<=100;i++) {
      const {parts,p}=geometry(id,i/100,null)
      const active=p.arms.filter(a=>!a.rest)
      ensure(p.arms.length===2&&p.legs.length===2&&parts.length===active.length,'cuff count')
      for(const [j,q] of parts.entries()) {
        const {run,z,center,eye,toward,P}=q
        const a=active[j]
        ensure(a.flex>10&&a.flex<148&&a.bend<26,'joint limit '+id)
        ensure(a.s*a.elbow[0]>146,'elbow side')
        error=Math.max(error,checkRoute(run),Math.abs(distance(a.S,a.elbow)-upper),
          Math.abs(distance(a.elbow,a.wrist)-fore),Math.abs(distance(a.hand,a.wrist)-handLength),
          distance(add(a.wrist,z,-32),center),distance(add(center,toward,69*scale),eye),Math.abs(dot(toward,z)))
        ensure(dot(toward,unit(sub(P,eye)))>0,'cuff pull direction '+id+' at '+i)
        if(prev) {
          const last=prev[j]
          step=Math.max(step,distance(a.elbow,last.elbow),distance(a.wrist,last.wrist))
          ensure(dot(a.rail,last.rail)>.97,'abrupt hand rotation')
        }
        ensure(!i||run.lift>lift.at(-1)[j],'stack direction '+id+' at '+i)
        flex.push(a.flex);bend.push(a.bend)
      }
      lift.push(parts.map(q=>q.run.lift))
      prev=active
    }
    ensure(step<26&&error<.001,'cuff positioning')
    for(const t of [0,detailTime(id),1]) {
      const m=scene(id,t),{parts}=geometry(id,t,null)
      ensure(m.meshes.filter(o=>o.tag==='finger').length===10&&!m.meshes.some(o=>o.tag==='rail-grip'),'open hands')
      const cables=m.meshes.filter(o=>o.group==='cable'),leads=m.meshes.filter(o=>o.group==='lead')
      ensure(cables.length===parts.length,'independent outlets')
      for(const [i,c] of cables.entries()) {
        ensure(distance(avg(c.verts.slice(-16)),avg(leads[i].verts.slice(-24)))<.001,'cable seam')
        const {center,z,eye,P}=parts[i]
        const shaft=unit(sub(P,eye))
        for(const p of meshPoints(m,'body')) {
          const along=Math.max(0,Math.min(distance(P,eye),dot(sub(p,eye),shaft)))
          clearance=Math.min(clearance,distance(p,add(eye,shaft,along))-(along<100?22:4))
        }
        const radii=meshPoints(m,'arm').map(p=>sub(p,center)).filter(q=>Math.abs(dot(q,z))<8)
          .map(q=>len(cross(q,z))).filter(r=>r<34)
        ensure(Math.max(...radii)>24&&Math.max(...radii)<31,'cuff on wrist')
        ensure(meshPoints(m,'band').some(p=>distance(center,p)<31),'textile meets forearm')
      }
      ensure(clearance>0,'cable clearance '+id)
      for(const s of [-1,1]) {
        const points=meshPoints(m,'shin').filter(([x])=>s*x>0)
        ensure(Math.abs(Math.min(...points.map(p=>p[2])))<.001,'shoe contact')
      }
    }
    checks.push({id,samples:101,travel:lift.at(-1).map((w,j)=>w-lift[0][j]),step,error,clearance,
      flex:[Math.min(...flex),Math.max(...flex)],bend:Math.max(...bend)})
  }
  return {samples:variants.length*101,checks}
}

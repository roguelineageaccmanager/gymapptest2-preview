import { add, sub, dot, len, cross, unit } from '../../renderer/geometry.mjs'
import { upper, fore, handLength } from '../../poses/pulldown.mjs'

const distance = (a,b) => len(sub(a,b))
export const ensure = (ok,note) => {if(!ok)throw Error('Cable study failed '+note)}
export const avg = points => points.reduce((q,p)=>add(q,p,1/points.length),[0,0,0])
export const meshPoints = (m,g) => m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)

export function checkArms(p,contacts,prev) {
  let err=0, step=0
  ensure(p.arms.length===2&&p.legs.length===2,'four limbs')
  for(const [i,a] of p.arms.entries()) {
    err=Math.max(err,Math.abs(distance(a.S,a.elbow)-upper),Math.abs(distance(a.elbow,a.wrist)-fore),
      Math.abs(distance(a.wrist,a.hand)-handLength))
    ensure(a.flex>10&&a.flex<148&&a.bend<26,'joint limit')
    ensure(a.elbow[0]*a.s>146,'elbow side')
    if(prev)step=Math.max(step,distance(prev.arms[i].elbow,a.elbow))
    const c=contacts[i]
    if(a.rest) {
      ensure(!c,'resting hand must not hold the cable')
      if(prev)err=Math.max(err,distance(prev.arms[i].hand,a.hand))
    } else {
      ensure(a.s===c.s&&a.palm===c.palm&&dot(a.rail,c.rail)>.99999,'grip orientation')
      err=Math.max(err,distance(c.hand,a.hand),Math.abs(dot(a.rail,a.direction)))
    }
  }
  ensure(err<.001&&step<26,'arm length, contact or motion')
  return {err,step}
}

export function checkFingers(m) {
  const tips=m.meshes.filter(o=>o.tag==='finger')
  ensure(tips.length===10,'ten fingers')
  for(const [i,a] of m.pose.arms.entries()) {
    if(a.rest)continue
    for(const f of tips.slice(i*5,i*5+5)) {
      const r=Math.min(...f.verts.map(p=>len(cross(sub(p,a.hand),a.rail))))
      ensure(r>11&&r<17.5,'finger to rail surface')
    }
    const grips=m.meshes.filter(o=>o.tag==='rail-grip')
    ensure(grips.some(o=>{
      const ends=[o.verts.slice(0,24),o.verts.slice(-24)].map(avg).map(p=>sub(p,a.hand))
      return ends.every(d=>len(cross(d,a.rail))<.001&&len(d)>45)&&dot(...ends)<0
    }),'grip through palm')
  }
}

export function clearance(body,line) {
  let min=Infinity
  const {P,eye}=line
  const axis=unit(sub(P,eye))
  for(const point of body) {
    if(point[2]<eye[2]-22)continue
    const d=sub(point,eye),h=dot(d,axis)
    min=Math.min(min,len(sub(point,add(eye,axis,Math.max(0,h))))-(h<155?22:3.8))
  }
  return min
}

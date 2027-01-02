import { add,sub,dot,unit,cross,rad } from '../../renderer/geometry.mjs'
export function supportHead(m,hip,lean,back,thickness) {
  const axis = tilt(90-lean),pivot=add(hip,axis,558)
  const lift = tilt(-lean)
  const body = m.meshes.filter(o=>o.group==='body')
  const gap = a => Math.min(...body[1].verts.map(p=>dot(sub(turn(p,a),back),lift)))-thickness/2
  function turn(p,a) {
    const [x,y,z]=sub(p,pivot), k=Math.max(0,Math.min(1,dot(sub(p,pivot),axis)/74))
    const b=a*k*k*(3-2*k)
    return add(pivot,[x,Math.cos(b)*y-Math.sin(b)*z,Math.sin(b)*y+Math.cos(b)*z])
  }
  let lo=0,hi=30*rad
  for(let i=0;i<17;i++) {
    const a=(lo+hi)/2
    if(gap(a)>0)lo=a
    else hi=a
  }
  for(const o of body)o.verts=o.verts.map(p=>turn(p,lo))
  for(const l of m.lines)if(l.group==='body')l.path=l.path.map(p=>turn(p,lo))
  return lo/rad
}
// Shoe details follow the ankle and toe directions in every view.
export function shoes(m,pose) {
  m.group='shin'
  for(const {sole,toe,normal} of pose.legs) {
    const across=unit(cross(toe,normal))
    const p=(x,d,h)=>add(add(add(sole,toe,d),normal,h),across,x)
    const ink=(path,w=8)=>m.line(path.map(v=>p(...v)),w,25,9)
    for(const s of [-1,1]) {
      ink([[40*s,0,66],[39*s,27,83],[32*s,49,82],[26*s,81,69],[25*s,116,53],[34*s,148,44]],8)
      ink([[39*s,-31,47],[42*s,-4,59],[36*s,23,87],[24*s,38,95],[0,41,98]],10)
    }
    for (const [d,h] of [[58,84],[83,71],[108,59]]) {
      ink([[-28,d,h-7],[-18,d+3,h],[1,d+5,h+2],[18,d+3,h],[28,d,h-7]],8)
    }
    ink([[-47,143,32],[-29,134,46],[0,132,51],[29,134,46],[47,143,32]],7)
  }
}

const tilt = a => [0,Math.cos(a*rad),Math.sin(a*rad)]

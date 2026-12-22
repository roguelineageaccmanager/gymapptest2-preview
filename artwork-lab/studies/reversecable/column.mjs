import { X,Z,Model,add,sub,mul,dot,len,unit,ortho,rad } from '../../renderer/geometry.mjs'
import { fore,handLength } from '../../poses/pulldown.mjs'
import { checkRoute,hardware,machine } from '../mq0b/machine.mjs'
import { checkArms,checkFingers,meshPoints,avg,ensure } from '../pulldowns/quality.mjs'

const distance=(a,b)=>len(sub(a,b))
export const direction=a=>[0,Math.sin(a),-Math.cos(a)]
export function handAt(e,x,axis,f) {
  let lo=120,hi=fore+handLength,q
  for(let i=0;i<32;i++) {
    q=add(add(e,X,x-e[0]),f,(lo+hi)/2)
    const w=ortho(sub(q,e),axis)
    if(distance(e,add(q,w,-handLength))>fore)hi=(lo+hi)/2
    else lo=(lo+hi)/2
  }
  return q
}

// Positive yaw turns the tower from +Y toward the athlete's left.
// Transform the whole column including its exposed lines and attachment.
export function column(yaw,origin=[0,0,0]) {
  const turn=yaw*rad,x=[Math.cos(turn),Math.sin(turn),0],y=[-Math.sin(turn),Math.cos(turn),0]
  const axis=([u,v,w])=>add(add(mul(x,u),y,v),Z,w)
  const point=q=>add(origin,axis(q))
  const local=q=>[dot(q,x),dot(q,y),dot(q,Z)]
  const from=q=>local(sub(q,origin))
  function draw(m,layer,run) {
    machine(layer,run)
    m.meshes.push(...layer.meshes.map(o=>({...o,verts:o.verts.map(point)})))
  }
  function attach(m,o,id,center,up,right=X,opts={}) {
    const layer=m?new Model():null
    const options={...opts,down:opts.down?local(opts.down):undefined}
    const parts=hardware(layer,o,id,from(center),local(up),local(right),options)
    if(m)draw(m,layer,parts.run)
    for(const c of parts.contacts) {
      c.hand=point(c.hand)
      c.rail=axis(c.rail)
    }
    const {run}=parts
    return {run,contacts:parts.contacts,eye:point(run.eye),P:point(run.contact)}
  }
  return {axis,point,local,from,draw,attach}
}
export const audit=(parts,contacts)=>({
  outlets:parts.map(q=>q.run.o.h),eyes:parts.map(q=>q.eye),contacts:contacts.map(c=>c?.hand??null),loadRise:parts.map(q=>q.run.lift),
})
function clearance(points,{P,eye}) {
  const u=unit(sub(P,eye)),length=distance(P,eye)
  let min=Infinity
  for(const p of points) {
    const along=Math.max(0,Math.min(length,dot(sub(p,eye),u)))
    min=Math.min(min,distance(add(eye,u,along),p)-(along<100?22:4))
  }
  return min
}
export function checkMotion({variants,geometry,scene,detailTime}) {
  const checks=[]
  for(const id of variants) {
    const lift=[],flex=[],bend=[]
    let step=0,error=0,prev,margin=Infinity
    for(let i=0;i<=100;i++) {
      const {parts,p,contacts}=geometry(id,i/100,null)
      const arms=checkArms(p,contacts,prev)
      step=Math.max(step,arms.step)
      for(const [j,{run}] of parts.entries()) {
        error=Math.max(error,arms.err,checkRoute(run))
        ensure(!i||run.lift>lift.at(-1)[j],'stack direction '+id+' at '+i)
      }
      flex.push(...p.arms.map(a=>a.flex));bend.push(...p.arms.map(a=>a.bend))
      lift.push(parts.map(q=>q.run.lift))
      prev=p
    }
    for(const t of [0,detailTime(id),1]) {
      const m=scene(id,t),{parts}=geometry(id,t,null)
      checkFingers(m)
      const cables=m.meshes.filter(o=>o.group==='cable'),leads=m.meshes.filter(o=>o.group==='lead')
      ensure(cables.length===parts.length,'independent outlets')
      for(const [i,c] of cables.entries()) {
        ensure(distance(avg(c.verts.slice(-16)),avg(leads[i].verts.slice(-24)))<.001,'cable seam')
        margin=Math.min(margin,clearance(meshPoints(m,'body'),parts[i]))
      }
      ensure(margin>0,'cable clearance '+id+' at '+t)
      for(const s of [-1,1]) {
        const points=meshPoints(m,'shin').filter(([x])=>s*x>0)
        ensure(Math.abs(Math.min(...points.map(p=>p[2])))<.001,'shoe contact')
      }
    }
    checks.push({id,samples:101,travel:lift.at(-1).map((w,j)=>w-lift[0][j]),step,error,margin,
      flex:[Math.min(...flex),Math.max(...flex)],bend:Math.max(...bend)})
  }
  return {samples:variants.length*101,checks}
}

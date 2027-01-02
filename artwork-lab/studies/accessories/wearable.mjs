import { Y,Z,add,mul,cross,unit,ortho,len,spline } from '../../renderer/geometry.mjs'
import { connector } from '../pulldowns/handles.mjs'

// A reusable open band around an anatomical axis. For cuffs set 'toward'
// to the radial side facing the cable. For belts and harnesses it is front.
export function wearable(m,id,center,axis=Z,toward=Y) {
  const z=unit(axis),y=ortho(toward,z),x=cross(y,z)
  if(len(x)<.999)throw Error('Degenerate strap frame')
  const pt=(a,b,c)=>add(add(add(center,x,a),y,b),z,c)
  const specs={cuff:[35,33,57],ankle:[47,43,102],hipbelt:[182,125,124],headharness:[87,107,48]}
  if(!Object.hasOwn(specs,id))throw Error('Unknown wearable '+id)
  const [w,d,h]=specs[id]
  const head=id==='headharness',belt=id==='hipbelt',cuff=!head&&!belt
  const side=[-1,1]
  function band(gap,hh,thickness,offset,tone,start=0,end=Math.PI*2) {
    const points=Array.from({length:69},(_,i)=>{
      const a=start+(end-start)*i/68
      return pt((w+gap)*Math.sin(a),(d+gap)*Math.cos(a),offset)
    })
    m?.tube(points,[hh/2,thickness/2],tone,z,.51,20)
  }
  if(m)m.group='band'
  band(0,h,10,0,85)
  for(const s of side)band(1,5,11,s*(h/2-3),61)
  if(id==='ankle')for(const s of side)band(6,h*.27,6,s*h*.189,111)
  else band(6,h*.64,6,0,103)
  if(cuff) {
    // Layered hook-and-loop closure, retained web and two steel loops.
    band(10,h*.54,5,1,77,.61,2.52)
    const b=d+10,wh=h*.31
    for(const s of side) {
      const o=pt(s*10,b,0)
      const place=(r,k)=>add(add(o,y,r),z,k)
      const ring=[[0,-wh],[11,-wh],[22,-wh*.59],[28,0],[22,wh*.59],[11,wh],[0,wh],[0,-wh]]
      m?.tube(spline(ring.map(([r,k])=>place(r,k)),3),3.7,175,x)
      m?.tube([place(1,-wh*.87),place(1,wh*.87)],[7,4],68,x,.5)
    }
    const eye=pt(0,b+26,0),p=(r,k)=>add(add(eye,y,r),x,k)
    m?.tube(spline([[-6,0],[0,-15],[14,-14],[44,-8],[50,0],[41,7],[7,13],[-6,0]].map(([r,k])=>p(r,k)),3),4.3,207,z)
    m?.rod(p(47,0),p(62,0),8,115)
    m?.rod(p(60,0),p(78,0),12,55)
    return {eye,lead:p(74,0),up:y}
  }
  if(head) {
    // Curved crown strap. Side drops meet below and in front of the chin.
    const arch=Array.from({length:41},(_,i)=>pt(w*Math.cos(i*Math.PI/40),-8,96*Math.sin(i*Math.PI/40)))
    m?.tube(arch,[24,5.5],104,y,.48,20)
    m?.rod(pt(0,-d-7,-11),pt(0,-d-7,11),9,68)
  } else {
    const a=31,k=40
    const buckle=[[-a,-k],[a,-k],[a,k],[-a,k],[-a,-k]].map(([u,v])=>pt(u,d+13,v))
    m?.tube(buckle,6,181,y,.64)
    m?.rod(pt(0,d+13,-k),pt(0,d+13,k),5,170)
  }
  const hub=pt(0,head?157:121,head?-256:-218)
  for(const s of side) {
    const points=head?[[s*(w+7),0,-3],[s*(w+8),12,-72],[s*(w+9),54,-146],[s*81,114,-212]]:
      [[s*(w+3),4,-25],[s*(w-8),18,-89],[s*119,54,-146],[s*64,91,-188]]
    const path=spline([...points.map(row=>pt(...row)),add(hub,x,s*9)])
    m?.tube(path,[head?13:19,head?3.5:5],73,y,.43,20)
    const c=path[1]
    m?.rod(add(c,x,-8),add(c,x,8),head?7:10,150)
  }
  m?.rod(add(hub,x,-17),add(hub,x,17),9,126)
  return {...connector(m,hub,mul(z,-1),x),up:mul(z,-1)}
}

import { X,Y,Model,add,spline } from '../../renderer/geometry.mjs'
import { hardware,outlet } from '../mq0b/machine.mjs'
import { column } from '../reversecable/column.mjs'

const sides=[-1,1]
const spread=652
export function frame(m,y) {
  const p=(x,d,z)=>[x,y-d,z]
  const rod=(a,b,r,t)=>m.rod(p(...a),p(...b),r,t)
  m.group='base'
  for(const z of [57,583,1490])rod([-440,1020,z],[440,1020,z],32,111)
  rod([-635,158,2259],[635,158,2259],32,126)
  for(const s of sides) {
    const pt=(x,d,z)=>p(x*s,d,z)
    const shape=rows=>spline(rows.map(q=>pt(...q)))
    m.group='base'
    m.tube(shape([[652,161,53],[621,378,53],[516,822,53],[435,1056,53]]),[59,44],127,Y,.64)
    for(const [x,d] of [[652,155],[430,1044]])m.rod(pt(x,d,0),pt(x,d,69),57,76)
    m.group='frame'
    m.tube(shape([[430,1050,66],[430,1050,2062],[437,1028,2180],[469,941,2240],[652,161,2259]]),36,105)
    m.tube(shape([[620,148,2257],[596,94,2266],[510,26,2274],[280,16,2293],[105,20,2293]]),19.5,84)
    m.rod(pt(652,161,58),pt(652,161,2237),36,206)
    m.rod(pt(652,161,2200),pt(652,161,2312),45,101)
    m.rod(pt(652,161,7),pt(652,161,107),45,100)
    // The enclosed stacks taper into the rear crossmembers.
    const z=[0,0,1],ax=[s*.972,-.235,0],depth=[-s*.235,-.972,0]
    const center=pt(514,653,0)
    const point=(x,d,h)=>add(add(add(center,ax,x),depth,d),z,h)
    const shell=(x,d,w,l,t,h)=>m.skin(spline([[104,50],[124,.8*w],[188,w],[292,w],
      [h-134,w],[h-54,w*.96],[h-10,w*.78],[h,w*.52]].map(([a,b])=>[...point(x,d,a),b,l*(b/w)**.42])),ax,depth,t,.42,36)
    shell(0,0,123,338,111,1910)
    shell(0,-97,130,266,145,1929)
    m.rod(point(-113,-324,231),point(-113,-324,1822),15,88)
    m.rod(point(115,-324,231),point(115,-324,1822),15,88)
    m.block(point(0,-361,1067),[56,29,1339],62,12,.44)
    m.block(point(0,-361,1765),[142,35,162],82,11,.48)
    m.block(point(0,-361,275),[149,37,93],91,12,.5)
    m.rod(pt(585,466,2220),pt(585,466,2263),51,92)
  }
}
function carriage(m,run,s) {
  const {o:{h,upper,lower},lift,sweep,lead,joint,free}=run
  const p=(x,d,z)=>[x,d,z]
  m.group='carrier'
  m.block(p(0,160,h),[121,98,165],138,17,.4)
  m.block(p(0,80,h),[89,131,117],133,14,.51)
  for(const wheel of [upper,lower]) {
    m.rod(add(wheel,X,-28),add(wheel,X,28),53,72)
    for(const s of sides) {
      m.rod(add(wheel,X,s*28),add(wheel,X,s*36),57,127)
      m.rod(add(wheel,X,s*36),add(wheel,X,s*42),13,205)
    }
  }
  m.group='frame'
  m.rod(p(-37,101,2247),p(37,101,2247),48,93)
  m.rod(p(-40,101,2247),p(40,101,2247),15,166)
  m.group='load'
  // Visible selector follows the enclosed moving block.
  m.rod(p(53*s,343,419+lift),p(53*s,267,419+lift),13,206)
  m.rod(p(53*s,264,419+lift),p(53*s,251,419+lift),23,84)
  const path=[p(0,445,2200),p(0,272,2288),p(0,103,2293),p(0,70,2280),p(0,55,2247),...sweep]
  m.group='cable'
  m.tube(free>235?[...path,joint]:path,3.8,37,X,1,16)
  m.group='lead'
  m.rod(lead,joint,3.8,37)
}
export function side(s,y,h) {
  const o=outlet(0,h)
  const station=column(180,[spread*s,y,0])
  const draw=(m,layer,run)=>{
    carriage(layer,run,s)
    m.meshes.push(...layer.meshes.map(obj=>({...obj,verts:obj.verts.map(station.point)})))
  }
  function attach(m,o,id,center,up,right,opts) {
    const layer=m?new Model():null
    const parts=hardware(layer,o,id,station.from(center),station.local(up),station.local(right),opts)
    if(m)draw(m,layer,parts.run)
    for(const c of parts.contacts) {
      c.hand=station.point(c.hand)
      c.rail=station.axis(c.rail)
    }
    const {run}=parts
    return {run,contacts:parts.contacts,eye:station.point(run.eye),P:station.point(run.contact)}
  }
  return {o,station:{...station,draw,attach}}
}

import { X, Y, Z, add } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, beam, tube } from '../mg50/parts.mjs'
import { enclosure } from '../mnac/tower.mjs'
import { cushions } from '../mg65/extension.mjs'
import { curl } from './curl.mjs'

export const variants=['bilateral','single']
export const hasDetail=false
export const views={full:{yaw:-119,elevation:16}}
function machine(m,st) {
  const {back,bottom}=cushions(m,st,{lean:-23,backHeight:600})
  const {pivot,roller,lever,options}=st
  const p=(x,z)=>[x,0,z]
  const axis=x=>add(pivot,X,x)
  const tower=[559,-337,0]
  enclosure(m,tower,options.t*98)
  m.group='base'
  for(const s of sides) {
    m.block([0,s*201-452,14],[145,96,28],70,10)
    m.tube([[0,s*201-452,96],[552,s*201-452,96]],[57,33],147,Y,.63)
  }
  tube(m,[[0,-656,17],[0,-656,235],[0,-655,308],[0,-627,373],[0,-557,414],[0,-447,437],[0,-321,464],[0,-280,465],[0,-247,403],[0,-241,275],[0,-241,21]],80,75,157)
  const rear=add(add(back,tilt(113),-228),tilt(23),-54)
  beam(m,[0,-552,409],rear,154,87,152)
  beam(m,[0,-584,414],add(bottom,tilt(97),-70),145,74,164)
  m.rod([-145,-534,433],[145,-534,433],28,96)
  m.rod([-154,-534,433],[-141,-534,433],18,198)
  for(const s of sides) {
    const x=172*s
    beam(m,[x,-549,437],[x,-93,542],54,48,207)
    beam(m,[0,-352,478],[x,-352,478],45,53,138)
  }
  beam(m,[0,-172,507],[323,-172,507],82,71)
  tube(m,[[323,-278,496],[323,-180,510],[323,-108,541],p(323,653),p(323,752)],78,65,161)
  m.rod(axis(246),axis(541),40,136,'pivot')
  m.rod(axis(379),axis(418),137,103)
  m.rod(axis(372),axis(383),103,158)
  m.rod(axis(409),axis(430),114,81)
  // Visible tangent to the covered redirect alongside the stack.
  const exit=[422,-113,pivot[2]]
  const returnPoint=[422,-113,950]
  m.rod(exit,returnPoint,5,62,'drive')
  m.rod([399,-65,950],[464,-65,950],49,98)
  m.rod([392,-65,950],[400,-65,950],16,189)
  restraint(m,pivot)
  m.group='rotor'
  const mount=d=>add(lever(d,0),X,307)
  tube(m,[mount(0),mount(119),mount(207),mount(317),add(roller,X,307)],48,66,156)
  m.rod(axis(241),axis(363),97,96)
  m.rod(axis(237),axis(246),50,133)
  m.rod(axis(233),axis(243),20,179)
  const point=add(axis(288),tilt(121),277)
  m.rod(axis(288),point,16,151)
  m.rod(add(point,Z,-4),add(point,Z,18),20,190)
  m.rod(add(roller,X,252),add(roller,X,363),44,97)
  m.rod(add(roller,X,347),add(roller,X,373),24,176)
  return {selectorRiseMm:rnd(options.t*98)}
}
function restraint(m,pivot) {
  const pad=add(add(pivot,tilt(7),-128),tilt(97),141)
  const at=x=>add(pad,X,x)
  m.group='base'
  m.rod(at(-238),at(318),19,137)
  m.rod(at(-218),at(218),70,89,'lap')
  m.rod(at(-225),at(-209),46,107)
  m.rod(at(-240),at(-225),21,173)
  beam(m,add(pivot,X,316),at(316),48,64,147)
}
export const {scene,validate}=curl({
  hip:add([0,0,752],tilt(7),-434),thigh:7,lean:-23,begin:18,end:91,restFlex:7,
  span:335,radius:77,variants,machine,
  arms:hip=>sides.map(s=>({hand:add(hip,[s*272,58,-76]),rail:tilt(6),palm:-s,pole:add(hip,[s*317,-250,142])})),
})

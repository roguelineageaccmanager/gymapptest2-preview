import { X, Y, Z, add, sub, dot, spline } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, close, beam, tube, pad, grip, sleeve, disc } from '../mg50/parts.mjs'
import { calf, shoe, lineHip } from './calf.mjs'
export { variants, hasDetail } from './calf.mjs'
export const views={full:{yaw:-112,elevation:18}}
const origin=[0,0,842],track=tilt(133),tread=tilt(43),lift=tilt(133)
const hinge=[0,725,325],backDir=tilt(96)
const rail0=[0,-74,490]
const at=(s,d)=>add(add(rail0,X,136*s),track,d)
function setup(v,t) {
  const active=s=>shoe(add(hinge,X,s*135),43,26*t)
  const hip=lineHip(origin,track,active(1),15)
  const hands=sides.map(s=>({hand:add(hip,[s*268,83,-50]),rail:tilt(6),palm:-s,pole:add(hip,[s*287,-199,117])}))
  const feet=sides.map(s=>v==='single'&&s===-1?
    {sole:[-152,350,146],normal:Z,toe:Y,kneePole:add(hip,[-172,532,220])}:
    {...active(s),kneePole:add(hip,[s*155,520,381])})
  const offset=dot(sub(hip,origin),track)
  return {options:{hip,lean:-6,reach:19,hands,feet,t},offset}
}
function machine(m,st) {
  const {hip,hands}=st.options
  m.group='base'
  m.block([0,-615,70],[936,65,84],144,10)
  m.block([0,487,70],[957,61,83],150,9)
  m.block([0,159,70],[955,64,84],146,11)
  beam(m,[0,159,69],[0,416,107],73,67,150)
  m.rod([-481,836,73],[481,836,73],19,115)
  for(const s of sides) {
    const x=456*s
    tube(m,[[x,868,73],[x,655,73],[x,-531,73],[x,-617,75],[s*434,-683,73],[s*354,-710,73],[0,-710,73]],65,84,150)
    for(const y of [790,-554])m.block([x,y,20],[81,96,40],70,7)
    const top=at(s,825)
    tube(m,[[s*136,-636,75],[s*136,-636,937],add(top,Z,-70),top],63,86,151)
    tube(m,[[s*136,159,70],[s*136,103,309],[s*136,-11,444],at(s,0)],62,83,151)
    m.rod(at(s,0),top,19,208,'guide')
    m.rod(at(s,15),at(s,61),37,86)
    m.rod(at(s,762),at(s,815),39,96)
    tube(m,[[x,437,80],[x,582,122],[s*372,714,145],[s*267,792,206],[s*232,812,302]],54,63,142)
  }
  beam(m,at(-1,809),at(1,809),61,75)
  beam(m,at(-1,13),at(1,13),71,73)
  pad(m,add(add(hinge,tread,46),lift,-38),tread,533,160,76,108)
  pad(m,add(add(hinge,tread,46),lift,-4),tread,515,155,8,157)
  beam(m,[0,840,74],add(hinge,lift,-39),121,89,149)
  pad(m,[0,410,123],Y,476,334,46,108)
  m.group='carrier'
  const back=add(add(hip,tilt(6),-156),backDir,188)
  const lower=add(add(hip,tilt(52),-145),tilt(-38),127)
  pad(m,back,backDir,356,419,84,89)
  const slope=tilt(-38),up=tilt(52)
  m.skin([[-67,151,-169,27],[-52,190,-169,43],[18,196,-169,47],[42,196,-161,47],
    [69,196,-145,47],[287,196,-145,47],[304,190,-145,42],[319,165,-145,30]]
    .map(([d,w,h,r])=>[...add(add(hip,slope,d),up,h),w,r]),X,up,91,.47,36,'seat-pad')
  beam(m,add(add(back,backDir,-212),tilt(6),-55),add(add(back,backDir,171),tilt(6),-55),322,54,143)
  beam(m,add(add(lower,tilt(-38),-209),tilt(52),-54),add(add(lower,tilt(-38),157),tilt(52),-54),349,48,141)
  for(const [j,s]of sides.entries()) {
    const slide=d=>at(s,st.offset+d)
    m.rod(slide(57),slide(416),38,126,'slider')
    beam(m,slide(364),add(hip,[s*137,-171,135]),68,95,160)
    beam(m,slide(64),add(hip,[s*139,7,-199]),76,80,155)
    const horn=x=>add(hip,[s*x,-143,-278])
    m.rod(slide(94),horn(279),41,152)
    sleeve(m,horn,235,566)
    disc(m,horn,287,false,400)
    const {hand,rail}=hands[j]
    m.tube(spline([add(hip,[s*131,-139,-86]),add(hip,[s*243,-139,-86]),add(hip,[s*268,-90,-70]),add(hand,rail,-85),add(hand,rail,98)]),16,133)
    grip(m,hand,rail)
  }
  return {guideOffsetMm:rnd(st.offset),discDiameterMm:400}
}
function check(st,p) {
  close(p.legs[1].flex,15)
  close(dot(sub(p.hip,origin),tilt(43)),0)
}
export const {scene,validate}=calf({setup,machine,loaded:2,check})

// Pure Strength lever leg press. X across the seat, positive Y toward the linkage.
import { X, Y, Z, add, sub, rad } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, dist, close, beam, tube, pad, grip, sleeve, disc, board,
  stanceState, pressScene, validatePress } from './parts.mjs'

const stance={
  feetStandard:[156,-68,9],feetNarrow:[91,-68,6],feetWide:[214,-68,12],
  feetHigh:[156,7,9],feetLow:[156,-143,9],single:[112,-68,7],
}
export const variants=Object.keys(stance)
export const detailVariants=variants.filter(v=>v!=='single')
export const views={full:{yaw:-42,elevation:30},detail:{yaw:0,elevation:14,groups:['plate','shin']}}
const hip=[0,0,410],pivot=[0,874,760],center0=[0,456,982],width=680,height=500
const normal=tilt(205),rising=tilt(115),axis=tilt(36)
const top=add(add(center0,rising,140),normal,-69),counter=add(rising.map(x=>-x*70),normal,17)
const load=[0,548,326]
const seatRest=[0,410,178]
const handles=s=>add(hip,[s*264,15,-164])
// Two parallel links drive a constant-angle foot carrier. Both horns rotate
// about the upper post pivot, so resistance rises as the disc swings rearward.
function mechanism(k) {
  const angle=-(10+27*k)*rad
  const rotate=p=>{
    const [x,y,z]=sub(p,pivot),c=Math.cos(angle),s=Math.sin(angle)
    return add(pivot,[x,y*c-z*s,z*c+y*s])
  }
  const moving=rotate(top),center=add(center0,sub(moving,top))
  return {moving,center,normal,rising,width,height,hip,rotate,angle,discCenter:rotate(load)}
}
const settings={stance,mechanism,lean:-54,reach:35,startFlex:88,finishFlex:19,
  hands:()=>sides.map(s=>({hand:handles(s),rail:axis,palm:-s,pole:[s*304,-264,271]})),
  rest:()=>({side:-1,sole:[-129,353,178],normal:Z,toe:Y,kneePole:[-171,592,684],
    surface:seatRest,w:424,h:390}),
}
export const setup=(v,t)=>stanceState(settings,v,t)
export function detailTime(v) {
  const {start,end}=setup(v,0)
  return (-start)/(end-start)
}
function bench(m) {
  m.group='base'
  m.block([0,179,73],[64,1610,84],145,11)
  m.block([0,910,73],[1090,70,84],154,10)
  m.block([0,-592,156],[79,84,252],156,12)
  m.block([0,-596,20],[96,112,40],70,10)
  beam(m,[0,-592,239],[0,-547,476],52,51,200)
  m.rod([-53,-589,250],[58,-589,250],25,91)
  beam(m,[0,-45,72],[0,-66,206],130,94)
  for(const s of sides) {
    const at=(y,z)=>[s*264,y,z]
    m.block([s*492,956,25],[91,106,50],62,8)
    tube(m,[[s*426,865,73],[s*482,876,73],[s*501,952,73],[s*491,1008,73],[s*446,1025,73],[s*310,1025,73],[0,1025,73]],69,83)
    tube(m,[at(925,71),at(925,537),at(918,642),at(889,743),at(872,779)],64,88)
    const hub=x=>[x*s,-586,268]
    m.rod(hub(0),hub(225),32,150)
    sleeve(m,hub,169,352,'parked')
    disc(m,hub,220,true)
    const hand=handles(s)
    tube(m,[[0,-168,146],at(-169,149),at(-120,152),add(hand,axis,-88),add(hand,axis,123),at(143,320),at(142,207),[0,142,201]],30,30,102)
    grip(m,hand,axis)
  }
  m.group='rest'
  pad(m,add(seatRest,Z,-28),Y,444,411,56,141)
  pad(m,add(seatRest,Z,-3),Y,424,390,6,193)
  for(const s of sides)for(let y=285;y<575;y+=52)
    m.line([[s*22,y,178],[s*99,y,178],[s*177,y,178]],7,128)
  m.group='base'
  beam(m,[0,12,119],[0,249,153],358,67,140)
  beam(m,[0,491,96],[0,491,144],237,72,151)
  const spine=tilt(144),back=add(add(hip,axis,-163),spine,344)
  const bottom=add(add(hip,spine,-173),axis,107)
  beam(m,add(add(back,spine,-430),axis,-63),add(add(back,spine,362),axis,-63),316,53,138)
  beam(m,add(add(bottom,axis,-224),spine,-56),add(add(bottom,axis,105),spine,-56),317,54,143)
  pad(m,back,spine,370,870,98,87,'back-pad')
  pad(m,bottom,axis,375,290,98,90,'seat-pad')
  m.rod([-189,-243,251],[189,-243,251],30,73)
  m.rod([-193,-243,251],[193,-243,251],15,191)
  return {back,thickness:98}
}
function lever(m,state) {
  const {moving,rotate,discCenter}=state
  const surface=board(m,state,true)
  const mid=(p,s,w)=>add(p,X,s*w)
  for(const s of sides) {
    beam(m,surface(s*190,-90,-63),surface(s*190,176,-63),49,53,149)
    m.group='base'
    const at=(y,z)=>[s*195,y,z]
    tube(m,[at(950,78),at(972,438),at(946,583),at(882,714),at(872,780)],70,88,146)
    m.group='lever'
    const turn=(y,z)=>rotate(at(y,z))
    const lower=add(pivot,counter),traveller=add(moving,counter)
    beam(m,mid(lower,s,195),mid(traveller,s,195),67,58,108)
    beam(m,mid(pivot,s,195),mid(moving,s,195),79,83,183)
    tube(m,[mid(pivot,s,195),turn(788,642),rotate([s*219,689,525]),rotate([s*242,590,413]),mid(discCenter,s,244)],89,114,170)
    beam(m,turn(790,618),turn(691,811),83,82,171)
    beam(m,mid(traveller,s,195),mid(moving,s,195),79,89,143)
    for(const p of [pivot,lower,traveller,moving]) {
      m.rod(mid(p,s,143),mid(p,s,245),36,79)
      m.rod(mid(p,s,244),mid(p,s,251),23,208)
      m.rod(mid(p,s,249),mid(p,s,255),9,115)
    }
    const horn=x=>mid(discCenter,s,x)
    m.rod(horn(205),horn(284),46,157)
    sleeve(m,horn,232,771)
    disc(m,horn,283)
    m.group='plate'
  }
  m.group='base'
  m.rod(add(pivot,X,-267),add(pivot,X,267),36,91)
}
function station(m,state) {
  const seat=bench(m)
  lever(m,state)
  return {...seat,extra:{pivotMm:pivot,leverAngleDeg:rnd(-state.angle/rad),
    discCenterYZ:state.discCenter.slice(1).map(rnd),discDiameterMm:450}}
}
export const scene=(v,t)=>pressScene(setup(v,t),station)
export function validate() {
  const test=({moving,discCenter,center})=>{
    close(dist(moving,pivot),dist(top,pivot))
    close(dist(add(moving,counter),add(pivot,counter)),dist(top,pivot))
    close(dist(moving,center),dist(top,center0))
    close(dist(discCenter,pivot),dist(load,pivot))
    close(dist(discCenter,moving),dist(load,top))
  }
  return validatePress({variants,setup,scene,detailTime,test,split:true})
}

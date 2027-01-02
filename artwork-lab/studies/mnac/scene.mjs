// Selection 700 MNAC. The carriage and both grips run back from a fixed platform.
import { X, Y, Z, add, sub, dot, mul, spline } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, dist, close, beam, tube, pad, grip, board,
  stanceState, pressScene, validatePress } from '../mg50/parts.mjs'
import { enclosure } from './tower.mjs'

const stance={
  feetStandard:[144,-68,8],feetNarrow:[89,-68,5],feetWide:[180,-68,10],
  feetHigh:[144,28,8],feetLow:[144,-151,8],single:[104,-68,6],
}
export const variants=Object.keys(stance)
export const detailVariants=variants.filter(v=>v!=='single')
export const views={full:{yaw:-56,elevation:33},detail:{yaw:0,elevation:45,groups:['plate','shin']}}
const center=[0,609,862],width=580,height=610,rising=tilt(80),normal=tilt(170)
const track=tilt(172),baseHip=[0,0,638],railStart=[0,574,271]
const railAt=(s,d)=>add(add(railStart,X,s*166),track,d)
const surface=[0,478,346],tower=[627,-116,0]
const handle=(p,s)=>add(p,[s*266,27,-84])
function mechanism(k) {
  const offset=160+350*k
  return {hip:add(baseHip,track,offset),center,normal,rising,width,height,offset}
}
const settings={stance,mechanism,lean:-28,reach:20,startFlex:88,finishFlex:19,
  hands:({hip})=>sides.map(s=>({hand:handle(hip,s),rail:Y,palm:-s,pole:add(hip,[s*315,-258,144])})),
  rest:({offset})=>{
    const angle=Math.max(0,(offset-100)/230)*19
    const toe=tilt(angle)
    return {side:-1,sole:add([-115,346,346],toe,69),normal:tilt(angle+90),toe,
      kneePole:[-157,590,858],surface,w:442,h:335}
  },
}
export const setup=(v,t)=>stanceState(settings,v,t)
export const detailTime=()=>.76

function frame(m,state) {
  const p=board(m,state,false)
  m.group='base'
  for(const s of sides) {
    const x=s*251
    m.block([x,628,13],[104,118,26],68,9)
    m.block([x,-1275,13],[104,118,26],68,9)
    tube(m,[[x,-1275,20],[x,-1275,410],[x,-1275,524],[x,-1260,550],[s*208,-1250,560],[s*130,-1250,560],[0,-1250,560]],68,105,143)
    beam(m,[x,-1275,96],[x,629,96],85,106,144)
    beam(m,[x,628,18],p(s*242,182,-70),92,103,145)
    m.rod(railAt(s,0),railAt(s,1816),28,214,'rail')
    for(const d of [107,1760])m.rod(railAt(s,d-30),railAt(s,d+30),46,77)
    const end=railAt(s,1816)
    beam(m,end,add(end,X,92*s),60,68,132)
  }
  m.block([0,567,267],[535,113,80],141,13)
  m.block([0,-1246,518],[491,67,86],148,15)
  m.block([179,203,89],[941,66,79],155,11)
  m.block([179,-410,89],[941,66,79],155,11)
  m.group='rest'
  pad(m,add(surface,Z,-17),Y,442,335,34,101)
  m.group='base'
  const top=(x,z)=>p(x,z,-33)
  m.tube(spline([top(-132,271),top(-132,337),top(-103,365),top(-51,365),top(82,365),top(129,351),top(132,303)]),16,89)
  m.rod(top(-97,365),top(98,365),18,64)
  // Low moving cable termination and enclosed front redirect. The short
  // exposed run stays parallel to the guides inside the two slide rails.
  const cablePoint=d=>add(railAt(0,d),Z,-66)
  m.group='transmission'
  m.rod(cablePoint(70),cablePoint(625+state.offset),5,59,'traction')
  m.rod([-53,511,211],[53,511,211],60,76)
  m.rod([-58,511,211],[58,511,211],20,160)
  m.rod(cablePoint(625+state.offset),railAt(0,625+state.offset),21,111)
  enclosure(m,tower,(state.offset-25)*.5)
  m.group='base'
  // Entry brace above the platform joins the stationary tower.
  const brace=[[579,127,787],[566,127,846],[526,158,892],[487,266,901],[444,428,907],[410,524,909],[351,593,912],[281,617,916]]
  m.tube(spline(brace),[38,55],144,Z,.52)
  m.rod([472,211,899],[566,211,899],51,96)
  m.rod([455,211,899],[474,211,899],18,199)
  m.rod([370,525,932],[491,275,927],19,69)
}
function seat(m,state) {
  const {hip,offset}=state
  const p=(x,y,z)=>add(hip,[x,y,z])
  m.group='carrier'
  const spine=tilt(118),front=tilt(28),bottom=tilt(3)
  const back=add(add(hip,front,-156),spine,344)
  const lower=add(add(hip,tilt(93),-145),bottom,86)
  const upright=(height,d=0)=>add(add(back,spine,height),front,d)
  const b1=railAt(0,513+offset),b2=railAt(0,819+offset)
  beam(m,b1,b2,330,66,121)
  beam(m,add(b2,track,-13),upright(-259,-56),166,93,154)
  beam(m,upright(-321,-64),upright(374,-64),248,48,148)
  for(const s of sides) {
    const end=d=>railAt(s,d+offset)
    m.rod(end(407),end(875),42,114,'slider')
    beam(m,end(477),end(792),63,124,145)
    beam(m,end(633),p(s*166,-49,-148),55,83,151)
    for(const d of [465,762]) {
      const o=end(d)
      m.rod(add(o,X,32*s),add(o,X,49*s),23,84)
      m.rod(add(o,X,47*s),add(o,X,53*s),12,212)
    }
    const h=handle(hip,s)
    m.tube(spline([p(s*147,-154,-176),p(s*242,-154,-176),p(s*266,-147,-148),p(s*266,-128,-93),p(s*266,-95,-84),add(h,Y,93)]),16,136)
    grip(m,h,Y)
  }
  m.block(p(0,63,-194),[346,305,52],143,10)
  pad(m,lower,bottom,383,355,78,95,'seat-pad')
  for(const [z,len,w] of [[-211,307,347],[60,213,322],[294,225,314]])
    pad(m,upright(z),spine,w,len,84,92,'back-pad')
  m.rod(p(-210,11,-200),p(210,11,-200),25,97)
  m.rod(p(-224,11,-200),p(-203,11,-200),19,189)
  m.rod(p(-209,11,-200),p(-209,186,-188),13,129)
  m.rod(p(-209,152,-190),p(-209,231,-185),18,182)
  return {back,thickness:84}
}
function station(m,state) {
  frame(m,state)
  return {...seat(m,state),extra:{travelMm:rnd((state.position-state.start)*350),strokeMm:rnd((state.end-state.start)*350),
    railInclinationDeg:8,railOffsetMm:rnd(state.offset)}}
}
export const scene=(v,t)=>pressScene(setup(v,t),station)
export function validate() {
  const test=({center:c,offset,hip},pose)=>{
    close(dist(c,center),0)
    close(dist(sub(hip,baseHip),mul(track,offset)),0)
    for(const arm of pose.arms)close(dist(arm.hand,handle(hip,arm.s)),0)
    for(const s of sides)close(dot(sub(railAt(s,407+offset),railAt(s,0)),track),407+offset)
  }
  return validatePress({variants,setup,scene,detailTime,test,split:false})
}

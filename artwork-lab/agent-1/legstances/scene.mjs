// MNAC seated stack press. Local refinement of the frozen MNAC station.
// Millimetres. Home position is a bent knee, extension is positive travel.
import { X,Y,Z,add,sub,dot,mul,spline,unit,cross } from '../../renderer/geometry.mjs'
import { sides,rnd,tilt,dist,close,beam,pad,grip,stanceState,pressScene,validatePress } from '../../studies/mg50/parts.mjs'
import { enclosure } from '../mnac/tower.mjs'

const center=[0,609,862], rising=tilt(80), normal=tilt(170)
const track=tilt(172), up=tilt(82), baseHip=[0,0,638]
const railAt=(s,d)=>add([s*166,574,271],track,d)
const cablePoint=d=>add(railAt(0,d),Z,-66)
const pulley=add(cablePoint(70),up,65)
const handle=(p,s)=>add(p,[s*266,27,-84])
const settings={
  stance:{feetStandard:[144,-68,8],feetNarrow:[89,-68,5],feetWide:[180,-68,10],
    feetHigh:[144,28,8],feetLow:[144,-151,8],single:[104,-68,6]},
  rest:({offset})=>{
    const angle=Math.max(0,(offset-100)/230)*19
    const toe=tilt(angle)
    return {side:-1,sole:add([-115,346,346],toe,69),normal:tilt(angle+90),toe,
      kneePole:[-157,590,858],surface:[0,478,346],w:442,h:335}
  },
  mechanism(k){
    const offset=160+350*k
    return {hip:add(baseHip,track,offset),center,normal,rising,width:580,height:610,offset}
  },
  lean:-28,reach:20,startFlex:88,finishFlex:19,
  hands:({hip})=>sides.map(s=>({hand:handle(hip,s),rail:Y,palm:-s,pole:add(hip,[s*315,-258,144])}))
}
export const setup=(v,t)=>stanceState(settings,v,t)
export const variants=Object.keys(settings.stance)
export const detailVariants=variants.filter(v=>v!=='single')
export const detailTime=()=>.76
export const views={detail:{groups:['plate','shin']}}
const station=[627,-116,0]
const spine=tilt(118), front=tilt(28)
function fastener(m,center,s= -1,r=15) {
  const x=d=>add(center,X,d*s)
  m.rod(x(-7),x(4),r*1.35,76)
  m.rod(x(4),x(9),r,214)
  m.rod(x(9),x(10),r*.39,74)
}
function platform(m,{width,height}){
  m.group='plate'
  const p=(x,z,d=0)=>add(add(add(center,X,x),rising,z),normal,d)
  // One continuous rubber face with a smooth crown and nine paired raised ribs.
  function shell(depth,h,w,tone,tag){
    m.skin([[-.5,.9,.72],[-.487,.98,.92],[-.455,1,1],[.35,1,1],[.408,.976,.99],[.453,.92,.95],[.48,.8,.86],[.495,.63,.74],[.5,.38,.48]]
      .map(([z,a,b])=>[...p(0,z*height,depth),a*w/2,h*b/2]),X,normal,tone,.37,48,tag)
  }
  shell(-38,53,width+5,91,'backing')
  shell(-12.5,16,width,143,'tread')
  for(let i=-4;i<=4;i++)for(const s of sides){
    const x=(i===4?232:259)*s
    m.rod(p(16*s,i*61,-5.5),p(x,i*61,-5.5),5.5,98,'ridge')
    m.line([p(16*s,i*61),p((x+16*s)/2,i*61),p(x,i*61)],6,70,2)
  }
  // The handhold and board stay with the chassis.
  m.group='base'
  for(const s of sides) {
    m.tube(spline([p(104*s,242,-34),p(104*s,318,-34),p(104*s,346,-27),p(104*s,358,-4),p(104*s,358,37)]),15,130)
  }
  m.rod(p(-111,358,37),p(111,358,37),17,65)
  return p
}
function cable(m,offset) {
  m.group='transmission'
  const at=d=>add(pulley,X,d)
  m.rod(at(-38),at(38),60,73,'sheave')
  for(const s of sides){
    m.rod(at(28*s),at(41*s),68,105)
    m.rod(at(40*s),at(74*s),20,171)
    m.rod(at(73*s),at(174*s),15,90)
  }
  // Tangent underneath the sheave, wrapped to the fixed front shroud.
  const path=Array.from({length:13},(_,i)=>add(pulley,tilt(-98+7.5*i),65))
  m.tube([cablePoint(625+offset),...path],5,56,X,1,16,'traction')
  const anchor=cablePoint(625+offset)
  m.rod(anchor,add(anchor,track,60),11,99)
  m.rod(anchor,railAt(0,625+offset),17,90)
  m.rod(add(anchor,X,-165),add(anchor,X,165),12,114)
  enclosure(m,station,(offset-25)*.5)
}
function frame(m,state) {
  const p=platform(m,state)
  for(const s of sides) {
    const x=s*251
    for(const y of [628,-1275]){
      m.tube([[x,y,0],[x,y,22]],[53,63],66,X,.65)
      m.tube([[x,y,18],[x,y,32]],[49,59],111,X,.68)
    }
    const corner=[[x,-1275,22],[x,-1275,209],[x,-1275,452],[x,-1275,500],[s*239,-1275,531],[s*210,-1275,549],[s*166,-1275,552],[0,-1275,552]]
    m.tube(spline(corner),[44,57],140,Y,.78)
    m.tube([[x,-1275,107],[x,629,107]],[45,61],138,X,.84)
    m.tube([[x,628,22],p(s*242,182,-70)],[45,55],142,X,.78)
    m.rod(railAt(s,0),railAt(s,1816),29,222,'rail')
    for(const d of [112,1758])m.rod(railAt(s,d-26),railAt(s,d+26),40,84)
    const end=railAt(s,1816)
    beam(m,end,add(end,X,92*s),60,68,132)
    fastener(m,[s*296,-1275,512],s,13)
    const flange=[x-s*50,537,112]
    m.tube([flange,[x-s*50,587,270],[x-s*50,603,333]],[12,64],110,X,.55)
  }
  m.block([0,567,267],[535,113,80],141,13)
  m.rod([-244,-1275,105],[244,-1275,105],39,133)
  for(const y of [203,-410])m.tube([[-251,y,102],[641,y,102]],[38,44],149,Y,.73)
  pad(m,[0,478,329],Y,442,335,34,101)
  for(let i=0;i<6;i++)m.rod([-198,350+45*i,345],[198,350+45*i,345],3.7,80)
  cable(m,state.offset)
  m.group='base'
  const brace=[[579,127,787],[566,127,846],[526,158,892],[487,266,901],[444,428,907],[410,524,909],[351,593,912],[281,617,916]]
  m.tube(spline(brace),[38,55],144,Z,.52)
  m.rod([472,211,899],[566,211,899],51,96)
  fastener(m,[472,211,899])
  m.rod([370,525,932],[491,275,927],19,69)
  m.tube(spline([[622,259,572],[579,259,577],[572,259,605],[570,259,725]]),11,106)
  m.rod([571,259,632],[570,259,725],16,192)
}
function seat(m,state) {
  const {hip,offset}=state
  const p=(x,y,z)=>add(hip,[x,y,z])
  m.group='carrier'
  const bottom=tilt(3)
  const back=add(add(hip,front,-156),spine,344)
  const lower=add(add(hip,tilt(93),-145),bottom,86)
  const upright=(height,d=0)=>add(add(back,spine,height),front,d)
  const b1=railAt(0,513+offset),b2=railAt(0,819+offset)
  beam(m,b1,b2,330,66,121)
  beam(m,add(b2,track,-13),upright(-259,-56),166,93,154)
  for(const s of sides) {
    const end=(d,h=0)=>add(railAt(s,d+offset),up,h)
    m.rod(end(407),end(875),42,114,'slider')
    for(const d of [419,854])m.rod(end(d-8),end(d+8),44,81)
    // Tapered side casting rides on the guides. Three capped bearing pins.
    const wall=(d,h)=>add(end(d,h),X,53*s)
    m.skin([[452,5,21],[466,0,43],[502,-7,63],[600,-27,82],[638,-27,84],[792,4,50],[830,13,39],[850,16,24]]
        .map(([d,z,r])=>[...add(end(d,z),X,42*s),13,r]),X,up,136,.52,24,'bogie')
    beam(m,end(477),end(792),63,124,145)
    beam(m,end(633),p(s*166,-49,-148),55,83,151)
    for(const [d,z] of [[486,7],[614,-69],[808,14]])fastener(m,wall(d,z),s,13)
    const x=s*110
    m.tube(spline([add(upright(-335,-67),X,x),add(upright(220,-67),X,x),add(upright(403,-67),X,x),add(upright(444,-62),X,x),add(upright(453,-50),X,x)]),[24,27],127,X,.72)
    for(const z of [-285,-115,56,305]){
      const root=add(upright(z,-61),X,x)
      beam(m,root,add(root,front,31),71,45,158)
      fastener(m,add(root,X,s*35),s,9)
    }
    const h=handle(hip,s)
    beam(m,p(s*150,-154,-176),p(s*150,-60,-190),36,36,136)
    m.tube(spline([p(s*147,-154,-176),p(s*242,-154,-176),p(s*266,-147,-148),p(s*266,-128,-93),p(s*266,-95,-84),add(h,Y,93)]),16,136)
    grip(m,h,Y)
  }
  beam(m,upright(-321,-64),upright(453,-64),192,40,130)
  m.block(p(0,63,-194),[346,305,52],143,10)
  pad(m,lower,bottom,383,355,78,95,'seat-pad')
  for(const [z,len,w] of [[-211,307,347],[60,213,322],[332,301,314]])
    pad(m,upright(z),spine,w,len,84,92,'back-pad')
  m.rod(p(-210,11,-200),p(210,11,-200),25,97)
  fastener(m,p(-209,11,-200))
  m.rod(p(-209,11,-200),p(-209,186,-188),13,129)
  m.rod(p(-209,152,-190),p(-209,231,-185),18,197)
  return {back,thickness:84}
}
function machine(m,state) {
  frame(m,state)
  return {...seat(m,state),extra:{travelMm:rnd((state.position-state.start)*350),strokeMm:rnd((state.end-state.start)*350),
    railInclinationDeg:8,railOffsetMm:rnd(state.offset)}}
}
export function scene(v,t) {
  const m=pressScene(setup(v,t),machine)
  // Follow the moving surface of the outer quad and trace the kneecap.
  m.group='leg'
  for(const thigh of m.meshes.filter(o=>o.group==='leg')){
    const stroke=(pts,w)=>m.line(pts.map(([ring,a])=>thigh.verts[ring*32+(a+32)%32]),w,44,7)
    stroke([[10,-1],[13,-2],[16,-2],[19,-1],[21,1]],8)
    stroke([[17,5],[19,4],[21,4],[23,5]],7)
    stroke([[23,2],[24,1],[26,1],[28,2]],6)
  }
  return m
}
// The inset isolates the exact tread, shoe uppers and outsoles of the full
// model. Remove the lower legs to leave both heels visible, including the collar.
export function contact(v,source) {
  const m=scene(v,source)
  const lower=m.meshes.filter(o=>o.group==='shin')
  if(lower.length!==6 || lower[2].tone!==173 || lower[5].tone!==173)throw Error('Shoe mesh changed')
  const keep=[lower[1],lower[2],lower[4],lower[5]]
  m.meshes=m.meshes.filter(o=>o.group==='plate'||keep.includes(o))
  const ink=m.lines.filter(o=>o.group==='shin')
  m.lines=m.lines.filter(o=>o.group==='plate').concat(ink.slice(6))
  m.group='shin'
  for(const {sole,toe,normal} of m.pose.legs) {
    const across=unit(cross(toe,normal))
    const p=(x,d,h)=>add(add(add(sole,toe,d),normal,h),across,x)
    m.skin([[-51,13,6,74],[-39,26,10,88],[-19,31,9,92],[7,32,8,98],[22,27,6,99],[31,14,4,96]]
      .map(([d,w,h,z])=>[...p(0,d,z),w,h]),across,normal,90,.9)
    for (const s of sides) m.line([p(39*s,153,42),p(43*s,174,34),p(30*s,186,37),p(10*s,191,36)],4,60,6)
  }
  return m
}
export function validate() {
  const test=({center:c,offset,hip},pose)=>{
    close(dist(c,center),0)
    close(dist(sub(hip,baseHip),mul(track,offset)),0)
    for(const arm of pose.arms)close(dist(arm.hand,handle(hip,arm.s)),0)
    for(const s of sides)close(dot(sub(railAt(s,407+offset),railAt(s,0)),track),407+offset)
    close(dot(sub(pulley,cablePoint(70)),track),0)
    close(dist(pulley,cablePoint(70)),65)
  }
  return validatePress({variants,setup,scene,detailTime,test,split:false})
}

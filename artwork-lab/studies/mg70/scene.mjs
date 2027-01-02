import { X, Y, Z, add, spline } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, beam, tube, pad, grip, sleeve, disc } from '../mg50/parts.mjs'
import { curl } from '../mnic/curl.mjs'
export const hasDetail=false
export const variants=['single']
export const views={full:{yaw:59,elevation:20}}
const hip=[0,-38,1129]
const handle=s=>add(hip,[s*283,562,286])
const arms=()=>sides.map(s=>({hand:handle(s),rail:tilt(115),palm:-s,pole:add(hip,[s*315,131,-279])}))
function machine(m,st) {
  const {pivot,roller,lever}=st
  const axis=x=>add(pivot,X,x)
  m.group='base'
  const floor=(x,y)=>[x,y,75]
  tube(m,[floor(-368,-488),floor(-368,-332),floor(-368,362),floor(-337,496),floor(-224,544),
    floor(224,544),floor(337,496),floor(368,362),floor(368,-332),floor(368,-488)],68,88,146)
  for(const y of [-75,402])m.tube([floor(-377,y),floor(377,y)],[32,46],146,Y,.45)
  const kneePad=add(hip,[0,177,-180])
  const upperPad=add(add(hip,tilt(56),316),tilt(-34),185)
  pad(m,kneePad,tilt(95),462,212,105,95)
  pad(m,upperPad,tilt(56),415,277,113,89)
  for(const s of sides) {
    const x=184*s
    m.block([s*368,-334,25],[83,104,50],63,8)
    m.block([s*368,318,25],[83,104,50],63,8)
    tube(m,[[x,407,74],[x,407,285],[x,354,612],[x,212,840],[x,179,918],[x,201,1011],[x,305,1198],[x,362,1272]],54,84,150)
    beam(m,[x,-68,75],[x,-8,697],54,87,153)
    beam(m,axis(x),[x,283,693],61,77,146)
    m.rod(axis(150*s),axis(254*s),44,93)
    const h=handle(s),rail=tilt(115)
    m.tube(spline([[x,270,1159],[s*253,355,1187],[s*283,559,1216],add(h,rail,-133),
      add(h,rail,133),[s*283,471,1564],[s*283,239,1519],[x,159,1371]]),17,113)
    grip(m,h,rail)
    const step=[s*112,s===1?120:259,173]
    pad(m,step,Y,180,345,36,164)
    beam(m,[s*112,401,80],add(step,Z,-35),74,54,149)
    for(const y of [-125,-75,-25,25,75,125].map(k=>k+step[1]))m.line([[s*41,y,191],[s*112,y,191],[s*183,y,191]],7,102)
  }
  beam(m,[0,374,1053],add(upperPad,tilt(-34),42),140,64,142)
  m.rod(axis(-314),axis(-158),31,171,'pivot')
  m.group='rotor'
  const horn=x=>add(lever(176,167),X,-x)
  beam(m,axis(-245),horn(245),100,95,170)
  m.rod(axis(-182),axis(-287),53,138)
  m.rod(axis(-276),axis(-295),31,202)
  sleeve(m,horn,245,565)
  disc(m,horn,298,false,400)
  const end=add(roller,X,-213)
  beam(m,axis(-213),end,58,51,160)
  m.rod(add(end,X,-28),add(end,X,49),34,115)
  return {discDiameterMm:400,discCenterMm:horn(326).map(rnd)}
}
export const {scene,validate}=curl({hip,thigh:-85,lean:34,begin:23,end:101,span:330,
  radius:78,ends:[-191,-9],shaftEnd:0,variants,machine,arms,loaded:true,toeAngle:84,
  planted:{sole:[112,38,191],normal:Z,toe:Y,kneePole:[118,369,715]}})

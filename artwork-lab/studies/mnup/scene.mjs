import { X, Y, Z, add, spline } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, beam, tube, pad, grip } from '../mg50/parts.mjs'
import { enclosure } from '../mnac/tower.mjs'
import { curl } from '../mnic/curl.mjs'
export const hasDetail=false
export const variants=['bilateral','single']
export const views={full:{yaw:-115,elevation:18}}
const hip=[0,0,855]
const handle=s=>add(hip,[s*272,887,-441])
const hands=()=>sides.map(s=>({hand:handle(s),rail:tilt(70),palm:-s,pole:add(hip,[s*316,145,-407])}))
function machine(m,st) {
  const {pivot,roller,options}=st
  const axis=x=>add(pivot,X,x)
  const pin=options.t*109
  enclosure(m,[549,-188,0],pin)
  m.group='base'
  const tubeBase=(a,b)=>beam(m,a,b,98,68,146)
  m.block([0,98,102],[84,954,109],147,14)
  for(const [y,z] of [[-322,541],[211,632],[517,559]]) {
    tubeBase([0,y,17],[0,y,z])
    m.block([0,y,12],[137,100,24],68,10)
    m.block([0,y,z],[293,65,58],158,12)
  }
  for(const y of [-360,137])m.tube([[0,y,98],[564,y,98]],[57,33],147,Y,.63)
  const thigh=tilt(195),chest=tilt(-8)
  const deck=add(add(hip,chest,294),tilt(82),-186.5)
  const legPad=add(add(hip,thigh,201),tilt(105),-148)
  beam(m,add(deck,chest,-315),add(deck,chest,297),327,78,149)
  beam(m,add(legPad,thigh,-198),add(legPad,thigh,230),364,86,140)
  pad(m,deck,chest,386,615,116,94,'chest')
  pad(m,legPad,thigh,401,355,99,93,'support')
  for(const s of sides) {
    const h=handle(s),rail=tilt(70)
    m.tube(spline([[0,500,583],[s*172,500,583],[s*229,693,537],[s*253,801,541],
      add(h,rail,125),add(h,rail,94),add(h,rail,-114)]),16,123)
    grip(m,h,rail)
  }
  tube(m,[[298,-361,97],[298,-378,415],axis(298)],70,84,151)
  m.rod(axis(242),axis(530),42,134,'pivot')
  m.rod(axis(360),axis(414),151,97)
  m.rod(axis(350),axis(373),117,130)
  const tangent=[420,pivot[1]+126,pivot[2]]
  m.rod(tangent,add(tangent,Z,492),5,63)
  m.rod([399,tangent[1]-51,pivot[2]+492],[479,tangent[1]-51,pivot[2]+492],51,95)
  m.group='rotor'
  const end=add(roller,X,296)
  beam(m,axis(296),end,58,77,160)
  m.rod(axis(242),axis(346),91,91)
  m.rod(axis(235),axis(245),55,156)
  m.rod(axis(229),axis(242),19,177)
  m.rod(add(end,X,-44),add(end,X,54),42,100)
  const lever=add(axis(291),tilt(61),269)
  m.rod(axis(291),lever,15,144)
  m.rod(add(lever,Z,-9),add(lever,Z,15),20,186)
  return {selectorRiseMm:rnd(pin)}
}
export const {scene,validate}=curl({hip,thigh:195,lean:98,begin:13,end:103,restFlex:6,
  span:336,radius:76,variants,machine,arms:hands,toeAngle:74})

import { add, rad } from '../../renderer/geometry.mjs'
import { rnd, beam, tilt } from '../mg50/parts.mjs'
import { enclosure } from '../mnac/tower.mjs'
import { bridge } from '../mg80/bridge.mjs'
export { variants,hasDetail } from '../mg80/bridge.mjs'
export const views={full:{yaw:-110,elevation:15}}
function drive(m,{pivot,angle,pos}) {
  const rise=(angle+18)*rad*178
  enclosure(m,[568,-194,0],rise)
  m.group='base'
  m.block([413,-380,72],[312,71,79],155,10)
  m.block([413,120,72],[312,71,79],155,10)
  const p=(x,z)=>add(pivot,[x,0,z])
  beam(m,p(414,-670),p(414,0),51,66)
  m.rod(p(360,0),p(466,0),144,119)
  m.rod(p(384,0),p(391,0),152,90)
  m.rod(p(388,-684),p(447,-684),64,101)
  m.rod(add(p(391,0),tilt(180),152),add(p(391,-684),tilt(180),64),5,57)
  m.group='lever'
  m.rod(pos(352,87),pos(380,87),12,196)
  for(let i=0;i<6;i++) {
    const ring=add(p(355,0),tilt(i*10-34),116)
    m.rod(ring,add(ring,[-9,0,0]),9,92)
  }
  return {stackRiseMm:rnd(rise)}
}
export const {scene,validate}=bridge({height:720,reach:515,radius:65,loaded:false,drive})

import { beam, disc, sleeve, rnd, tilt } from '../mg50/parts.mjs'
import { add } from '../../renderer/geometry.mjs'
import { bridge } from './bridge.mjs'
export { variants,hasDetail } from './bridge.mjs'
export const views={full:{yaw:-119,elevation:21}}
function loadDisc(m,shaft,offset,storage) {
  disc(m,shaft,offset,storage,400)
  for(const s of [-1,1]) {
    const p=z=>add(shaft(offset-4),[0,s*124,z])
    m.tube([[-48,18],[-36,25],[36,25],[48,18]].map(([z,w])=>[...p(z),2,w]),1,69,[1,0,0],.6)
  }
}
function drive(m,{pos,angle},spec) {
  const horn=x=>pos(x,1046)
  beam(m,pos(325,spec.reach),horn(325),68,66,170)
  sleeve(m,horn,346,657)
  loadDisc(m,horn,399,false)
  const pin=pos(325,spec.reach+60)
  m.rod(pin,add(pin,tilt(angle+53),124),10,162)
  m.oval(add(pin,tilt(angle+53),126),[15,16,16],194)
  m.group='base'
  const rear=x=>[x,-570,358]
  sleeve(m,rear,323,615)
  loadDisc(m,rear,393,true)
  beam(m,[325,410,84],[325,410,756],51,68)
  m.block([325,410,770],[74,94,34],85,7)
  return {discCenter:horn(427).map(rnd),discDiameterMm:400}
}
export const {scene,validate}=bridge({height:735,reach:480,radius:66,loaded:true,drive})

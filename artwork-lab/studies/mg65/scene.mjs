import { X, add } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, beam, tube, sleeve, disc } from '../mg50/parts.mjs'
import { extension } from './extension.mjs'

export { variants, hasDetail } from './extension.mjs'
export const views={full:{yaw:-113,elevation:13}}
function machine(m,st,{back,bottom}) {
  const {pivot,lever,roller}=st
  m.group='base'
  const floor=(x,y)=>[x,y,71]
  tube(m,[floor(427,-860),floor(427,-723),floor(427,185),floor(414,244),floor(348,270),floor(220,270)],51,79)
  beam(m,floor(-427,-867),floor(-427,-40),52,83)
  beam(m,floor(-448,-721),floor(444,-721),60,82)
  for(const s of sides) {
    const x=s*325
    m.block([s*427,-785,24],[69,123,48],70,7)
    m.block([s*427,s===1?204:-67,24],[65,104,48],68,8)
    beam(m,floor(x,-432),floor(s*427,-432),63,80)
    tube(m,[floor(x,-432),[x,-432,408],[x,-424,485],[x,-365,535],[x,-252,557],[x,-179,564]],53,81,151)
    beam(m,[x,-315,542],[0,-315,542],74,67)
    beam(m,[x,-432,70],[x,-432,483],58,95,148)
  }
  tube(m,[[325,-248,557],[325,-84,582],[325,-28,615],[325,-5,689],[325,0,747]],57,86,151)
  beam(m,[0,-642,74],[0,-643,466],84,92)
  const rear=add(add(back,tilt(109),-228),tilt(19),-57)
  beam(m,[0,-646,438],rear,103,63,151)
  beam(m,[0,-683,435],add(bottom,tilt(97),-61),171,78,143)
  m.rod([-106,-638,449],[104,-638,449],29,89)
  m.rod([-119,-638,449],[-104,-638,449],18,186)
  const store=x=>[-x,-736,289]
  beam(m,store(427),floor(-427,-742),61,103)
  sleeve(m,store,393,691,'parked')
  disc(m,store,455,true,400)
  const ax=x=>add(pivot,X,x)
  m.rod(ax(240),ax(386),43,118,'pivot')
  m.rod(ax(234),ax(250),26,197)
  const loaded=lever(208,151)
  const horn=x=>add(loaded,X,x)
  m.group='rotor'
  tube(m,[ax(311),add(lever(87,65),X,311),horn(311),add(lever(261,142),X,311),add(roller,X,311)],98,90,176)
  m.rod(ax(253),ax(365),52,163)
  m.rod(ax(245),ax(257),31,204)
  m.rod(ax(241),ax(246),13,94)
  m.rod(horn(253),horn(383),47,118)
  m.rod(horn(246),horn(257),32,111)
  m.rod(horn(240),horn(248),20,186)
  sleeve(m,horn,355,792)
  disc(m,horn,408,false,400)
  return {discDiameterMm:400,discCenterMm:horn(436).map(rnd)}
}
export const {scene,validate}=extension({height:747,lean:-19,radius:85,span:330,backHeight:576,machine,loaded:true})

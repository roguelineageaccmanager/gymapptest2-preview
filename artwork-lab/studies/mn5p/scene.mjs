import { Model, Y, Z, add, spline } from '../../renderer/geometry.mjs'
import { sides, rnd, tilt, close, beam, tube, pad, grip } from '../mg50/parts.mjs'
import { enclosure } from '../mnac/tower.mjs'
import { calf, shoe, lineHip } from '../mg45/calf.mjs'
export { variants, hasDetail } from '../mg45/calf.mjs'
export const views={full:{yaw:-43,elevation:14}}
const origin=[0,0,1031]
function setup(v,t) {
  const active=s=>shoe([s*125,139,145],0,28*t)
  const hip=lineHip(origin,Z,active(1),10)
  const hands=sides.map(s=>({hand:add(hip,[s*212,292,394]),rail:tilt(119),palm:-s,pole:add(hip,[s*281,1,1])}))
  const feet=sides.map(s=>v==='single'&&s===-1?
    {sole:add(hip,[-146,-270,-757]),toe:tilt(-35),normal:tilt(55),kneePole:add(hip,[-135,391,-118])}:
    {...active(s),kneePole:add(hip,[s*125,480,-174])})
  return {options:{hip,lean:0,reach:18,hands,feet,t},offset:hip[2]-origin[2]}
}
function machine(m,st) {
  const {hip,hands}=st.options,layer=new Model()
  enclosure(layer,[0,0,0],st.offset)
  for(const o of layer.meshes)m.meshes.push({...o,verts:o.verts.map(([x,y,z])=>[y,738+x,z])})
  m.group='base'
  m.block([0,47,24],[563,620,48],119,15)
  m.block([0,211,95],[522,155,100],93,13)
  m.block([0,201,141],[505,139,8],146,4)
  m.block([0,453,78],[233,615,84],150,14)
  m.block([0,468,144],[214,180,158],115,14)
  tube(m,[[0,473,177],[0,481,544],[0,478,719],[0,472,802]],85,115,148)
  beam(m,[0,475,679],[0,716,679],66,84,145)
  m.rod([0,482,504],[0,482,1361],39,211,'guide')
  for(const z of [513,895])m.rod([0,482,z],[0,482,z+67],66,109)
  m.rod([0,482,806],[0,393,806],12,172)
  m.rod([0,420,806],[0,367,806],22,192)
  m.group='yoke'
  const p=(x,y,z)=>add(hip,[x,y,z])
  m.rod(p(0,482,-141),p(0,482,424),54,146,'sleeve')
  m.rod(p(-169,482,404),p(169,482,404),43,115)
  for(const [j,s]of sides.entries()) {
    const x=s*167
    const {hand,rail}=hands[j]
    pad(m,p(x,21,671),Y,139,292,102,91)
    beam(m,p(x,-112,740),p(x,216,740),83,46,143)
    tube(m,[p(x,466,404),p(x,432,541),p(x,348,641),p(x,220,707),p(x,132,737)],49,53,138)
    m.tube(spline([p(x,427,406),p(s*204,391,347),add(hand,rail,-119),
      add(hand,rail,99),p(s*212,198,675),p(x,162,732)]),17,120)
    grip(m,hand,rail)
  }
  return {carriageOffsetMm:rnd(st.offset)}
}
function check(st,p) {
  close(p.legs[1].flex,10)
  close(p.hip[1],0)
}
export const {scene,validate}=calf({setup,machine,check})

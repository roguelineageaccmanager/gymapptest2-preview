// Paired-horn plate carriage and step. No enclosed selector stack.
import {X,Y,Z,add,spline} from '../../renderer/geometry.mjs'
import {sides,rnd,tilt,close,beam,tube,pad,grip,sleeve,disc} from '../../studies/mg50/parts.mjs'
import {calf,shoe,lineHip} from '../../studies/mg45/calf.mjs'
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
 const {hip,hands}=st.options
 m.group='base'
 m.block([0,47,24],[563,620,48],119,15)
 m.block([0,211,95],[522,155,100],93,13)
 m.block([0,201,141],[505,139,8],146,4)
 m.block([0,454,71],[198,561,88],146,18)
 for(const s of sides){
  const p=(y,z)=>[s*287,y,z]
  for(const y of [-251,780])m.block(p(y,18),[97,93,36],72,11)
  beam(m,p(-268,76),p(790,76),85,88,152)
  tube(m,[p(749,94),p(710,1252),p(675,1499),p(608,1570),p(465,1570)],73,81,138)
  m.rod(p(492,73),p(492,1565),24,207,'rail')
  for(const z of [138,887,1519])m.rod(p(492,z-29),p(492,z+29),44,97)
  beam(m,p(492,872),p(721,872),66,75,136)
  for(let i=0;i<8;i++)m.rod(p(670,517+i*66),p(716,517+i*66),10,94)
 }
 for(const [y,z] of [[748,76],[704,866],[512,1555]])m.rod([-287,y,z],[287,y,z],35,139)
 m.group='yoke'
 const p=(x,y,z)=>add(hip,[x,y,z])
 m.rod(p(-319,492,77),p(319,492,77),41,151)
 m.rod(p(-281,492,337),p(281,492,337),38,134)
 const centers=[]
 for(const [j,s]of sides.entries()){
  const x=s*167,k=s*287
  const {hand,rail}=hands[j]
  m.rod(p(k,492,-43),p(k,492,382),44,128,'slider')
  for(const z of [-35,355])m.rod(p(k,492,z),p(k,492,z+22),46,81)
  pad(m,p(x,21,671),Y,139,292,102,91)
  beam(m,p(x,-112,740),p(x,216,740),83,46,143)
  tube(m,[p(x,492,325),p(x,432,541),p(x,348,641),p(x,220,707),p(x,132,737)],49,53,138)
  m.tube(spline([p(x,427,406),p(s*204,391,347),add(hand,rail,-119),
    add(hand,rail,99),p(s*212,198,675),p(x,162,732)]),17,120)
  grip(m,hand,rail)
  const at=d=>p(s*d,492,77)
  sleeve(m,at,316,667)
  disc(m,at,390,false,400)
  centers.push(at(417.5).map(rnd))
 }
 return {carriageOffsetMm:rnd(st.offset),horns:2,plateCenters:centers,plateDiameter:400}
}
function check(st,p) {
 close(p.legs[1].flex,10)
 close(p.hip[1],0)
}
export const calves=calf({setup,machine,check,loaded:2})

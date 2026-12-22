import { X, Y, add, sub, dot, rad } from '../../renderer/geometry.mjs'
import { solveLeg } from '../../character/articulated.mjs'
import { sides, rnd, tilt, close, range, beam, tube, pad, grip, sleeve, disc, dist } from '../mg50/parts.mjs'
import { calf, shoe } from '../mg45/calf.mjs'
export { variants, hasDetail } from '../mg45/calf.mjs'
export const views={full:{yaw:-116,elevation:23}}
const hip=[0,0,622],pivot=[0,-121,323]
const bearing=([x,y,z],angle)=>{
  const c=Math.cos(angle*rad),s=Math.sin(angle*rad)
  return [x,pivot[1]+y*c-z*s,pivot[2]+y*s+z*c]
}
const toe=s=>[s*110,526,165]
const kneePole=s=>[s*110,513,692]
function setup(v,t) {
  const feet=sides.map(s=>({...shoe(v==='single'&&s===-1?[-190,554,165]:toe(s),0,v==='single'&&s===-1?0:5+23*t),kneePole:kneePole(s)}))
  const work=solveLeg(add(hip,X,94),1,feet[1])
  const tangent=[0,work.knee[1]/434,(work.knee[2]-hip[2])/434]
  const top=add(add(hip,tangent,317),[0,-tangent[2],tangent[1]],72.6)
  // Rotate the rigid lever until the underside of the cushion reaches the thigh.
  let lo=-10,hi=16
  for(let i=0;i<34;i++) {
    const a=(lo+hi)*.5
    if(dot(sub(top,pivot),tilt(90+a))>420)lo=a
    else hi=a
  }
  const pos=(x,y,z)=>bearing([x,y,z],hi)
  const hands=sides.map(s=>({hand:pos(s*128,424,603),rail:X,palm:1,pole:[s*260,-146,673]}))
  return {options:{hip,lean:12,reach:21,hands,feet,t},pos,angle:hi,top}
}
function machine(m,st) {
  const {pos,options}=st
  m.group='base'
  const floor=(x,y)=>[x,y,72]
  tube(m,[floor(-447,272),floor(-447,820),floor(-434,951),floor(-354,1001),floor(-242,1012),
    floor(242,1012),floor(354,1001),floor(434,951),floor(447,820),floor(447,272)],57,86)
  m.block([0,502,73],[922,61,83],146,9)
  beam(m,floor(0,-153),floor(0,511),57,82,147)
  beam(m,[0,-121,26],[0,-121,454],67,102)
  beam(m,[0,223,76],[0,223,203],69,96,156)
  beam(m,[0,-121,233],[0,234,217],63,66,156)
  m.rod([-73,-121,323],[73,-121,323],46,105,'pivot')
  m.rod([-81,-121,323],[81,-121,323],23,198)
  pad(m,[0,578,110],Y,631,154,99,126)
  pad(m,[0,566,161],Y,602,134,8,184)
  for(const s of sides) {
    m.block([s*442,347,22],[74,94,44],69,9)
    m.block([s*442,875,22],[74,94,44],69,9)
    beam(m,[s*319,500,83],[s*268,646,92],52,64,142)
  }
  m.block([0,-119,19],[121,89,38],75,8)
  m.block([0,15,444],[378,313,45],134,16)
  pad(m,[0,15,481],Y,433,356,79,93,'seat-pad')
  m.group='lever'
  beam(m,pos(0,0,0),pos(0,957,0),63,75,147)
  beam(m,pos(0,923,0),pos(0,923,454),68,86,142)
  beam(m,pos(0,923,469),pos(0,406,469),79,74,175)
  const horn=(s,x)=>pos(s*x,937,32)
  for(const s of sides) {
    const at=x=>horn(s,x)
    sleeve(m,at,26,396)
    disc(m,at,96,false,400)
    beam(m,pos(s*234,414,473),pos(s*234,424,603),37,57,177)
    grip(m,options.hands[(s+1)/2].hand,X)
  }
  m.rod(pos(-243,424,603),pos(243,424,603),14,123)
  const beamDir=tilt(st.angle)
  pad(m,pos(0,441,461),beamDir,456,171,82,87,'thigh-pad')
  beam(m,pos(-251,450,513),pos(251,450,513),43,58,172)
  m.rod(pos(0,551,487),pos(0,551,648),14,171)
  m.rod(pos(0,551,612),pos(0,551,662),18,99)
  return {leverAngleDeg:rnd(st.angle),discDiameterMm:400,padCenter:pos(0,441,461).map(rnd)}
}
function check(st) {
  close(dot(sub(st.top,pivot),tilt(90+st.angle)),420)
  close(dist(st.pos(0,937,32),pivot),Math.hypot(937,32))
  range(st.angle,-8,12)
}
export const {scene,validate}=calf({setup,machine,loaded:2,check})

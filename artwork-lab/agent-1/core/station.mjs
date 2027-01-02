import {add,sub,X,Y,Z,dot,mul,spline} from '../../renderer/geometry.mjs'
import {both,rotate} from '../../library/athlete.mjs'
import {beam,pad,tube,grip,tilt} from '../../studies/mg50/parts.mjs'
import {enclosure} from '../../studies/mnac/tower.mjs'
import {rig,hip} from './pose.mjs'
const axis=tilt(97),front=tilt(7)
export function station(v,t){
 const {m,lower,lean,p,arms,body}=rig(v,t)
 const at=(y,z,x=0)=>[x,y,z]
 const rise=119*t
 const start=m.meshes.length;enclosure(m,[-574,155,0],rise);for(const q of m.meshes.slice(start))q.verts=q.verts.map(([x,y,z])=>[-1148-x,310-y,z])
 m.group='base'
 for(const y of [-146,287]){
   m.block(at(y,18),[113,105,36],74,10)
   m.tube([at(y,79,-571),at(y,79)],[46,38],149,Y,.53)
 }
 tube(m,[at(-146,32),at(-146,352),at(-106,409),at(151,421),at(205,402),at(235,339),at(286,75),at(286,32)],96,92,139)
 beam(m,at(-235,434),at(234,434),184,68,124)
 pad(m,at(120,476),Y,421,450,86,94,'seat')
 beam(m,at(-241,440),at(-195,512),147,81,143)
 const rest=add(add(hip,axis,66),front,-159.92066932949)
 beam(m,at(-198,492),add(rest,front,-65),98,75,130)
 pad(m,rest,axis,361,250,88,91,'pelvis')
 const r=(u,w,x=0)=>add(add([x,579,175],tilt(9),u),tilt(99),w)
 for(const u of [10,137]){
  m.rod(r(u,-24,-278),r(u,-24,278),24,107,'footrest')
  for(const s of both)m.rod(r(u,-24,277*s),r(u,-24,283*s),23,164)
 }
 for(const s of both)m.rod(r(10,-24,s*257),r(137,-24,s*257),16,112)
 tube(m,[at(263,90),at(445,83),at(520,115),r(42,-51),r(143,-51)],80,66,143)
 const pivot=x=>[x,0,622]
 beam(m,at(-145,365,-363),pivot(-363),71,73,136)
 m.rod(at(-145,360,-501),at(-145,360),31,132)
 m.rod(pivot(-499),pivot(-287),37,140)
 m.rod(pivot(-471),pivot(-379),114,99)
 m.rod(pivot(-381),pivot(-316),102,125)
 m.rod(pivot(-317),pivot(-298),72,139)
 m.rod(pivot(-298),pivot(-286),27,174)
 m.rod([-435,112,622],[-435,112,921],5,78)
 m.rod([-491,156,921],[-417,156,921],45,123)
 m.group='drive'
 const radius=lower?72:52,y=lower?-186.07613434969:-226,z=lower?456:494
 tube(m,[pivot(-371),p(-371,y*.47,z*.5),p(-371,y*.87,z*.92),p(-371,y,z)],53,73,147)
 m.rod(p(-403,y,z),p(248,y,z),29,135)
 m.rod(p(-251,y,z),p(239,y,z),radius,lower?84:109,'roller')
 for(const s of both){
  m.rod(p(s*231,y,z),p(s*252,y,z),radius+2,83)
  m.rod(p(s*251,y,z),p(s*259,y,z),23,168)
 }
 if(lower){
  m.rod(p(-362,0,0),p(-362,266,10),14,111)
  m.rod(p(-362,247,9),p(-362,278,10),17,189)
  m.rod(p(257,y,z),p(278,y,z),17,195)
 }else for(const a of arms){
  const {s,hand,rail}=a
  const w=(y,z)=>p(s*155,y,z)
  m.group='strap'
  m.rod(w(y,z),p(s*195,y,z),61,75)
  const top=add(hand,rail,109),end=add(hand,rail,-99)
  m.tube(spline([w(y,z),w(-183,572),w(-101,612),w(-37,625),w(18,624),w(84,606),w(158,526),top]),[23,8],96,X,.51)
  m.tube(spline([top,w(305,435),w(359,347),w(365,299),end]),[19,7],85,X,.43)
  grip(m,hand,rail)
 }
 m.audit={machine:v,selectorRiseMm:rise,roller:p(0,y,z),rollerRadius:radius,back:rest,lean}
 return m
}


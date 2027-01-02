import {add,sub,X,Y,Z,dot,mul,spline} from '../../renderer/geometry.mjs'
import {both,rotate} from '../../library/athlete.mjs'
import {beam,board,pad,tube,grip,tilt} from '../../studies/mg50/parts.mjs'
import {sleeve} from '../rows/wheel.mjs'
import {rig,axis,up,hip,pivot} from './pose.mjs'
export const dir=tilt(12.57),perp=tilt(102.57)
export const deckPoint=add(hip,axis,366)
export function station(t){
 const {m,a,pt,center,normal,rising,arms}=rig(t)
 const chest=m.meshes.filter(o=>o.group==='body').flatMap(o=>o.verts).filter(v=>dot(sub(v,deckPoint),dir)>-200)
 const delta=Math.min(...chest.map(v=>dot(sub(v,deckPoint),perp)))
 const C=add(deckPoint,perp,delta)
 const p=(u,v=0,x=0)=>add(add(add(C,dir,u),perp,v),X,x)
 m.group='base'
 const f=(y,z,x=-356)=>[x,y,z]
 m.tube(spline([[353,196,55],[353,695,55],[312,795,55],[234,820,55],[-262,820,55],[-339,792,55],[-356,710,55],[-356,-615,55]]),[44,43],124,Z,.47)
 for(const x of [-356,353])for(const y of x<0?[-615,173,688]:[196,688]){
  m.block([x,y,21],[95,91,42],72,7)
  m.rod([x-51,y,53],[x+51,y,53],9,175)
 }
 for(const s of both){
  const x=s*343
  beam(m,[x,261,53],[x,179,618],64,83,133)
  beam(m,[x,179,618],p(-179,-149,x),67,68,146)
  beam(m,[x,713,55],p(225,-143,x),68,75,137)
  beam(m,p(-213,-137,x),p(272,-137,x),75,81,151)
  for(const z of [321,422])m.rod([x-39,215,z],[x+39,215,z],13,183)
 }
 for(const u of [-177,225])m.tube([p(u,-133,-360),p(u,-133,360)],[35,38],149,perp,.4)
 beam(m,p(-211,-118),p(277,-118),337,70,126)
 pad(m,p(27,-45),dir,379,486,90,90,'pelvic-pad')
 m.rod([-355,273,158],[352,273,158],29,98)
 m.rod([-265,273,158],[265,273,158],67,86)
 beam(m,f(247,92),pivot,77,93,136)
 beam(m,f(-74,65),f(149,541),63,75,140)
 beam(m,f(-64,65),f(-192,841),71,73,125)
 beam(m,f(-192,841),pivot,72,86,125)
 m.rod(f(-17,1597,-313),f(-17,1597,-489),52,130)
 m.rod(f(-17,1597,-311),f(-17,1597,-303),26,180)
 m.group='grip'
 for(const s of both){
  const h=arms[s<0?0:1].hand
  m.tube(spline([p(246,-132,288*s),p(281,-52,292*s),[s*299,733,1126],[s*315,829,1288],[s*305,887,1365],[s*254,898,1371],[s*207,898,1371]]),17,109)
  grip(m,h,X)
 }
 m.rod([-48,898,1371],[48,898,1371],16,80)
 m.group='lever'
 const r=(y,z,x=-443)=>pt([x,y,z])
 const hinge=r(-468,1163)
 tube(m,[r(-17,1597),r(-403,1236),hinge,r(-457,1027),r(-393,569),r(-375,396)],80,102,161)
 m.rod(r(-17,1597,-488),r(-17,1597,-496),30,80)
 m.rod(r(-17,1597,-498),r(-17,1597,-505),15,178)
 const peg=add(hinge,X,-59)
 m.rod(add(hinge,X,31),peg,49,121)
 sleeve(m,peg,[-1,0,0],rotate(Y,a),361,1.52,'disc')
 const mount=add(center,normal,-108)
 const axle=x=>[x,mount[1],mount[2]]
 m.rod(axle(-458),axle(224),32,111)
 beam(m,r(-396,600),axle(-443),79,83,152)
 for(const x of [-181,201])beam(m,axle(x),add(axle(x),normal,79),41,229,125)
 m.rod(axle(210),axle(239),46,115)
 m.rod(axle(239),axle(248),19,171)
 board(m,{center,rising,normal,width:453,height:413},false)
 m.audit={machine:'MG40',pivot,plateDiameter:450,plateCenter:add(peg,X,-44),visualPlateKg:20,angle:a,support:C,center,normal,rising}
 return m
}


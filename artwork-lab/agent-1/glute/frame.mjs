import {add,sub,X,Y,Z,dot,mul,spline} from '../../renderer/geometry.mjs'
import {both,rotate} from '../../library/athlete.mjs'
import {beam,board,pad,tube,grip,tilt} from '../../studies/mg50/parts.mjs'
import {enclosure} from '../../studies/mnac/tower.mjs'
import {rig,axis,up,hip,pivot} from './pose.mjs'
export function station(t){
 const {m,a,pt,center,normal,rising,arms}=rig(t)
 const chest=m.meshes.filter(o=>o.group==='body').flatMap(o=>o.verts).filter(v=>dot(sub(v,hip),axis)>=150&&dot(sub(v,hip),axis)<=422)
 const delta=Math.min(...chest.map(v=>dot(sub(v,hip),up)))
 const C=add(add(hip,axis,290),up,delta)
 const p=(u,v=0,x=0)=>add(add(add(C,axis,u),up,v),X,x)
 const start=m.meshes.length
 enclosure(m,[-551,299,0],124*t)
 for(const q of m.meshes.slice(start))q.verts=q.verts.map(([x,y,z])=>[-1102-x,598-y,z])
 m.group='base'
 for(const x of [-354,292]){
  beam(m,[x,-643,65],[x,772,65],83,75,136)
  for(const y of [-606,724])m.block([x,y,21],[114,97,42],72,10)
 }
 for(const y of [-58,630])m.tube([[-550,y,81],[304,y,81]],[45,37],142,Z,.54)
 tube(m,[[-354,231,84],[-354,226,425],[-356,126,960],pivot],87,92,145)
 m.rod([-481,33,1390],[-303,33,1390],67,115)
 m.rod([-326,33,1390],[-309,33,1390],91,143)
 m.rod([-310,33,1390],[-301,33,1390],36,184)
 m.rod([-425,-29,1390],[-425,-29,573],5,78)
 m.rod([-470,12,573],[-406,12,573],45,114)
 const support=m.meshes.filter(o=>['leg','shin'].includes(o.group)).flatMap(o=>o.verts).filter(v=>v[0]<0&&v[1]>-200)
 const knee=Math.min(...support.map(v=>v[2]))
 m.rod([-354,15,knee-113],[0,15,knee-113],28,169)
 beam(m,[-264,14,68],[-264,15,knee-113],76,68,124)
 beam(m,[-132,-143,knee-91],[-132,182,knee-91],138,52,149)
 pad(m,[-132,18,knee-36],Y,207,356,72,91,'kneepad')
 m.rod([-132,81,knee-108],[-5,81,knee-108],13,171)
 m.rod([-35,81,knee-108],[-2,81,knee-108],21,97)
 tube(m,[[0,573,72],[0,573,502],[0,488,685],p(63,-198)],94,92,145)
 beam(m,p(-93,-134),p(134,-134),267,61,142)
 beam(m,p(63,-243),p(63,-108),81,84,175)
 pad(m,p(0,-53),axis,309,304,106,88,'hip-pad')
 m.rod(p(63,-212),p(63,-212,89),13,159)
 m.rod(p(63,-212,71),p(63,-212,98),21,98)
 for(const {hand,rail,s} of arms){
  const q=(y,z)=>[s*228,y,z]
  tube(m,[[0,577,547],[s*201,603,569],q(783,650),q(881,727),add(hand,rail,-146)],49,55,155)
  m.rod(add(hand,rail,-154),add(hand,rail,109),15,129)
  m.group='grip';grip(m,hand,rail);m.group='base'
 }
 m.group='lever'
 const r=(y,z,x=-342)=>pt([x,y,z])
 const mount=add(center,normal,-158)
 const ax=x=>[x,mount[1],mount[2]]
 tube(m,[r(33,1390),r(-164,1135),r(-375,694),ax(-342)],64,81,161)
 m.rod(ax(-380),ax(217),24,137)
 m.rod(ax(-373),ax(-303),56,101)
 m.rod(ax(204),ax(226),37,115)
 m.rod(ax(226),ax(230),22,190)
 for(const x of [38,198])beam(m,ax(x),add(ax(x),normal,133),34,173,124)
 board(m,{center,rising,normal,width:222,height:375},false)
 m.audit={machine:'MN4P',pivot,angle:a,support:C,center,normal,rising,knee,selectorRiseMm:124*t}
 return m
}

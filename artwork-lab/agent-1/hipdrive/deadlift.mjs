import {Model,add,X,Y,Z,mul,rad,spline} from '../../renderer/geometry.mjs'
import {avatar,both,rotate} from '../../library/athlete.mjs'
import {tilt,beam,tube} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {sleeve} from '../rows/wheel.mjs'
import {deadlift,pivot,low,high} from './pose.mjs'
export function station(t){
 const {a,pt,body,arms}=deadlift(t),m=new Model()
 const centres=[]
 m.group='base'
 m.block([0,-1145,54],[1145,103,84],107,14)
 m.block([0,-430,46],[701,94,77],126,9)
 m.block([0,-1146,111],[566,116,69],137,10)
 for(const s of both){
  const p=(x,y,z)=>[x*s,y,z],q=(...v)=>pt(p(...v)),out=mul(X,s)
  for(const [x,y] of [[359,-104],[359,-1130],[583,-785]]){
   m.block(p(x,y,22),[98,118,44],69,6)
   m.block(p(x,y,58),[85,110,73],102,9)
   m.rod(p(x-12,y+54,48),p(x-12,y+60,48),8,189)
  }
  beam(m,p(359,-1176,64),p(359,-97,64),80,72,109)
  tube(m,[p(583,-785,65),p(583,-1102,65),p(558,-1173,65),p(505,-1197,65),p(340,-1197,65)],80,74,114)
  tube(m,[p(225,-1141,91),p(225,-1050,296),p(225,-1108,511),p(225,-1185,649)],89,119,124)
  beam(m,p(221,-1146,95),p(221,-1185,650),74,84,119)
  beam(m,p(359,-203,83),p(359,-203,215),79,74,130)
  m.block(p(359,-203,222),[79,107,30],63,6)
  m.rod(p(224,-1066,353),p(405,-1066,353),45,117)
  sleeve(m,p(396,-1066,353),out,Y,265,1.58,'storage')
  m.rod(p(369,-341,61),p(566,-341,61),13,195)
  m.group='yoke'
  m.rod(p(0,-1185,649),p(287,-1185,649),48,112)
  m.rod(p(267,-1185,649),p(290,-1185,649),39,67)
  m.rod(p(289,-1185,649),p(293,-1185,649),19,173)
  m.tube(spline([q(196,-1185,649),q(263,-963,538),q(319,-732,457),q(358,-493,334),q(359,-377,293),q(359,-186,289)]),[38,52],159,X,.35)
  if(s>0)m.tube([q(0,-1168,638),q(0,-967,543),q(0,-798,487)],[236,39],158,X,.32)
  if(s>0)m.tube([q(0,-847,507),q(0,-793,488)],[302,41],153,X,.42)
  m.rod(q(0,-485,325),q(351,-485,325),21,86)
  m.rod(q(0,-485,325),q(248,-485,325),44,77)
  m.rod(q(351,-202,288),q(415,-202,288),43,86)
  const peg=q(412,-202,288)
  sleeve(m,peg,out,rotate(Y,-a),410,s*1.57,'disc')
  centres.push(add(peg,out,44))
  m.rod(q(361,-648,411),q(462,-648,411),14,170)
  m.rod(q(452,-648,411),q(465,-648,411),19,111)
  m.group='handle'
  const joint=q(323,-197,290)
  m.rod(q(290,-197,290),q(359,-197,290),27,99)
  for(const [ref,pitch] of [[low,-14],[[221,high[1],high[2]],0]]){
   const centre=q(...ref),axis=tilt(a+pitch)
   const head=add(centre,axis,-130)
   m.tube([joint,head,add(centre,axis,-90)],23,88)
   m.rod(add(centre,axis,-101),add(centre,axis,123),16,178,ref===low?'grip':'highGrip')
   for(const end of [-99,117])m.rod(add(centre,axis,end),add(centre,axis,end+6),17,113)
   m.rod(add(joint,out,-28),add(joint,out,-32),13,182)
  }
  m.group='base'
 }
 avatar(m,body,arms,t,{head:-body.lean*.38})
 shoes(m,m.pose)
 m.audit={machine:'MG87',pivot,leverAngleDeg:a,plateCenters:centres,plateDiameter:450,visualPlateKg:20,handle:'lower'}
 return m
}


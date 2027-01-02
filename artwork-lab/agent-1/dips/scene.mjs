// Forward-facing Pure Strength MG55. Millimetres.
import assert from 'node:assert/strict'
import {Model,add,sub,dot,cross,len,mul,unit,rad,mix,spline,X,Y,Z} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {both,forward,rotate,checkBody,dist} from '../../library/athlete.mjs'
import {close,rnd,beam,pad} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {sleeve} from '../rows/wheel.mjs'
export const variants=['mg55']
export const views={full:{yaw:65,elevation:32},detail:{yaw:28,elevation:61,groups:['body','arm','hand','bar','link']}}
export const detailTime=()=>.52
const seat=445,hip=[0,0,seat+107.28],lean=19
const feet=both.map(s=>({sole:[s*210,420,0],normal:Z,toe:unit([s*.14,1,0]),kneePole:[s*225,415,545]}))
function mechanism(s,t){
 const a=24.2*t
 const pivot=[s*317,715,827]
 const p=(x,y,z)=>add(pivot,rotate([s*(x-317),y-715,z-827],-a))
 const rail=rotate(unit([-s*.04,1,-.10]),-a)
 const hand=p(306,-56,745)
 const load=p(317,1090,363)
 const grip={hand,rail,palm:-s,pole:[s*342,-445,924],wristLimit:23}
 return {s,p,a,pivot,grip,hand,load,rail}
}
export function assembly(v,t){
 const levers=both.map(s=>mechanism(s,t))
 const pose=solveSeated({hip,lean,feet,hands:levers.map(o=>o.grip),reach:2,drop:-18+35*t,t})
 return {levers,pose}
}
export function scene(v,t){
 const {levers,pose}=assembly(v,t)
 const m=new Model()
 frame(m)
 for(const l of levers)lever(m,l)
 drawSeated(m,pose)
 shoes(m,pose)
 m.audit={degrees:levers[0].a,contacts:pose.arms.map(a=>a.hand),pivots:levers.map(o=>o.pivot),movingHorns:levers.map(o=>add(o.load,X,o.s*90)),plateDiameter:450,flexion:pose.arms.map(a=>a.flex),wristBend:pose.arms.map(a=>a.bend)}
 return m
}
const seatTop=443.29642,rollerR=62.03748
function frame(m){
 m.group='base'
 const bow=(ps,w,h,c=139)=>m.tube(spline(ps),[w/2,h/2],c,X,.37)
 beam(m,[0,160,52],[0,1265,52],87,82,147)
 beam(m,[-586,754,53],[586,754,53],84,78,149)
 beam(m,[-420,1277,53],[420,1277,53],84,78,149)
 for(const s of both){
  const at=(x,y,z)=>[x*s,y,z],out=mul(X,s)
  bow([at(582,640,53),at(582,1110,53),at(568,1199,53),at(507,1263,53),at(411,1277,53)],74,80)
  for(const [x,y] of [[582,660],[449,1274]]){
    m.block(at(x,y,26),[81,79,52],80,7)
    m.rod(at(x+40,y,42),at(x+44,y,42),9,185)
  }
  m.group='frame'
  bow([at(317,1114,76),at(317,1114,218),at(317,1044,295),at(317,885,429)],77,70)
  bow([at(317,756,68),at(317,756,321),at(317,744,423),at(317,715,827)],81,77)
  beam(m,at(317,748,446),at(317,884,427),70,64,125)
  m.rod(at(259,715,827),at(375,715,827),59,78)
  m.rod(at(256,715,827),at(382,715,827),27,188)
  m.rod(at(379,715,827),at(387,715,827),11,77)
  m.group='storage'
  m.rod(at(317,753,478),at(464,753,478),29,118)
  sleeve(m,at(461,753,478),out,Y,220,0,'fixed')
  m.group='base'
 }
 beam(m,[0,160,62],[0,160,405],76,78,112)
 m.block([0,160,45],[93,96,90],91,10)
 beam(m,[0,164,338],[0,-180,338],101,68,100)
 m.group='seat'
 m.block([0,-19,seatTop-46],[342,383,92],99,19,.4)
 m.group='frame'
 m.block([0,161,437],[84,82,196],101,9)
 for(let i=0;i<5;i++)m.block([0,125,432+i*20],[85,23,11],142,4)
 beam(m,[0,732,466],[0,732,590],67,63,131)
 beam(m,[0,173,375],[0,278,660],53,52,134)
 beam(m,[-317,734,567],[317,734,567],52,51,133)
 bow([[0,732,567],[0,635,567],[0,483,687],[0,409,699],[0,277,699],[0,277,660]],57,56,126)
 m.group='roller'
 m.rod([-244,278,662],[244,278,662],18,147)
 for(const s of both){
  const pt=x=>[s*x,278,662]
  m.rod(pt(38),pt(230),rollerR,91,'roller')
  m.rod(pt(229),pt(236),58,74)
  m.rod(pt(236),pt(240),23,130)
  m.rod(pt(240),pt(246),13,192)
 }
}
function lever(m,{s,p,hand,rail,pivot,load,a}){
 m.group='lever'
 const out=mul(X,s),point=d=>add(hand,rail,d)
 const near=p(317,272,795)
 m.tube([near,pivot,load],[43,54],175,out,.42)
 for(const c of [near,load])m.rod(add(c,out,-42),add(c,out,50),49,157)
 m.group='load'
 sleeve(m,add(load,out,46),out,rotate(Y,-a),270,0,'loaded')
 m.group='link'
 m.tube(spline([near,p(415,272,795),p(459,234,795),p(460,147,795),p(460,-102,779),p(440,-159,769),p(380,-171,765),point(-110)]),16,101)
 m.group='bar'
 m.rod(point(-110),point(118),16.5,194,'grip')
 m.rod(point(-118),point(-98),18,73)
 m.rod(point(110),point(119),17,84)
}
function verify(m){
 checkBody(m)
 const group=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
 const centroid=a=>a.reduce((p,q)=>add(p,q,1/a.length),[0,0,0])
 const fingers=m.meshes.filter(o=>o.tag==='finger')
 close(Math.min(...group('shorts').map(p=>p[2])),seatTop)
 close(Math.max(...group('seat').map(p=>p[2])),seatTop)
 for(const [i,s] of both.entries()){
  const hand=m.pose.arms[i].hand
  const grip=m.meshes.find(o=>o.tag==='grip'&&o.verts[0][0]*s>0)
  const a=centroid(grip.verts.slice(0,24)),b=centroid(grip.verts.slice(-24))
  const rail=unit(sub(b,a))
  close(len(cross(sub(hand,a),rail)),0)
  assert(dot(sub(hand,a),sub(hand,b))<0)
  for(const finger of fingers.slice(i*5,i*5+5)){
   const r=Math.min(...finger.verts.map(p=>len(cross(sub(p,a),rail))))
   assert(r>10&&r<17.5)
  }
  const leg=group('leg').filter(p=>s*p[0]>=38&&s*p[0]<=230)
  close(Math.min(...leg.map(p=>Math.hypot(p[1]-278,p[2]-662))),rollerR)
  close(Math.min(...group('shin').filter(p=>p[0]*s>0).map(p=>p[2])),0)
  for(const [layer,c] of [['load',m.audit.movingHorns[i]],['storage',[s*505,753,478]]]){
    const pts=group(layer).filter(p=>p[0]*s>0)
    close(Math.max(...pts.map(p=>len(cross(sub(p,c),X)))),225)
    assert(Math.min(...pts.map(p=>p[2]))>85)
  }
 }
}
export function validate(){
 const first=assembly('mg55',0)
 let prev,maxStep=0,maxWrist=0
 for(let i=0;i<=100;i++){
   const {pose,levers}=assembly('mg55',i/100)
   for(const [j,l] of levers.entries()){
     const a=pose.arms[j],b=first.levers[j]
     close(dist(l.hand,l.pivot),dist(b.hand,b.pivot))
     close(dist(l.load,l.pivot),dist(b.load,b.pivot))
     close(dist(l.hand,l.load),dist(b.hand,b.load))
     close(dist(l.hand,a.hand),0)
     maxWrist=Math.max(maxWrist,a.bend)
     if(prev){
      assert(l.hand[2]<prev.levers[j].hand[2]&&l.load[2]>prev.levers[j].load[2])
      assert(a.flex<prev.pose.arms[j].flex)
      maxStep=Math.max(maxStep,dist(a.elbow,prev.pose.arms[j].elbow))
     }
   }
   prev={pose,levers}
 }
 assert(maxStep<18&&maxWrist<28)
 const fixed=m=>m.meshes.filter(o=>['frame','base','roller','storage','seat'].includes(o.group))
 const ref=fixed(scene('mg55',0))
 for(const t of [0,.25,.5,.52,.75,1]){
   const m=scene('mg55',t)
   assert.deepEqual(fixed(m),ref)
   verify(m)
 }
 return {mg55:{samples:101,meshChecks:6,maxWrist:rnd(maxWrist),maxStep:rnd(maxStep),elbowStart:rnd(first.pose.arms[1].flex),elbowEnd:rnd(prev.pose.arms[1].flex),
  handDrop:rnd(first.levers[1].hand[2]-prev.levers[1].hand[2]),loadRise:rnd(prev.levers[1].load[2]-first.levers[1].load[2])}}
}






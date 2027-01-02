// PG12 chest-supported station only. This is not a landmine.
import assert from 'node:assert/strict'
import {Model,add,sub,dot,cross,len,mul,unit,rad,mix,spline,X,Y,Z} from '../../renderer/geometry.mjs'
import {both,forward,rotate,stance,reachTo,avatar,checkBody,dist} from '../../library/athlete.mjs'
import {close,rnd,beam,pad} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {sleeve} from '../rows/wheel.mjs'
export const variants=['row','rowWide','kelso','kelsoWide']
export const views={full:{yaw:65,elevation:32},detail:{yaw:28,elevation:61,groups:['forearm','hand','bar','link']}}
export const detailTime=()=>.31
const hip=[0,430,865],lean=50,along=rotate(Z,lean),normal=rotate(Y,lean),toe=forward(22),footN=forward(112),pivot=[0,55,235]
const body=t=>stance({hip,lean,foot:s=>({sole:[s*224,0,162],toe,normal:footN,kneePole:[s*238,590,440]}),reach:18-38*t,drop:20-43*t})
function mechanism(a){
 const rail=forward(a),up=forward(90+a)
 const p=(x,y,z)=>add(add(add(pivot,X,x),rail,y),up,z)
 return {a,rail,up,p}
}
export function assembly(v,t){
 const kelso=v.startsWith('kelso'),x=v.endsWith('Wide')?344:268
 const b=body(t)
 const distance=a=>dist(b.S(1),mechanism(a).p(x,818,328))
 let angle=18*t
 if(kelso){
   let lo=0,hi=8
   const target=dist(body(0).S(1),mechanism(0).p(x,818,328))
   for(let i=0;i<42;i++){
     const mid=(lo+hi)/2
     if(distance(mid)>target)lo=mid
     else hi=mid
   }
   angle=(lo+hi)/2
 }
 const mech=mechanism(angle)
 const arms=both.map(s=>reachTo(b,s,mech.p(s*x,818,328),X,1,[s*(x+158),350,1260],18))
 return {b,arms,mech}
}
export function scene(v,t){
 const {b,arms,mech}=assembly(v,t)
 const m=new Model()
 frame(m)
 lever(m,mech)
 avatar(m,b,arms,t,{head:-8})
 shoes(m,m.pose)
 m.audit={degrees:mech.a,hand:arms.map(a=>a.hand),pivot,centre:mech.p(0,1324,0),plateDiameter:450,flexion:arms.map(a=>a.flex),wristBend:arms.map(a=>a.bend)}
 return m
}
const padCenter=add(add(hip,along,350),normal,183.106)
// The torso conceals the far contact in this steeply inclined position.
// Isolate the actual forearms, hands and bar assembly at the same camera.
export function contact(v,t){
 const m=scene(v,t)
 for(const [k,pts] of [['meshes','verts'],['lines','path']]){
   for(const o of m[k])if(o.group==='arm'&&Math.max(...o[pts].map(p=>p[2]))<m.pose.arms[0].elbow[2]+40)o.group='forearm'
   for(const o of m[k])if(views.detail.groups.includes(o.group))o[pts]=o[pts].map(p=>rotate(p,-67))
 }
 return m
}
function frame(m){
 m.group='base'
 const trace=ps=>m.tube(spline(ps),[31,24],143,X,.32)
 beam(m,[-376,-84,47],[376,-84,47],66,58,140)
 beam(m,[-376,1134,47],[376,1134,47],70,60,145)
 beam(m,[-376,905,47],[376,905,47],70,52,157)
 for(const s of both){
   const at=(x,y,z)=>[x*s,y,z],out=mul(X,s)
   trace([at(171,-84,47),at(171,543,47),at(178,621,47),at(218,664,47),at(348,695,47),at(372,747,47),at(376,1258,47)])
   for(const y of [-84,1225]){
     m.block(at(376,y,31),[75,94,62],68,8)
     m.rod(at(414,y,29),at(418,y,29),10,196)
   }
   trace([at(376,1134,69),at(376,1134,386),at(356,1115,470),at(313,1089,530),at(39,862,912)])
   for(const z of [339,399])m.rod(at(400,1134,z),at(409,1134,z),11,195)
   const surface=(x,d,h)=>add(add([s*224+x,0,162],toe,d),footN,h)
   beam(m,at(224,-84,65),surface(0,22,-33),49,63,107)
   m.group='step'
   pad(m,surface(0,53,-16),toe,330,350,32,104)
   for(let i=-3;i<=3;i++)m.rod(surface(-137,i*43+48,-2),surface(137,i*43+48,-2),3,145)
   for(const x of [-145,145])for(const d of [-88,193])m.rod(surface(x,d,-2),surface(x,d,2),6,187)
   m.group='base'
   beam(m,at(68,-84,69),at(68,55,235),38,56,131)
   m.rod(at(48,55,235),at(96,55,235),42,85)
   m.rod(at(96,55,235),at(104,55,235),22,199)
 }
 m.group='frame'
 const apex=add(padCenter,normal,80)
 beam(m,[0,-85,63],[0,-85,330],82,71,142)
 beam(m,[0,-85,315],apex,82,73,145)
 beam(m,[0,905,62],[0,905,189],75,60,122)
 m.block([0,905,189],[81,76,22],71,5)
 beam(m,apex,[0,862,912],88,76,151)
 pad(m,add(padCenter,normal,64),along,209,279,24,71)
 m.group='pad'
 pad(m,padCenter,along,258,312,110,99)
}
function lever(m,{p,rail,up}){
 m.group='lever'
 m.rod(p(-105,0,0),p(105,0,0),22,184)
 m.rod(p(0,0,0),p(0,1282,0),35,110)
 for(const d of [135,774,875,1156])m.rod(p(0,d,0),p(0,d+13,0),36,79)
 m.group='load'
 sleeve(m,p(0,1280,0),rail,up,345,0,'disc')
 m.group='link'
 m.rod(p(-31,818,0),p(31,818,0),35,93,'collar')
 for(const s of both){
   const a=(x,y,z)=>p(x*s,y,z)
   m.tube(spline([a(0,818,0),a(109,818,0),a(144,818,14),a(158,818,48),a(158,818,370)]),22,82)
   m.rod(a(158,818,366),a(158,818,377),24,127)
   m.rod(a(160,818,328),a(196,818,328),21,89)
   m.group='bar'
   m.rod(a(187,818,328),a(422,818,328),16.5,184,'grip')
   m.rod(a(412,818,328),a(426,818,328),18,93)
   m.rod(a(199,818,328),a(315,704,328),16,174,'secondary')
   m.rod(a(308,711,328),a(318,701,328),17,81)
   m.group='link'
 }
}
function verify(m,mech){
 checkBody(m)
 const pts=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
 const skin=pts('body').filter(p=>Math.abs(p[0])<123&&Math.abs(dot(sub(p,padCenter),along))<150)
 close(Math.max(...skin.map(p=>dot(sub(p,padCenter),normal))),-55,.01)
 close(Math.min(...pts('pad').map(p=>dot(sub(p,padCenter),normal))),-55)
 const disc=pts('load')
 close(Math.max(...disc.map(p=>len(cross(sub(p,m.audit.centre),mech.rail)))),225)
 assert(Math.min(...disc.map(p=>p[2]))>=9)
 const fingers=m.meshes.filter(o=>o.tag==='finger')
 const centroid=pts=>pts.reduce((a,p)=>add(a,p,1/pts.length),[0,0,0])
 for(const [i,s] of both.entries()){
   const sole=m.pose.legs[i].sole
   const feet=pts('shin').filter(p=>s*p[0]>0)
   close(Math.min(...feet.map(p=>dot(footN,sub(p,sole)))),0)
   const contacts=feet.filter(p=>Math.abs(dot(footN,sub(p,sole)))<.001).map(p=>dot(toe,sub(p,sole)))
   assert(Math.min(...contacts)<-50&&Math.max(...contacts)>170)
   const grip=m.meshes.find(o=>o.tag==='grip'&&o.verts[0][0]*s>0)
   const b=centroid(grip.verts.slice(0,24)),c=centroid(grip.verts.slice(-24)),hand=m.pose.arms[i].hand
   const axis=unit(sub(c,b))
   close(len(cross(sub(hand,b),axis)),0)
   assert(dot(sub(hand,b),sub(hand,c))<0)
   for(const finger of fingers.slice(i*5,i*5+5)){
    const r=Math.min(...finger.verts.map(p=>len(cross(sub(p,b),axis))))
    assert(r>10&&r<17.5)
   }
 }
}
export function validate(){
 const result={}
 for(const v of variants){
  const first=assembly(v,0),begin=scene(v,0)
  let prev,maxStep=0,maxWrist=0
  for(let i=0;i<=100;i++){
   const {arms,mech}=assembly(v,i/100)
   const a=arms[1]
   close(dist(pivot,a.hand),dist(pivot,first.arms[1].hand))
   close(dist(a.hand,mech.p(0,1324,0)),dist(first.arms[1].hand,begin.audit.centre))
   close(a.flex,arms[0].flex)
   if(v.startsWith('kelso'))close(a.flex,first.arms[1].flex,.06)
   maxWrist=Math.max(maxWrist,a.bend)
   if(prev){
    maxStep=Math.max(maxStep,dist(a.elbow,prev.elbow))
    assert(a.hand[2]>prev.hand[2])
   }
   prev=a
  }
  assert(maxStep<25&&maxWrist<20)
  const frame=m=>m.meshes.filter(o=>['base','frame','step','pad'].includes(o.group))
  for(const t of [0,.25,.31,.5,.75,1]){
   const m=scene(v,t)
   assert.deepEqual(frame(m),frame(begin))
   verify(m,assembly(v,t).mech)
  }
  result[v]={samples:101,meshChecks:6,maxStep:rnd(maxStep),maxWrist:rnd(maxWrist),elbowStart:rnd(first.arms[1].flex),elbowFinish:rnd(prev.flex),handRise:rnd(prev.hand[2]-first.arms[1].hand[2]),span:prev.hand[0]*2}
 }
 return result
}


// Pure Strength Row MG30. Geometry reconstructed from the planning envelope,
// grip endpoints and side silhouette. Neutral and overhand are physical bars.
// The labels are local studies only, not saved grip or width mappings.
import assert from 'node:assert/strict'
import {X,Y,Z,rad,Model,add,sub,dot,mul,cross,unit,mix,len,spline} from '../../renderer/geometry.mjs'
import {drawSeated} from '../../character/articulated.mjs'
import {sides,close,dist,beam,pad,rnd} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {sleeve} from '../rows/wheel.mjs'
import {seatZ,lean,back,padN,padU,deckU,deckN,footDeck,brace,support,assembly,fitWrap} from './pose.mjs'
export {views} from '../rows/camera.mjs'
export const variants=['neutral','overhand']
export const detailTime=()=>.38
const arc=(m,path,r,c,axis=X)=>m.tube(spline(path),r,c,axis,.45)
function bolt(m,at,axis,r){
 m.rod(add(at,axis,-8),add(at,axis,3),r*1.38,74)
 m.rod(add(at,axis,3),add(at,axis,7),r,193)
 m.rod(add(at,axis,7),add(at,axis,9),r*.42,92)
}
function chassis(m){
 m.group='base'
 m.tube([[-530,102,60],[530,102,60]],[40,31],135,Z,.32)
 m.block([0,105,87],[157,69,21],98,5)
 for(const s of sides){
  const pt=(x,y,z)=>[x*s,y,z],out=mul(X,s)
  const base=[[569,-187,65],[569,515,65],[557,689,65],[490,738,65],[344,730,65],[286,790,65],[272,1074,65],[245,1167,65],[168,1191,65],[0,1191,65]]
  arc(m,base.map(q=>pt(...q)),[39,25],139,Z)
  for(const [x,y] of [[569,-153],[252,1110]]){
   m.block(pt(x,y,20),[64,83,40],70,7)
   m.block(pt(x,y,48),[56,38,45],86,9)
   bolt(m,pt(x+28,y,57),out,8)
  }
  const cheek=[[460,102,84],[434,175,280],[399,263,415],[373,364,489],[350,465,494],[336,576,446],[312,748,319],[286,856,245],[245,1086,83]]
  arc(m,cheek.map(q=>pt(...q)),[37,42],140,X)
  const axis=unit([s,.194,0])
  const p=pt(328,634,550)
  m.rod(add(p,axis,-90),add(p,axis,89),26,164,'bearing')
  for(const side of [-1,1]){
    const b=add(p,axis,side*76)
    beam(m,b,add(b,[0,15,-140]),21,76,108)
    m.rod(add(b,axis,-10),add(b,axis,10),38,108)
  }
  bolt(m,add(p,axis,90),axis,19)
  bolt(m,add(p,[s*93,24,-95]),axis,10)
  const origin=pt(451,256,316)
  m.group='storage'
  sleeve(m,origin,out,Y,193,0,'fixed')
  m.group='base'
  m.block(pt(124,580,207),[51,175,43],124,8)
 }
 beam(m,[0,102,76],[0,252,649],82,71,146)
 beam(m,[0,236,520],[0,370,1225],71,68,180)
 m.block([0,213,534],[110,105,198],85,13)
 for(let i=0;i<5;i++)m.block([0,162,537+i*20],[95,12,8],126,3)
 m.rod([-72,226,526],[73,226,526],17,200)
 m.block([0,1,seatZ-100],[266,301,43],92,11)
 beam(m,[0,-147,seatZ-109],[0,233,seatZ-113],106,60,130)
 m.block([0,1,seatZ-44],[316,357,88],100,22,.48)
 m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>[x*(1-.3*Math.max(0,y/180)),y,z-Math.max(0,y-24)*.22])
 m.group='frame'
 arc(m,[[0,356,1228],[0,471,1228],[0,568,1206],[0,629,1151],[0,655,1030],[0,703,683],[0,748,321],[0,838,175],[0,1074,65]],[40,30],138,X)
 m.tube([[-322,638,233],[322,638,233]],[35,31],114,Z,.4)
 m.tube([[-288,730,274],[288,730,274]],[36,25],112,Y,.5)
 beam(m,[0,788,120],[0,1192,65],118,48,142)
 for(const s of sides) {
  const x=s*129,at=(y,z=0)=>add(add(add(footDeck,X,x),deckU,y),deckN,z)
  pad(m,at(0,-12),deckU,230,226,24,164)
  for(let i=-3;i<=3;i++)m.rod(add(at(i*26,-3),X,-91),add(at(i*26,-3),X,91),3,112)
 }
 m.group='pad'
 pad(m,add(back,padN,53),padU,162,276,36,82)
 pad(m,back,padU,202,307,78,101)
 m.group='brace'
 m.tube(spline([[0,655,1038],[0,628,1027],support[1],mix(...support,.88)]),13,110)
 m.rod(...support,16.5,62,'brace')
 m.rod(support[0],mix(...support,.039),19,144)
}
function lever(m,a){
 const {s,point:p,rotate,bar,pivot,axis,load,horn}=a
 const out=mul(axis,s),boss=(at,r,w,tone)=>m.rod(add(at,out,-w),add(at,out,w),r,tone)
 const crown=p(280,870,1062)
 m.group='lever'
 m.tube([load,pivot],[53,44],176,out,.38)
 m.tube([pivot,crown],[62,43],185,out,.38)
 boss(pivot,52,65,161)
 boss(crown,37,66,182)
 boss(load,35,64,151)
 m.group='load'
 sleeve(m,add(load,horn,56),horn,rotate(Y),237,0,'loaded')
 m.group='link'
 m.tube(spline([crown,p(157,849,1062),p(125,853,1065),bar.neutral[0]]),14,77)
 m.tube(spline([crown,p(398,886,1063),p(430,912,1081),p(433,964,1133),p(413,988,1151),bar.overhand[1]]),14,77)
 m.group='bar'
 for(const [k,[b,c]] of Object.entries(bar)){
  m.rod(b,c,16.5,182,k)
  m.rod(b,mix(b,c,.04),17,77)
  m.rod(mix(b,c,.96),c,17,85)
 }
}
export function scene(key,t) {
 const m=new Model(),{pose,arms}=assembly(key,t)
 chassis(m)
 for(const a of arms)lever(m,a)
 drawSeated(m,pose)
 fitWrap(m,pose)
 m.group='shin';shoes(m,pose)
 m.audit={degrees:rnd(arms[1].a/rad),hand:pose.arms[1].hand,braced:brace.hand,parked:arms[0].load,
  load:arms[1].load,rail:arms[1].contact.rail,plateDiameter:450,elbowFlex:rnd(pose.arms[1].flex),wristBend:rnd(pose.arms[1].bend)}
 return m
}
const centroid=a=>a.reduce((p,q)=>add(p,q,1/a.length),[0,0,0])
function meshCheck(m,key){
 const surfaces=group=>m.meshes.filter(o=>o.group===group).flatMap(o=>o.verts)
 const chest=surfaces('body').filter(q=>Math.abs(dot(sub(q,back),padU))<134&&Math.abs(q[0])<94)
 const gap=Math.min(...chest.map(q=>dot(sub(back,q),padN)))-39
 close(gap,0,1)
 close(Math.min(...surfaces('shorts').map(p=>p[2])),seatZ)
 const shoes=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
 assert.equal(shoes.length,2)
 for(const sole of shoes){
   // The actual step is shorter than the shoe. Check the supported heel
   // and ball separately and reject any penetration, including the toe.
   const pts=sole.verts.filter(p=>Math.abs(dot(sub(p,footDeck),deckN))<.001&&Math.abs(dot(sub(p,footDeck),deckU))<110&&Math.abs(Math.abs(p[0])-129)<115)
   const along=pts.map(p=>dot(sub(p,footDeck),deckU))
   assert(pts.length>=5&&Math.min(...along)<-90&&Math.max(...along)>90)
   close(Math.min(...sole.verts.map(p=>dot(sub(p,footDeck),deckN))),0)
 }
 const fingers=m.meshes.filter(o=>o.tag==='finger')
 assert.equal(fingers.length,10)
 for(const [j,arm] of m.pose.arms.entries()){
   const grip=m.meshes.find(o=>o.tag===(j?key:'brace')&&(!j||o.verts[0][0]>0))
   const b=centroid(grip.verts.slice(0,24)),c=centroid(grip.verts.slice(-24))
   const axis=unit(sub(c,b))
   close(len(cross(sub(arm.hand,b),axis)),0)
   assert(dot(sub(arm.hand,b),sub(arm.hand,c))<0)
   for(const f of fingers.slice(j*5,j*5+5)){
     const near=Math.min(...f.verts.map(p=>len(cross(sub(p,b),axis))))
     assert(near>9&&near<17.5,'finger radius '+near)
   }
 }
 return rnd(gap)
}
export function validate(){
 const results={}
 for(const v of variants){
  const start=assembly(v,0),[park,first]=start.arms
  let prev,travel,rise,maxWrist=0,maxFlex=0,maxStep=0
  for(let i=0;i<=100;i++){
   const {pose,arms:[rest,active]}=assembly(v,i/100),[free,work]=pose.arms
   close(dist(free.hand,brace.hand),0);close(dist(work.hand,active.contact.hand),0)
   close(dist(rest.load,park.load),0)
   close(dist(active.load,active.pivot),dist(first.load,first.pivot))
   close(dist(work.hand,active.pivot),dist(first.contact.hand,first.pivot))
   close(dist(active.load,work.hand),dist(first.load,first.contact.hand))
   for(const a of pose.arms){
    close(dist(a.S,a.elbow),322);close(dist(a.elbow,a.wrist),267);close(dist(a.wrist,a.hand),67)
    assert(a.bend<=22&&a.flex<146&&a.flex>10)
   }
   for(const a of pose.legs){close(dist(a.hip,a.knee),434);close(dist(a.knee,a.ankle),435)}
   maxWrist=Math.max(maxWrist,work.bend);maxFlex=Math.max(maxFlex,work.flex)
   if(prev){
    assert(work.hand[1]<prev.hand[1]&&active.load[2]>prev.load[2])
    maxStep=Math.max(maxStep,dist(work.elbow,prev.elbow))
   }
   prev={hand:work.hand,load:active.load,elbow:work.elbow}
   travel=first.contact.hand[1]-work.hand[1];rise=active.load[2]-first.load[2]
  }
  assert(maxStep<22,'Elbow step '+maxStep)
  const fixed=m=>m.meshes.filter(o=>['frame','pad','base','storage','brace'].includes(o.group)||(['lever','link','load','bar'].includes(o.group)&&o.verts[0][0]<0))
  const home=scene(v,0)
  const gaps=[0,.25,detailTime(),.5,.75,1].map(t=>{
   const m=scene(v,t);assert.deepEqual(fixed(m),fixed(home))
   assert.deepEqual(m.pose.arms[0],home.pose.arms[0])
   return meshCheck(m,v)
  })
  results[v]={samples:101,meshChecks:gaps.length,travel:rnd(travel),rise:rnd(rise),maxWrist:rnd(maxWrist),maxFlex:rnd(maxFlex),maxStep:rnd(maxStep),padGap:gaps[0]}
 }
 return results
}

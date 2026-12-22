import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,unit,ortho,dot,mix,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,arc,blend,swing,reachTo,rotate,dist} from './athlete.mjs'
import {looseHand} from '../studies/treadmill/runner.mjs'
import {checkIron} from './iron.mjs'

const moves=[
 ['sled push','push',59,15],['sled sprint','sprint',116,16],
 ['sled drag','drag',129,18],['sled drag harness','belt',65,15],
 ['bear crawl sled drags','crawl',67,22],['sled overhead backward walk','walk',129,13],
 ['sled row','row',123,19],['sled reverse flye','fly',139,25],
 ['sled overhead triceps extension','extend',55,16]
]
export const entries=moves.map(([id,mode,yaw,elevation])=>({id,mode,view:{yaw,elevation,pad:1.074}}))
function sled(m,y,sign,upright,plates){
 // All lengths are in mm. The near eye and both push posts ride on one chassis.
 const p=(x,d,h)=>[x,y+sign*d,h]
 m.group='support'
 for(const s of both){
   const q=(d,z)=>p(s*253,d,z)
   m.tube([q(0,89),q(70,13),q(946,13),q(1016,89)],[51,12],95,X,.28)
   m.block(q(508,57),[76,857,64],122,10)
   for(const d of [112,904]){
     m.rod(q(d,65),q(d,130),34,101)
     m.rod(q(d,130),q(d,131),25,49)
   }
   for(const d of [162,213,268,741,796,849])m.rod(p(s*290,d,59),p(s*295,d,59),9,61)
   if(upright){
     m.rod(q(112,92),q(112,1004),19,81,'post')
     m.rod(q(112,987),q(112,1004),20,60)
   }
 }
 m.block(p(0,508,76),[494,665,25],126,9)
 m.block(p(0,185,69),[472,60,55],111,6)
 m.tube(spline([p(-52,184,80),p(-40,124,80),p(0,110,80),p(40,124,80),p(52,184,80)]),10,172)
 m.rod(p(0,508,84),p(0,508,620),25,112)
 m.rod(p(0,508,620),p(0,508,622),17,52)
 for(let i=0;i<plates;i++){
   const h=89+58*i
   const disc=(z,r,col,tag)=>m.rod(p(0,508,h+z),p(0,508,h+z+2),r,col,tag)
   m.rod(p(0,508,h),p(0,508,h+56),225,82,'disc')
   m.rod(p(0,508,h+13),p(0,508,h+43),226,113)
   disc(56,206,100);disc(58,85,81);disc(60,40,182)
   for(const s of both)m.rod(p(0,508+149*s,h+58),p(0,508+149*s,h+59),20,71)
 }
 return p(0,110,80)
}
function support(s,dy,pitch,air=0,x=118){
 const a=sin(pitch),b=cos(pitch)
 return {sole:[s*x,dy-a*76,air+(pitch>=0?205:-69)*a],toe:[0,b,-a],normal:[0,a,b],kneePole:[s*(x+30),560,350]}
}
function athlete(mode,t){
 const push=mode==='push',fast=mode==='sprint',crawl=mode==='crawl',belt=mode==='belt',walk=mode==='walk',drag=mode==='drag'
 const lean=push?47:fast?60:crawl?91:belt?28:walk?-6:drag?-13:mode==='extend'?12:6
 const height=push?762:fast?706:crawl?561:belt?846:walk?836:drag?811:852
 const foot=s=>{
   const k=s*cos(180*t)
   if(crawl)return support(s,-438-231*k,64+7*k,0,151)
   if(push||fast||belt){
     const y=(fast?-208:push?-244:-137)+(fast?371:push?289:321)*k
     return support(s,y,blend(fast?62:51,belt?1:fast?19:8,(k+1)/2),Math.max(0,k)*(fast?215:belt?43:91))
   }
   if(drag||walk)return support(s,100+279*k,18*(1-k)*.5)
   return support(s,s*91,0,0,181)
 }
 return stance({height,lean,foot})
}
function crawlArm(b,s,t){
 const S=b.S(s),wrist=[s*211,S[1]-21+s*134*cos(t*180),31]
 const d=dist(S,wrist),v=unit(sub(wrist,S)),along=(d*d+322**2-267**2)/(2*d)
 const pole=ortho([s*.31,-1,0],v)
 const elbow=add(add(S,v,along),pole,Math.sqrt(322**2-along**2))
 const fore=unit(sub(wrist,elbow))
 const flex=Math.acos(dot(fore,unit(sub(elbow,S))))*180/Math.PI
 // A planted palm extends in the sagittal plane. Check this separately
 // from radial/ulnar deviation across the palm.
 const direction=unit([0,72,-16])
 const extension=Math.acos(dot(unit([0,fore[1],fore[2]]),direction))*180/Math.PI
 const bend=Math.asin(Math.abs(fore[0]))*180/Math.PI
 assert.ok(extension<93&&bend<18,'Planted wrist '+extension+' deviation '+bend)
 return {s,S,elbow,wrist,flex,hand:add(wrist,direction,67),direction,palm:1,rail:X,bend,extension}
}
function groundHand(m,a){
 const {wrist,s}=a
 m.group='hand'
 const p=(x,y,z)=>[wrist[0]+s*x,wrist[1]+y,z]
 m.skin(spline([[-22,31,16,14],[-4,27,28,26],[28,21,39,21],[70,16,43,16],[91,14,39,12]].map(([d,z,w,h])=>[...p(0,d,z),w,h])),X,Z,255,.82)
 for(let j=0;j<4;j++){
   const x=(j-1.5)*20,end=[159,172,164,147][j]
   m.tube(spline([[x,72,16,10],[x,109,11,10],[x*1.22,end-10,9,9],[x*1.22,end,9,3]].map(([x,y,z,r])=>[...p(x,y,z),r])),10,255,X,.88,16,'finger')
 }
 m.tube(spline([[-21,23,20,14],[-43,44,15,12],[-59,64,11,10],[-68,79,9,6]].map(([x,y,z,r])=>[...p(x,y,z),r])),10,255,Z,.88,16,'finger')
}
function waist(m,b,crawl){
 const up=rotate(Z,b.lean),front=rotate(Y,b.lean)
 const p=(x,y,z)=>add(add(add(b.hip,X,x),front,y),up,z)
 m.group='harness'
 m.skin([91,100,168,177].map(h=>[...p(0,0,h),158,112]),X,front,65,.93)
 m.skin([117,150].map(h=>[...p(0,0,h),160,115]),X,front,101,.93)
 if(!crawl)for(const s of both){
   const row=[[70,-103,129],[107,-120,323],[115,-110,494],[120,-79,580],[122,0,609],[125,89,571],[110,114,437],[105,98,250],[89,97,128]]
   m.tube(spline(row.map(([x,y,z])=>p(x*s,y,z))),[24,6],86,X,.38)
 }
 const hook=crawl?p(0,-199,24):p(0,-144,135)
 m.tube(spline([p(-40,-109,135),hook,p(40,-109,135)]),8,191,up)
 return hook
}
function tow(m,u,v){
 m.group='link'
 m.leads??=[]
 m.leads.push([u,v])
 m.tube([u,v],[13,5.4],66,X,.45)
 for(const k of [.023,.968])m.rod(mix(u,v,k),mix(u,v,k+.014),13,164)
}
function pull(m,b,arms,mode){
 const sign=mode==='extend'?-1:1
 const L=mode==='walk'?2350:mode==='extend'?2280:1710
 const [x,y,z]=arms[0].hand
 const q=L*L-x*x-(z-80)**2
 assert.ok(q>0)
 const origin=sled(m,y+sign*(Math.sqrt(q)-110),sign,false,mode==='row'?3:1)
 for(const a of arms){
   assert.ok(Math.abs(dist(a.hand,origin)-L)<.001,'Tether length')
   const u=unit(sub(origin,a.hand)),eye=add(a.hand,u,172)
   // Independent webbing tails attach to the two ends of the same grip.
   m.group='bar'
   m.rod(add(a.hand,a.rail,-73),add(a.hand,a.rail,73),16,79,'grip')
   for(const s of both){
     const end=add(a.hand,a.rail,68*s)
     m.tube(spline([end,add(end,u,39),eye]),[10,4],78,ortho(cross(a.rail,u),u),.52)
   }
   m.rod(add(eye,u,-9),add(eye,u,23),12,168)
   tow(m,eye,origin)
 }
}
export function scene({mode},t){
 const m=new Model(),b=athlete(mode,t)
 const push=mode==='push'||mode==='sprint',crawl=mode==='crawl',belt=mode==='belt'
 const barY=mode==='push'?1001:1069,h=mode==='push'?914:739
 const arms=both.map(s=>{
   if(push)return reachTo(b,s,[s*253,barY,h],Z,-s,add(b.S(s),[s*240,121,-376]),30)
   if(crawl)return crawlArm(b,s,t)
   if(belt){
     const a=-18-43*s*cos(t*180)
     return swing(b,s,arc(a,s*9),arc(a+88),X)
   }
   if(mode==='row')return swing(b,s,arc(blend(60,-40,t),s*11),arc(blend(72,79,t),s*7),Z,-s)
   if(mode==='fly'){
     const angle=blend(51,88,t),az=s*76*t
     return swing(b,s,arc(angle,az),arc(angle+8,az-9*s),Z,-s)
   }
   if(mode==='walk')return swing(b,s,arc(172,s*19),arc(166,s*29),X)
   if(mode==='extend')return swing(b,s,arc(193,s*34),arc(blend(295,190,t),s*15),X,1,s*85)
   return swing(b,s,arc(57,s*8),arc(66,s*8),Z,-s)
 })
 avatar(m,b,arms,t,{head:crawl?-24:-b.lean*.42})
 if(crawl||belt){
   m.meshes=m.meshes.filter(o=>o.group!=='hand')
   m.lines=m.lines.filter(o=>o.group!=='hand')
   for(const a of arms)(crawl?groundHand:looseHand)(m,a)
   const eye=waist(m,b,crawl),p=sled(m,eye[1]-1390,-1,false,2)
   tow(m,eye,p)
 }else{
   if(push)sled(m,barY-112,1,true,mode==='sprint'?1:3)
   else pull(m,b,arms,mode)
   if(push)for(const part of m.meshes)if(part.tag==='post')part.tag='grip'
   checkIron(m)
 }
 // Test the exposed lead against the actual figure beyond the gripping web.
 const body=m.meshes.filter(o=>['hand','arm','body','shorts','leg','shin'].includes(o.group)).flatMap(o=>o.verts)
 for(const [a,end] of m.leads||[]){
   const D=unit(sub(end,a)),L=dist(a,end)
   let clear=Infinity
   for(const p of body){
     const u=sub(p,a),d=dot(u,D)
     if(d<15||d>L)continue
     clear=Math.min(clear,dot(u,u)-d*d)
   }
   assert.ok(clear>10**2,'Line intersects figure '+Math.sqrt(clear))
 }
 if(crawl)for(const s of both){
   const hand=m.meshes.filter(o=>o.group==='hand').flatMap(o=>o.verts).filter(p=>s*p[0]>0)
   assert.ok(Math.abs(Math.min(...hand.map(p=>p[2])))<2,'Palm support')
 }
 const gap=Math.min(...b.legs.flatMap(l=>[l.heel[2],l.tip[2]]))
 assert.ok(Math.abs(gap)<.001,'Shoe support '+gap)
 return m
}

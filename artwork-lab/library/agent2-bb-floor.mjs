// The guide specifies toe-supported pikes, two kneeling rollouts, paired rolling
// EZ bars and a neutral single-arm floor press. See getExerciseGuide(id).steps.
// Pin presses use the open PG10 rack and PG14 bed from agent2-bb-support.
// The anchored decline bench uses the roller system of the PG23 for inspiration.
// https://www.technogym.com/en-GB/product/olympic-decline-bench_PG23.html
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,unit,len} from '../renderer/geometry.mjs'
import {stance,avatar,both,blend,cos,sin,reachTo,rotate,moveMeshes,swing} from './athlete.mjs'
import {checkIron,box,bar} from './iron.mjs'
import {family,mount,foot,axialBar} from './agent2-bb-core.mjs'
import {flat,catches} from './agent2-bb-support.mjs'
export const entries=family([
 ['barbell ab rollout on knees',119,29,{knees:true}],
 ['barbell rollout',61,16,{pike:true}],
 ['barbell rollout from bench',120,27,{knees:true,bench:true}],
 ['bodyweight flyes',146,32,{fly:true}],
 ['one arm floor press',-143,42,{one:true}],
 ['pin presses',151,35,{pin:true}],
 ['press sit up',135,24,{sit:true}]
])
function mat(m,y,length){
 m.group='support'
 m.block([0,y,-8],[length>1600?904:684,length,16],174,7)
}
function kneeRoll(m,t,bench){
 const level=bench?452:0,dx=23,h=level+56,barH=bench?176:131
 if(bench)flat(m,-424)
 else mat(m,-261,914)
 const a=bench?blend(-17,58,t):blend(-26,65,t),l=Math.sqrt(434**2-dx**2)
 const b=stance({hip:[0,l*sin(a),h+l*cos(a)],lean:bench?blend(112,109,t):blend(60,85,t),
    foot:s=>({sole:[s*(94+dx),-435,h+76],normal:[0,0,-1],toe:[0,-1,0],kneePole:[s*(94+dx),0,h]})})
 const S=b.S(1),span=bench?226:263,y=S[1]+Math.sqrt(645**2-(span-197)**2-(barH-S[2])**2)
 for(const l of b.legs)assert(Math.abs(l.knee[2]-h)<.01)
 return mount(m,b,t,[0,y,barH],span,[132,-155,-358],{radius:barH,half:1098,head:-18})
}
// The toe endpoints stay fixed. For pikes and flyes the spine is fitted to the
// bar height, and the hands follow the real rolling axles.
function plank(m,t,fly){
 const angle=fly?blend(21.95,5.4,t):blend(24,56,t)
 const pitch=fly?79:79-37*t
 const leg=s=>foot(s*119,-205,0,pitch,[s*163,693,262])
 const ank=add(leg(1).sole,leg(1).normal,76)
 const hip=[0,ank[1]+858*cos(angle),ank[2]+858*sin(angle)]
 const h=fly?105:145
 const lean=fly?90-angle:Math.acos((h+635-hip[2])/548)*180/Math.PI
 const b=stance({hip,lean,foot:leg})
 const S=b.S(1)
 if(!fly){
   const center=[0,S[1]+79,h]
   return mount(m,b,t,center,253,[167,-211,-292],{radius:h,head:-20})
 }
 const dy=1425-S[1]
 const dx=Math.sqrt(643**2-(S[2]-h)**2-dy**2)
 const arms=both.map(s=>{
   const c=[s*(197+dx),S[1]+dy,h]
   const tool=new Model()
   axialBar(tool,[0,0,0],X,[0],h,646)
   tool.meshes=tool.meshes.filter(o=>o.tag!=='grip')
   // The centre grip lies on the roll axis. The cambered sections stay inside
   // the small plate radius. Two independent bars use the same fixed profile.
   const curve=[[-404,0],[-317,0],[-237,-32],[-123,27],[-71,0],[71,0],[123,27],[237,-32],[317,0],[404,0]]
   tool.group='bar'
   for(let j=1;j<curve.length;j++){
     const a=curve[j-1],d=curve[j]
     tool.rod([a[0],0,a[1]],[d[0],0,d[1]],16.5,160,j===5?'grip':'')
     tool.oval([a[0],0,a[1]],[16.5,16.5,16.5],160)
   }
   moveMeshes(tool,([x,y,z])=>add(c,[-y,x,z]))
   m.meshes.push(...tool.meshes)
   return reachTo(b,s,c,Y,-s,add(b.S(s),[s*225,-337,-165]),29)
 })
 avatar(m,b,arms,t,{head:-18})
 checkIron(m)
 return m
}
function floorPress(m,t){
 mat(m,-90,1839)
 const b=stance({hip:[0,0,122],lean:-90,foot:s=>foot(s*165,595,0,0,[s*201,423,936])})
 const S=b.S(1),z=38-S[2],f=Math.sqrt(322**2-z**2-205**2)
 const center=add(S,mix([31,54,644],[f,205,z+334],t))
 const arms=[swing(b,-1,[-.34,1,-.22],[-.18,1,-.053],Z,1),
   reachTo(b,1,center,Y,-1,add(S,[409,460,-247]),30)]
 axialBar(m,center,Y,[0],151,1005)
 avatar(m,b,arms,t,{head:3})
 checkIron(m,[1])
 if(t===1)assert(Math.abs(arms[1].elbow[2]-38)<24,'Elbow support '+arms[1].elbow[2])
 return m
}
function pins(m,t){
 flat(m,-314)
 const frame=new Model(),x=559,top=2363
 catches(frame,x,top)
 frame.group='support'
 for(const s of both){
   const p=(y,z)=>[x*s,y,z]
   frame.block(p(-420,top/2),[81,66,top],156)
   frame.block(p(35,37),[98,1406,74],149)
   frame.tube([p(-254,64),p(-420,382)],27,157,X,.47)
   frame.block(p(17,736),[73,916,64],123)
   frame.block(p(449,751),[75,50,106],103)
   frame.tube([p(-408,395),p(-140,736)],25,148,X,.46)
   for(let j=0;j<7;j++)frame.rod(p(-389,479+85*j),p(-381,479+85*j),11,82)
   for(const y of [-610,681])frame.block(p(y,28),[111,89,56],72)
 }
 frame.block([0,-421,top-35],[1126,77,69],156)
 frame.block([0,-423,42],[1126,72,76],131)
 moveMeshes(frame,p=>add(p,Y,-650))
 m.meshes.push(...frame.meshes)
 const b=stance({hip:[0,0,569],lean:-90,foot:s=>foot(s*251,217,0,0,[s*287,445,1161],s*12)})
 const center=mix([0,-415,783],[0,-497,1197],t)
 assert(center[2]-15>=768)
 return mount(m,b,t,center,346,[495,298,-203],{head:-3})
}
function sitPress(m,t){
 const hip=[0,0,742],base=-100
 const b=stance({hip,lean:blend(base,-8,t),foot:s=>foot(s*173,521,287,8,[s*188,530,1226],s*5)})
 const pad=add(add(hip,rotate(Z,base),320),rotate(Y,base),-153)
 m.group='support'
 box(m,pad,[308,75,1330],base,95,24)
 box(m,add(pad,rotate(Y,base),-62),[89,62,1260],base,154,14)
 for(const j of [-829,311]){
   const h=hip[2]+j*sin(10)-202
   m.block([0,j,h/2],[85,79,h],154)
   m.block([0,j,33],[578,86,66],142,14)
   for(const s of both)m.block([s*262,j,36],[53,92,72],74)
 }
 m.block([0,-261,53],[88,1152,73],144)
 m.tube([[0,310,545],[0,391,555],[0,540,663],[0,627,474]],[34,33],142,X,.49)
 for(const s of both){
   const {ankle,knee}=b.legs[s===1?1:0]
   const high=add(knee,[0,-32,-119]),low=add(ankle,[0,89,53])
   for(const [p,r] of [[high,65],[low,55]]){
     m.rod([0,p[1],p[2]],add(p,X,s*97),19,137)
     m.rod(add(p,X,-s*83),add(p,X,s*83),r,84)
     m.rod(add(p,X,s*83),add(p,X,s*87),22,154)
   }
   m.rod([0,543,648],[0,high[1],high[2]],28,147)
   m.rod([0,627,474],[0,low[1],low[2]],28,147)
 }
 const S=b.S(1)
 const center=add(S,[ -197,blend(116,58,t)+119*sin(180*t),blend(158,621,t)])
 return mount(m,b,t,center,345,[512,287,-226],{head:9*(1-t),radius:132,half:948})
}
export function scene(e,t){
 const m=new Model()
 if(e.knees)return kneeRoll(m,t,e.bench)
 if(e.fly||e.pike)return plank(m,t,e.fly)
 if(e.one)return floorPress(m,t)
 if(e.pin)return pins(m,t)
 if(e.sit)return sitPress(m,t)
 throw Error(e.id)
}

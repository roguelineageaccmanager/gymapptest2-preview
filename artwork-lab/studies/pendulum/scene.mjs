import assert from 'node:assert/strict'
import {Model,add,X,Z,sub,dot,unit,rad} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {sides,tilt,dist,beam,board,pad,grip,disc,sleeve,checkLimbs,checkHands,checkDisc,rnd,range,close} from '../mg50/parts.mjs'
import {shoes,supportHead} from '../mg50/shoes.mjs'
export const variants=['arc']
export const hasDetail=false
export const views={full:{yaw:106,elevation:37,pad:1.074}}
const pivot=[0,1200,1742],rise=tilt(34),normal=tilt(124),ankleDatum=[0,710,350]
const deck={center:add(ankleDatum,rise,57),width:764,height:692,normal,rising:rise}
const mount=[0,0,950]
const local=(x,d,h)=>add(add(add(mount,X,x),tilt(107),d),tilt(17),h)
const horn=[0,-536,1395],balance=[0,1657,1505]
const axisPoint=(p,s)=>add(p,X,s)
function setup(t){
 const a=13.4*t,c=Math.cos(a*rad),s=Math.sin(a*rad)
 const posePoint=p=>{
   const [x,y,z]=sub(p,pivot)
   return add(pivot,[x,y*c-z*s,z*c+y*s])
 }
 const hip=posePoint(mount)
 const hands=sides.map(side=>({hand:posePoint(local(side*261,476,370)),rail:X,palm:1,pole:posePoint(local(side*312,177,142))}))
 const feet=sides.map(side=>({sole:axisPoint(ankleDatum,side*162),normal,toe:unit(add(rise,X,.148*side)),kneePole:[side*191,801,748]}))
 return {posePoint,hip,options:{hip,lean:-17-a,reach:0,hands,feet,t},angle:a,load:posePoint(horn),counter:posePoint(balance)}
}
function chassis(m){
 m.group='base'
 const anchor=(x,y)=>[x,y,87]
 const crossbar=(p,q,r=41)=>m.tube([p,q],[r,37],139,Z,.53)
 const deckPt=(x,d,h=0)=>add(add(add(deck.center,X,x),rise,d),normal,h)
 board(m,deck,false)
 for(const s of sides){
   const x=s*409
   const rear=anchor(x,-274),front=anchor(x,1498)
   beam(m,rear,front,79,98,141)
   for(const p of [rear,front]){
     m.rod(add(p,Z,-87),add(p,Z,-62),65,68)
     m.rod(add(p,Z,-64),p,36,125)
   }
   const upright=[x,1136,1702]
   beam(m,anchor(x,1136),upright,82,94)
   beam(m,anchor(x,1496),[x,1496,1711],74,86)
   beam(m,upright,[x,1496,1711],85,75)
   beam(m,anchor(x,365),[x,1136,684],72,81)
   crossbar([x,1136,1714],axisPoint(pivot,s*210),33)
   for(const z of [293,943,1507])sleeve(m,d=>[s*d,1496,z],438,681,'parked')
   beam(m,deckPt(s*245,-311,-73),deckPt(s*245,315,-73),63,70)
   for(const d of [-235,201]){
     const top=deckPt(s*245,d,-73)
     beam(m,anchor(s*245,top[1]+77),top,57,67)
   }
   const pin=deckPt(s*381,177,-54)
   m.rod(pin,add(pin,X,s*65),24,155)
   m.rod(add(pin,X,s*64),add(pin,X,s*72),21,77)
 }
 for(const y of [-273,224,632,975,1493])crossbar(anchor(-409,y),anchor(409,y))
 for(const z of [725,1269])crossbar([-407,1496,z],[407,1496,z],37)
 crossbar([-410,1136,1702],[410,1136,1702])
 m.rod(axisPoint(pivot,-436),axisPoint(pivot,436),31,118)
 // Rear catch and rubber bumper are fixed to the base.
 beam(m,anchor(0,-267),[0,-129,387],86,87,135)
 pad(m,[0,-120,397],tilt(28),146,151,53,70)
 m.rod([-53,-185,252],[64,-185,252],17,65)
}
function carrier(m,state){
 const move=state.posePoint
 const p=(x,d,h)=>move(local(x,d,h))
 const at=(x,y,z)=>move([x,y,z])
 const bar=(a,b,w,h,tone)=>beam(m,a,b,w,h,tone)
 m.group='lever'
 const back=p(0,272,-158)
 pad(m,back,tilt(107+state.angle),365,697,90,90,'cushion')
 pad(m,p(0,739,-144),tilt(107+state.angle),218,223,74,95)
 bar(p(0,-49,-233),p(0,781,-233),85,62,132)
 bar(p(-254,646,-202),p(254,646,-202),73,84,143)
 bar(move(horn),p(0,571,-206),75,86,125)
 const ax=move(balance)
 bar(pivot,ax,91,93,117)
 for(const s of sides){
   const x=215*s
   const boss=axisPoint(pivot,x)
   m.rod(add(boss,X,-37),add(boss,X,37),65,89)
   m.rod(add(boss,X,s*34),add(boss,X,s*48),28,177)
   const top=p(x,684,-245)
   bar(boss,top,71,82,122)
   bar(top,p(x,664,193),77,75,136)
   pad(m,p(s*167,663,41),tilt(17+state.angle),146,310,88,83,'yoke')
   bar(p(x,673,167),p(x,485,371),38,49,116)
   const axle=n=>axisPoint(state.load,n*s)
   sleeve(m,axle,205,590)
   bar(state.load,axle(222),72,87,142)
   disc(m,axle,267)
   const pin=n=>axisPoint(ax,n*s)
   m.rod(pin(0),pin(244),38,143)
   for(let i=0;i<2;i++)m.rod(pin(62+72*i),pin(128+72*i),149,92)
   const hand=p(s*261,476,370)
   m.rod(p(0,476,370),p(s*357,476,370),14,148)
   grip(m,hand,X)
 }
 const release=p(0,476,370)
 m.rod(release,p(0,333,370),13,141)
 m.rod(p(0,336,370),p(0,323,370),22,73)
 bar(p(0,473,370),at(0,412,1587),32,47,114)
 return back
}
export function scene(v,t){
 assert.equal(v,'arc')
 const m=new Model(),q=setup(t)
 chassis(m)
 const back=carrier(m,q)
 const pose=solveSeated(q.options)
 drawSeated(m,pose)
 supportHead(m,pose.hip,pose.lean,back,90)
 shoes(m,pose)
 m.audit={degrees:q.angle,pivot,load:q.load.map(rnd),balance:q.counter.map(rnd),hip:q.hip.map(rnd),knee:pose.legs.map(l=>rnd(l.flex)),
   feet:pose.legs.map(l=>l.sole.map(rnd)),hands:pose.arms.map(a=>a.hand.map(rnd))}
 return m
}
export function validate(){
 let angle=0,prev=Infinity,ankleMin=180,ankleMax=0
 const baseline=setup(0)
 for(let j=0;j<=100;j++){
   const q=setup(j/100),p=solveSeated(q.options)
   checkLimbs(p)
   for(const key of ['hip','load','counter'])close(dist(q[key],pivot),dist(baseline[key],pivot))
   assert.ok(q.load[2]<prev&&p.legs[0].flex>angle)
   angle=p.legs[0].flex
   prev=q.load[2]
   for(const [i,l] of p.legs.entries()){
     close(dist(l.sole,baseline.options.feet[i].sole),0)
     close(dist(p.arms[i].hand,pivot),dist(baseline.options.hands[i].hand,pivot))
     const ankle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
     ankleMin=Math.min(ankleMin,ankle)
     ankleMax=Math.max(ankleMax,ankle)
     range(ankle,58,115)
   }
 }
 for(const t of [0,.25,.5,.75,1]){
   const m=scene('arc',t)
   checkHands(m);assert.equal(checkDisc(m),2)
   const hip=m.pose.hip,v=tilt(107+13.4*t),f=tilt(17+13.4*t)
   const points=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts).map(p=>sub(p,hip))
   for(const s of sides){
     const peak=Math.max(...points('arm').filter(p=>s*p[0]>105&&s*p[0]<231&&dot(p,f)>-106&&dot(p,f)<190).map(p=>dot(p,v)))
     range(peak-(663-44),0,3)
   }
   const back=Math.min(...points('body').filter(p=>Math.abs(p[0])<164&&dot(p,v)<606).map(p=>dot(p,f)))
   range(-113-back,0,3)
   const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
   assert.equal(soles.length,2)
   for(const o of soles){
     close(Math.min(...o.verts.map(p=>dot(sub(p,deck.center),normal))),0)
     for(const p of o.verts){
       range(Math.abs(p[0]),0,deck.width/2)
       range(dot(sub(p,deck.center),rise),-deck.height/2,deck.height/2)
     }
   }
 }
 return {samples:101,meshSamples:5,ankleMin,ankleMax,arc:13.4,diameter:450}
}

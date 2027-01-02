import assert from 'node:assert/strict'
import {Model,X,Y,Z,add,sub,len,unit,mul,spline} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {sides,tilt,rnd,beam,close,checkHands,checkLimbs,pad,grip,disc,sleeve,checkDisc} from '../../studies/mg50/parts.mjs'
import {shoes,supportHead} from '../../studies/mg50/shoes.mjs'
import {lineHip} from '../../studies/mg45/calf.mjs'
import {enclosure} from '../../studies/mnac/tower.mjs'
import {rotate} from '../../library/athlete.mjs'
const pivot=[0,-1177,582]
const board=[0,430,225]
const feet=sides.map(s=>({sole:add(board,X,s*166),toe:unit(add(tilt(15),X,.11*s)),normal:tilt(105),kneePole:[s*217,770,613]}))
const start=lineHip([0,0,1031],Z,feet[1],16)
const flatFeet=sides.map(s=>({sole:[s*157,775,531],toe:unit([s*.12,0,1]),normal:[0,-1,0],kneePole:[s*200,331,942]}))
function setup(v,t){
 const linear=v==='horizontal'
 const hip=linear?lineHip([0,0,510],mul(Y,-1),flatFeet[1],16+77*t):add(pivot,rotate(sub(start,pivot),19*t))
 const lean=linear?-90:-17+19*t,axis=tilt(90-lean),front=tilt(-lean)
 const local=(x,y,z)=>add(add(add(hip,X,x),front,y),axis,z)
 const hands=sides.map(s=>({hand:local(s*203,275,621),rail:front,palm:s,pole:local(s*394,79,158)}))
 return {hip,lean,feet:linear?flatFeet:feet,t,hands,axis,front,local}
}
function carriage(m,st,linear){
 const {local:p,hands,axis,front}=st
 m.group='carrier'
 const back=p(0,-156,linear?355:261)
 const end=linear?818:570
 pad(m,back,axis,386,linear?963:653,84,86,'back')
 beam(m,p(0,-220,-114),p(0,-220,end),244,58,139)
 m.rod(p(-230,-220,512),p(230,-220,512),38,151)
 for(const [j,s]of sides.entries()){
  const {hand}=hands[j]
  const x=s*166
  pad(m,p(x,26,656),front,149,292,84,87,'shoulder')
  beam(m,p(x,-217,502),p(x,-217,713),68,62,151)
  beam(m,p(x,-224,708),p(x,113,708),77,51,140)
  m.tube(spline([p(x,51,708),p(s*204,123,685),add(hand,front,-119),add(hand,front,94)]),16,153)
  m.group='bar'
  grip(m,hand,front)
  m.group='carrier'
 }
 return back
}
function vSquat(m,st){
 m.group='base'
 const point=(x,d,h)=>add(add(add(board,X,x),tilt(15),d),tilt(105),h)
 pad(m,point(0,51,-60),tilt(15),868,706,105,124)
 pad(m,point(0,51,-7),tilt(15),844,680,14,161)
 for(let i=0;i<10;i++)m.rod(point(-360,-219+57*i,-4),point(360,-219+57*i,-4),4,88)
 for(const s of sides){
  const x=s*365
  const floor=y=>[x,y,73]
  for(const y of [-1192,721])m.block([x,y,19],[109,115,38],72,13)
  beam(m,floor(-1226),floor(749),82,81,146)
  for(const d of [-110,298])beam(m,floor(point(x,d,0)[1]),point(x,d,-54),74,84,138)
  const P=add(pivot,X,x)
  beam(m,floor(-1181),P,106,108,149)
  beam(m,floor(-676),add(P,Z,-52),71,82,149)
  m.rod(add(P,X,-76),add(P,X,76),66,123)
  m.rod(add(P,X,-85),add(P,X,85),28,214)
 }
 for(const y of [-1182,588])m.rod([-363,y,73],[363,y,73],42,143)
 const centers=[]
 m.group='carrier'
 const joint=st.local(0,-219,416)
 m.rod(add(joint,X,-391),add(joint,X,391),49,136)
 for(const s of sides){
  const x=s*365,a=add(pivot,X,x),b=add(joint,X,x)
  const mounting=add(a,sub(b,a),.62)
  beam(m,a,b,76,94,163)
  m.rod(add(mounting,X,-54),add(mounting,X,54),56,117)
  const horn=n=>add(mounting,X,s*(n-365))
  sleeve(m,horn,405,756)
  disc(m,horn,469)
  centers.push(horn(496.5).map(rnd))
 }
 return {plateCenters:centers,plateDiameter:450,horns:2,angle:19*st.t}
}
function horizontal(m,st){
 m.group='base'
 const y=st.hip[1],lift=122-y*.5
 enclosure(m,[649,136,0],lift)
 const plate=[0,775,600]
 pad(m,add(plate,Y,52),Z,702,672,97,135)
 pad(m,add(plate,Y,5),Z,681,655,10,153)
 for(let z=334;z<=875;z+=60)m.rod([-297,779,z],[297,779,z],4,92)
 for(const s of sides){
  const x=s*279,floor=y=>[x,y,76]
  for(const y of [-1128,824])m.block([x,y,19],[112,122,38],75,10)
  beam(m,floor(-1171),floor(879),91,89,145)
  beam(m,floor(826),[x,825,739],86,94,151)
  beam(m,floor(485),[x,824,599],65,71,136)
  for(const y of [-1118,633])beam(m,floor(y),[x,y,231],94,97,128)
  m.rod([x,-1118,230],[x,637,230],27,216,'guide')
  for(const y of [-1058,582])m.rod([x,y-26,230],[x,y+26,230],42,87)
 }
 for(const y of [-1128,827])m.rod([-279,y,81],[279,y,81],38,137)
 for(const y of [-127,402])m.rod([251,y,77],[640,y,77],39,136)
 m.group='carrier'
 for(const s of sides){
  const x=s*279
  m.rod([x,y-697,230],[x,y+53,230],42,132,'slider')
  for(const q of [-610,-37]){
   m.rod([x,y+q-20,230],[x,y+q+20,230],49,96)
   beam(m,[x,y+q,230],[0,y+q,291],69,70,146)
  }
 }
 m.rod([0,y-314,290],[0,y-314,166],30,119)
 m.rod([0,y-314,166],[0,676,166],5,58)
 m.rod([-37,676,116],[37,676,116],47,89)
 return {loadRise:rnd(lift),carriagePosition:rnd(y)}
}
function scene(v,t){
 const st=setup(v,t),m=new Model(),linear=v==='horizontal'
 const extra=linear?horizontal(m,st):vSquat(m,st)
 const back=carriage(m,st,linear)
 const p=solveSeated(st)
 drawSeated(m,p)
 if(linear)supportHead(m,p.hip,p.lean,back,84)
 shoes(m,p)
 m.audit={hip:p.hip.map(rnd),hands:p.arms.map(a=>a.hand.map(rnd)),kneeFlex:p.legs.map(l=>rnd(l.flex)),...extra}
 return m
}
function validate(){
 const result={}
 for(const variant of ['horizontal','v']){
  let prev=0
  for(let i=0;i<=100;i++){
   const st=setup(variant,i/100),p=solveSeated(st)
   checkLimbs(p)
   for(const [j,l]of p.legs.entries()){
    close(len(sub(l.sole,st.feet[j].sole)),0)
    if(l.flex<=prev)throw Error('Reverse knee travel')
   }
   prev=p.legs[0].flex
   if(variant==='v')close(len(sub(p.hip,pivot)),len(sub(start,pivot)))
   else close(p.hip[2],510)
  }
  for(let i=0;i<=8;i++){
   const m=scene(variant,i/8)
   checkHands(m)
   if(variant==='v')assert.equal(checkDisc(m,450),2)
  }
  result[variant]={samples:101,meshSamples:9,endFlex:rnd(prev)}
 }
 return result
}
export const sleds={scene,validate}

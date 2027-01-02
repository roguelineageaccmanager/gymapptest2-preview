// ARTIS MK16EH. Parallelogram keeps the back upright through the squat.
import {Model,X,Y,Z,add,sub,len,unit,spline} from '../../renderer/geometry.mjs'
import {solveSeated,drawSeated} from '../../character/articulated.mjs'
import {sides,tilt,rnd,beam,close,checkHands,checkLimbs,pad,grip} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {lineHip} from '../../studies/mg45/calf.mjs'
const feet=sides.map(s=>({sole:[s*157,437,205],toe:unit([s*.14,1,0]),normal:Z,kneePole:[s*209,790,624]}))
const start=lineHip([0,0,1031],Z,feet[1],16)
const hipToLink=[0,-239,137],arm=864,angle=46
const lowerBase=add(add(start,hipToLink),tilt(angle),-arm)
const upperOffset=[0,0,315]
const support=add(lowerBase,upperOffset)
const pulley=(link)=>add(add(link,tilt(0),-223),Z,-309)
const begin=pulley(add(start,hipToLink))
const anchor=[0,begin[1],101]
const leg=d=>len(sub(d,anchor))
function setup(t){
 const lower=add(lowerBase,tilt(angle-22*t),arm)
 const hip=sub(lower,hipToLink),upper=add(lower,upperOffset)
 const hands=sides.map(s=>({hand:add(hip,[s*179,285,711]),rail:Y,palm:s,pole:add(hip,[s*350,86,164])}))
 return {lower,upper,hip,hands,feet,t,lean:0,reach:18}
}
function tower(m,lift){
 const centre=[684,-88,0]
 const p=(x,y,z)=>add(centre,[x,y,z])
 m.group='base'
 m.block(p(0,0,890),[264,680,1732],129,92,.42)
 m.block(p(0,0,23),[251,601,46],85,13,.4)
 m.block(p(-129,0,880),[26,117,1661],75,13,.64)
 m.block(p(-139,0,852),[20,70,1399],52,10,.61)
 for(const s of sides){
  m.block(p(-82,s*172,931),[122,235,1584],144,44,.53)
  m.rod(p(-132,s*221,111),p(-132,s*221,1678),16,172)
 }
 m.block(p(-140,0,1607),[56,104,219],106,27,.56)
 m.block(p(-145,57,1201),[27,266,77],88,10,.48)
 for(const i of [-1,0,1])m.block(p(-160,57+65*i,1201),[8,47,51],166,4)
 m.group='load'
 m.block(p(-145,0,308+lift),[22,57,376],102,8,.5)
 for(let i=0;i<8;i++)m.block(p(-154,0,143+i*45+lift),[6,54,4],158,2,.5)
 m.rod(p(-150,0,187+lift),p(-199,0,187+lift),14,169)
 m.rod(p(-184,0,187+lift),p(-211,0,187+lift),22,199)
}
function pin(m,c,width=55,rad=42){
 const ax=x=>add(c,X,x)
 m.rod(ax(-width),ax(width),rad,98)
 for(const s of sides){
  m.rod(ax((width-1)*s),ax((width+9)*s),rad*.7,178)
  m.rod(ax((width+7)*s),ax((width+15)*s),rad*.3,81)
 }
}
function scene(_,t){
 const st=setup(t),{lower,upper,hip,hands}=st
 const m=new Model()
 const drive=pulley(lower),rise=leg(begin)-leg(drive)
 tower(m,rise)
 m.group='base'
 m.block([0,383,87],[872,829,166],119,71,.47)
 m.block([0,383,182],[859,817,46],144,21,.55)
 for(let i=-5;i<=5;i++)m.rod([-353,383+i*63,202],[353,383+i*63,202],3,116)
 m.block([0,-427,63],[164,929,97],141,26,.48)
 m.block([0,-825,46],[532,117,64],123,21)
 for(const s of sides)m.block([s*219,-825,17],[95,130,34],69,11)
 m.tube(spline([[0,-816,300],[301,-816,300],[523,-793,300],[625,-704,300],[650,-381,300]]),[51,41],142,Z,.52)
 m.block([0,lowerBase[1],support[2]/2],[181,168,support[2]],112,36,.48)
 pin(m,lowerBase,111)
 pin(m,support,111)
 for(const s of sides)pin(m,add(anchor,Y,55*s),39,50)
 m.group='drive'
 for(const s of sides){
  const rail=c=>add(c,Y,s*55)
  m.rod(rail(anchor),rail(drive),5,53)
 }
 const path=Array.from({length:13},(_,i)=>add(drive,tilt(15*i),55))
 m.tube(path,5,53,X)
 pin(m,drive,35,50)
 const link=add(lower,tilt(angle-22*t),-288)
 beam(m,link,drive,51,54,138)
 m.group='carrier'
 for(const [a,b] of [[lowerBase,lower],[support,upper]]){
  m.tube([a,b],[37,32],148,X,.66)
  pin(m,b,76,41)
 }
 const p=(x,y,z)=>add(hip,[x,y,z])
 beam(m,lower,upper,120,67,134)
 beam(m,p(0,-213,32),p(0,-213,533),159,44,114)
 pad(m,p(0,-156,275),Z,338,555,84,89,'back')
 m.rod(p(-189,-215,519),p(189,-215,519),26,126)
 for(const [i,s]of sides.entries()){
  const {hand}=hands[i],x=s*179
  m.tube(spline([upper,p(s*144,-219,451),p(x,-213,512),p(x,-183,668),p(x,-133,706),p(x,2,711),p(x,197,711)]),23,130)
  pad(m,p(x,20,660),Y,139,285,82,84,'shoulder')
  m.rod(p(x,-111,711),add(hand,Y,94),16,163)
  m.group='bar'
  grip(m,hand,Y)
  m.group='carrier'
 }
 const pose=solveSeated(st)
 drawSeated(m,pose);shoes(m,pose)
 m.audit={hip:hip.map(rnd),kneeFlex:pose.legs.map(l=>rnd(l.flex)),hands:hands.map(h=>h.hand.map(rnd)),loadRise:rnd(rise),padTravel:rnd(start[2]-hip[2])}
 return m
}
function validate(){
 let previous=-1,previousFlex=0
 for(let i=0;i<=100;i++){
  const st=setup(i/100),p=solveSeated(st)
  checkLimbs(p)
  close(len(sub(st.lower,lowerBase)),arm)
  close(len(sub(st.upper,support)),arm)
  const rise=leg(begin)-leg(pulley(st.lower))
  if(!(rise>previous&&p.legs[0].flex>previousFlex))throw Error('Reverse travel')
  previous=rise;previousFlex=p.legs[0].flex
  for(const [j,l]of p.legs.entries())close(len(sub(l.sole,feet[j].sole)),0)
 }
 for(let i=0;i<=8;i++)checkHands(scene(null,i/8))
 return {samples:101,meshSamples:9,loadRise:rnd(previous),finishFlex:rnd(previousFlex)}
}
export const stack={scene,validate}

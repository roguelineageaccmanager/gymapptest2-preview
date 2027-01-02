// Direct, single-horn knee curl mechanisms. Use the same anthropometry as the
// original stack studies but build dedicated loaded frames and pivot assemblies.
import {X,Z,add,spline} from '../../renderer/geometry.mjs'
import {sides,rnd,tilt,beam,tube,pad,grip,disc,sleeve} from '../../studies/mg50/parts.mjs'
import {curl} from '../../studies/mnic/curl.mjs'
import {cushions} from '../../studies/mg65/extension.mjs'

const variants=['bilateral','single']
function chassis(m,y1,y2){
 m.group='base'
 for(const y of [y1,y2]){
  for(const s of sides){
   m.block([s*343,y,15],[112,110,30],69,11)
   m.block([s*343,y,38],[93,100,21],100,8)
  }
  m.tube([[-377,y,65],[377,y,65]],[42,37],142,Z,.62)
 }
 beam(m,[0,y1,68],[0,y2,68],102,79,139)
 beam(m,[298,y1,65],[298,y2,65],62,68,155)
}
function lever(m,st,prone){
 const {pivot,theta,roller}=st
 const ax=x=>add(pivot,X,x)
 const shift=prone?20:198
 const v=tilt(theta+shift)
 const plate=add(add(pivot,v,prone?318:325),X,451)
 const mount=x=>add(plate,X,x-451)
 const end=add(roller,X,296)
 m.group='base'
 m.rod(ax(238),ax(386),44,122,'pivot')
 m.rod(ax(245),ax(277),105,121)
 m.rod(ax(241),ax(255),72,109)
 m.rod(ax(231),ax(245),21,195)
 m.group='rotor'
 m.rod(ax(278),ax(405),79,143)
 m.rod(ax(387),ax(411),63,75)
 m.rod(ax(405),ax(421),33,190)
 beam(m,ax(296),end,53,72,160)
 m.rod(add(end,X,-59),add(end,X,56),43,100)
 m.rod(add(end,X,50),add(end,X,62),21,204)
 beam(m,ax(370),mount(370),64,76,151)
 m.rod(mount(334),mount(396),49,139)
 sleeve(m,mount,379,677)
 disc(m,mount,423.5,false,400)
 for(let i=0;i<5;i++){
  const c=add(ax(241),tilt(theta-55+i*20),86)
  m.rod(add(c,X,-2),add(c,X,10),7,78)
 }
 return {plateCenter:plate.map(rnd),plateDiameter:400,horns:1}
}
function seatedFrame(m,st){
 const {pivot}=st
 const {back,bottom}=cushions(m,st,{lean:-23,backHeight:600})
 chassis(m,-754,91)
 beam(m,[0,-530,65],add(bottom,tilt(97),-69),114,83,151)
 beam(m,[0,-704,66],add(add(back,tilt(113),-215),tilt(23),-54),89,82,147)
 beam(m,[0,-501,260],[0,-686,225],67,76,147)
 m.block([0,-484,311],[142,138,84],110,19)
 m.rod([-72,-484,313],[-111,-484,313],19,162)
 m.rod([-103,-484,313],[-120,-484,313],27,84)
 beam(m,[0,-320,68],add(bottom,tilt(7),112),79,73,145)
 beam(m,add(st.hip,[0,-124,-180]),add(st.hip,[0,-48,-161]),345,34,132)
 const anchor=add(pivot,X,316)
 tube(m,[[298,61,69],[303,66,213],[316,36,455],anchor],76,86,149)
 const lap=add(add(pivot,tilt(7),-128),tilt(97),141)
 const at=x=>add(lap,X,x)
 m.rod(at(-238),at(318),19,137)
 m.rod(at(-218),at(218),70,89,'lap')
 m.rod(at(-225),at(-209),46,107)
 m.rod(at(-240),at(-225),21,173)
 beam(m,anchor,at(316),48,64,147)
 m.rod(at(236),at(258),32,82)
 return lever(m,st,false)
}
const hip=[0,0,855]
const handle=s=>add(hip,[s*272,887,-441])
const hands=()=>sides.map(s=>({hand:handle(s),rail:tilt(70),palm:-s,pole:add(hip,[s*316,145,-407])}))
function lyingFrame(m,st){
 const {pivot}=st
 chassis(m,-485,568)
 const thigh=tilt(195),chest=tilt(-8)
 const deck=add(add(hip,chest,294),tilt(82),-186.5)
 const legPad=add(add(hip,thigh,201),tilt(105),-148)
 const centre=add(deck,chest,-275)
 for(const [y,p]of [[-430,add(legPad,thigh,160)],[40,centre],[520,add(deck,chest,240)]]){
  beam(m,[0,y,64],p,88,85,154)
  m.rod(add(p,X,-140),add(p,X,140),32,155)
 }
 beam(m,add(deck,chest,-315),add(deck,chest,297),327,78,149)
 beam(m,add(legPad,thigh,-198),add(legPad,thigh,230),364,86,140)
 pad(m,deck,chest,386,615,116,94,'chest')
 pad(m,legPad,thigh,401,355,99,93,'support')
 for(const s of sides){
  const h=handle(s),rail=tilt(70)
  m.tube(spline([[0,500,583],[s*172,500,583],[s*229,693,537],[s*253,801,541],
      add(h,rail,125),add(h,rail,94),add(h,rail,-114)]),16,123)
  grip(m,h,rail)
 }
 tube(m,[[298,-473,68],[298,-464,347],add(pivot,X,298)],74,83,150)
 beam(m,[298,-424,342],[298,-132,75],64,69,137)
 return lever(m,st,true)
}
export const seated=curl({hip:add([0,0,752],tilt(7),-434),thigh:7,lean:-23,begin:18,end:91,restFlex:7,
 span:335,radius:77,variants,machine:seatedFrame,loaded:true,
 arms:h=>sides.map(s=>({hand:add(h,[s*272,58,-76]),rail:tilt(6),palm:-s,pole:add(h,[s*317,-250,142])}))})
export const prone=curl({hip,thigh:195,lean:98,begin:13,end:103,restFlex:6,
 span:336,radius:76,variants,machine:lyingFrame,arms:hands,toeAngle:74,loaded:true})

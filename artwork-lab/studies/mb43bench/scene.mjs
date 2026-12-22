import { X,Model,add,mul,rad } from '../../renderer/geometry.mjs'
import { solveLeg } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { suspended } from '../crosscable/scene.mjs'
import { sweep } from '../mq0c/scene.mjs'
import { frame,side } from '../mb43/machine.mjs'
import { renderPose,verify } from '../mb43/scene.mjs'

const options=['handle','softhandle','cuff']
export const variants=['press-handles','rising-handles',...['seated','incline','flat'].flatMap(a=>options.map(id=>a+'-'+id))]
export const views={
  full:{yaw:136,elevation:21,pad:1.074},
  detail:{yaw:147,elevation:29,groups:['body','arm','hand','band','link','lead','bar','shorts','leg','pad']},
}
export const detailTime=()=>.43
const hip=[0,0,550]
const legs=[-1,1].map(s=>solveLeg(add(hip,X,s*94),s,{sole:[s*199,469,0],toe:[s*.13,1,0]}))
function bench(m,u,n) {
  const pos=(h,d)=>add(add(hip,u,h),n,d)
  const base=(y,z)=>[0,y,z]
  m.group='base'
  m.tube([base(-754,101),base(129,101)],[35,43],154,X,.53)
  for(const y of [-744,121]) {
    m.rod([-212,y,53],[212,y,53],34,128)
    for(const s of [-1,1])m.block([s*186,y,21],[70,92,42],72,10,.5)
  }
  m.block(base(82,253),[75,83,292],170,12,.54)
  m.rod(base(-615,98),pos(548,-192),28,152)
  m.rod(base(82,326),pos(70,-185),33,124)
  m.rod(pos(57,-188),pos(822,-188),34,142)
  m.group='pad'
  m.block(base(65,412),[316,256,70],86,22,.58)
  m.skin([[39,106,26],[47,128,34],[81,139,36],[456,134,36],[743,117,36],[884,111,35],[902,97,26]]
    .map(([h,w,r])=>[...pos(h,-149),w,r]),X,n,83,.52,32)
}
export function geometry(v,t,m) {
  const [action,id]=v.split('-')
  const incline=action==='incline'||action==='rising',press=action==='press'||action==='rising'
  const flat=action==='flat',upright=!(flat||incline)
  const lean=flat?-90:incline?-45:-7
  const u=[0,Math.sin(lean*rad),Math.cos(lean*rad)],n=[0,u[2],-u[1]]
  const turn=([x,y,z])=>add(add(mul(X,x),n,y),u,z)
  const drop=14,reach=10*t
  const arms=[],parts=[],contacts=[]
  const y=flat?-655:incline?press?-806:-433:-420,h=upright?press?1150:1079:incline&&press?934:226
  for(const s of [-1,1]) {
    const S=add(add(hip,turn([s*197,reach,548])),[0,0,-drop])
    const A=press?sweep(s,80-88*t,-.68+.46*t):sweep(s,81-89*t,-.21)
    const B=press?sweep(s,8-12*t,.21-.07*t):sweep(s,62-66*t,incline?.03:.14)
    const E=add(S,turn(A),upper)
    const {station,o}=side(s,y,h)
    const {a,part,contact}=suspended(m,station,o,S,E,turn(B),id==='handles'?'handle':id,s,null,1)
    arms.push(a)
    parts.push(part)
    contacts.push(contact)
  }
  if(m) {
    frame(m,y)
    bench(m,u,n)
  }
  return {parts,contacts,p:{hip,lean,reach,drop,legs,arms,t}}
}
function model(v,t) {
  const m=new Model()
  return renderPose(geometry(v,t,m),m,v.endsWith('cuff'))
}
export const scene=(v,t)=>model(v,v.startsWith('incline')?1-t:t)
export const validate=()=>verify({geometry,scene:model,
  detailTime:v=>v.startsWith('incline')?1-detailTime(v):detailTime(v)},variants)

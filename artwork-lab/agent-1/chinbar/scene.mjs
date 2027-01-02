import {Model,add,X,Z,len,sub,dot,cross} from '../../renderer/geometry.mjs'
import {forward,both,reachTo,avatar,checkBody,cos,sin,blend} from '../../library/athlete.mjs'
import {beam} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import assert from 'node:assert/strict'
export const variants=['strict','kip']
export const views={detail:{groups:['handle','body','arm','shorts','hand']}}
export const detailTime=()=>.15
const bar=2286,grip=282
const keys=[
 [0,-54,-1194,4,-83,-95],
 [.21,-139,-995,0,-80,-93],
 [.45,-178,-615,-14,-77,-101],
 [.6,-215,-371,-2,-83,-108],
 [.72,-253,-218,15,-97,-119],
 [.84,-216,-103,25,-102,-110],
 [1,-160,80,10,-97,-103]
]
const kip=[
 [0,37,-1016,-36,-20,-27],
 [.21,-172,-928,-25,-14,-24],
 [.45,-212,-582,-16,-43,-68],
 [.6,-224,-335,0,-75,-112],
 [.72,-255,-210,17,-101,-132],
 [.84,-219,-100,26,-110,-141],
 [1,-165,77,11,-104,-114]
]
export function rig(v,t){
 const table=v==='kip'?kip:keys,i=Math.max(1,table.findIndex(a=>a[0]>=t))
 const a=table[i-1],c=table[i],f=(t-a[0])/(c[0]-a[0])
 const [,y,h,lean,u,l]=a.map((z,k)=>blend(z,c[k],f))
 const hip=[0,y,bar+h],S=s=>add(add(hip,forward(90-lean),548),X,s*197)
 const legs=both.map(s=>{
   const joint=add(hip,X,s*94)
   const toe=forward(l+48),normal=forward(l+138)
   const knee=add(joint,forward(u),434),ankle=add(knee,forward(l),435),sole=add(ankle,normal,-76)
   return {s,hip:joint,knee,ankle,sole,normal,toe,heel:add(sole,toe,-69),tip:add(sole,toe,205),flex:u-l}
 })
 const b={hip,lean,legs,reach:[0,0],drop:[0,0],S}
 const arms=both.map(s=>reachTo(b,s,[s*grip,0,bar],X,1,add(S(s),[s*201,bar-S(s)[2],S(s)[1]]),25))
 return {b,arms}
}
export function scene(v,t){
 const {b,arms}=rig(v,t),m=avatar(new Model(),b,arms,t,{head:-6})
 shoes(m,m.pose)
 m.group='base'
 m.block([0,-566,44],[1626,70,68],120,6)
 for(const s of both){
  const pt=(y,z,d=0)=>[s*(813+d),y,z]
  beam(m,pt(-610,44),pt(610,44),76,68,124)
  for(const y of [-563,565])m.block(pt(y,20),[86,90,40],72,6)
  beam(m,pt(0,66),pt(0,2353),51,76,151)
  m.block(pt(0,2354),[54,79,14],71,5)
  for(let i=0;i<4;i++)m.rod(pt(-37,2134+i*51),pt(-40,2134+i*51),10,68)
  for(const d of [-30,30]){
   m.block(pt(0,144,d),[10,254,151],127,4)
   for(const y of [-96,0,96])m.rod(pt(y,116,d),pt(y,116,d+Math.sign(d)*10),14,80)
  }
  m.block(pt(0,bar,-30),[10,74,134],99,4)
  for(const z of [bar-49,bar+49])m.rod(pt(0,z,25),pt(0,z,36),12,95)
 }
 m.group='handle'
 m.rod([-781,0,bar],[781,0,bar],15.875,94,'rail')
 m.audit={hands:arms.map(a=>a.hand),railHeight:bar,spacing:2*grip,knees:b.legs.map(l=>l.knee),hip:b.hip,flexion:arms[1].flex}
 return m
}
export function contact(v,t){
 const m=scene(v,t)
 // Only the central rail segment near the hands belongs in the contact view.
 m.meshes=m.meshes.filter(o=>o.tag!=='rail')
 m.group='handle'
 m.rod([-409,0,bar],[409,0,bar],15.875,94,'rail')
 return m
}
function inspect(v){
 let base=Infinity,max=0,wrist=0,clearance=Infinity,step=0,prev
 for(let i=0;i<=100;i++){
   const t=i/100,{b,arms}=rig(v,t)
   for(const a of arms){
    assert(len(sub(a.hand,[a.s*grip,0,bar]))<.01)
    max=Math.max(max,a.flex);wrist=Math.max(wrist,a.bend)
   }
   if(prev)step=Math.max(step,len(sub(prev,arms[0].elbow)))
   prev=arms[0].elbow
   if(i%5)continue
   const m=scene(v,t)
   checkBody(m)
   for(const o of m.meshes)if(['body','shorts','leg','shin'].includes(o.group))for(const p of o.verts){
    base=Math.min(base,p[2])
    clearance=Math.min(clearance,Math.hypot(p[1],p[2]-bar)-15.875)
   }
   for(const g of m.meshes.filter(o=>o.tag==='finger')){
    const d=Math.min(...g.verts.map(p=>Math.hypot(p[1],p[2]-bar)))
    assert(d<19&&d>9)
   }
 }
 const audit={samples:101,meshChecks:21,minSoleZ:base,maxElbow:max,maxWrist:wrist,clearance,maxStep:step}
 assert(base>0&&max<154&&wrist<=27&&clearance>0&&step<75,JSON.stringify(audit))
 return audit
}
export const validate=()=>Object.fromEntries(variants.map(v=>[v,inspect(v)]))

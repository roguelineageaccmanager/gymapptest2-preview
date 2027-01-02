import { X,Z,Model,add,sub,mul,rad } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { solveLeg,drawSeated } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { outlet } from '../mq0b/machine.mjs'
import { ensure,meshPoints } from '../pulldowns/quality.mjs'
import { idle,drawIdle } from '../singlecable/free.mjs'
import { audit,checkMotion,column } from '../reversecable/column.mjs'
import { suspended } from '../crosscable/scene.mjs'
import { openArm,checkCuffs } from '../crosscable/strap.mjs'

export const variants=['internal-handle','internal-cuff','seated-handle','seated-softhandle','seated-cuff']
export const views={
  full:{yaw:152,elevation:21,pad:1.074},
  detail:{yaw:131,elevation:17,groups:['body','arm','hand','band','link','lead','bar','shorts','leg']},
}
export const detailTime=()=>.53
const hip=[0,0,550],delta=mul(Z,936-hip[2])
const legs=[-1,1].map(s=>solveLeg(add(hip,X,s*94),s,{sole:[s*155,480,0],toe:[s*.065,1,0]}))
const across=(a,y)=>[Math.sin(a*rad)*Math.sqrt(1-y*y),y,-Math.cos(a*rad)*Math.sqrt(1-y*y)]
const horizontal=a=>[Math.sin(a*rad),Math.cos(a*rad),0]
const shoulder=s=>[s*197,0,hip[2]+534]
const lifted=idle(add(shoulder(-1),delta))
const resting={...lifted}
for(const k of ['S','wrist','elbow','hand'])resting[k]=sub(lifted[k],delta)

export function bench(m) {
  m.group='base'
  m.block([0,-384,409],[285,1050,76],76,27,.56)
  m.block([0,-384,363],[231,993,23],132,9,.64)
  m.block([0,-384,323],[84,1014,63],171,12,.54)
  for(const y of [-780,13]) {
    m.block([0,y,175],[91,89,294],165,16,.55)
    m.block([0,y,53],[410,91,60],167,12,.55)
    for(const s of [-1,1]) {
      m.block([s*184,y,23],[66,108,46],59,9,.61)
      m.rod([s*46,y,285],[s*51,y,285],13,112)
    }
  }
}

export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown seated setup '+v)
  const [action,id]=v.split('-'),inside=action==='internal'
  const o=outlet(inside?1049:1020,inside?765:236)
  const station=column(inside?-90:90,[0,inside?287:811,0])
  const S=shoulder(1)
  const u=inside?across(5,.12):across(12+90*t,.76-.49*t)
  const F=inside?horizontal(51-106*t):across(-12+90*t,.89-.44*t)
  const E=add(S,u,upper)
  const {a,part,contact}=suspended(m,station,o,S,E,F,id,1)
  return {parts:[part],contacts:[null,contact],p:{hip,lean:0,reach:0,drop:14,legs,arms:[resting,a],t}}
}
function model(v,t) {
  const m=new Model(),layer=new Model()
  const {p,parts,contacts}=geometry(v,t,m)
  bench(m)
  drawSeated(m,{...p,arms:[]})
  drawIdle(layer,lifted)
  for(const o of layer.meshes)m.meshes.push({...o,verts:o.verts.map(p=>sub(p,delta))})
  for(const l of layer.lines)m.lines.push({...l,path:l.path.map(p=>sub(p,delta))})
  if(v.endsWith('cuff'))openArm(m,p.arms[1])
  else arm(m,p.arms[1])
  m.pose=p
  m.audit={...audit(parts,contacts),cuff:parts[0].center??null,supportHeight:447}
  return m
}
export function scene(v,t) {
  const m=model(v,t)
  if(v.startsWith('seated')) {
    const flip=([x,y,z])=>[-x,y,z]
    for(const o of m.meshes) {
      o.verts=o.verts.map(flip)
      const f=o.faces.slice()
      for(let j=0;j<f.length;j+=3) {
        const tmp=f[j]
        f[j]=f[j+1]
        f[j+1]=tmp
      }
      o.faces=f
    }
    for(const l of m.lines)l.path=l.path.map(flip)
    m.audit.viewMirror=true
  }
  return m
}
export function validate() {
  const config={geometry,scene:model,detailTime}
  const a=checkMotion({...config,variants:variants.filter(v=>!v.endsWith('cuff'))})
  const b=checkCuffs({...config,variants:variants.filter(v=>v.endsWith('cuff'))})
  for(const id of variants) {
    const m=model(id,.5)
    ensure(meshPoints(m,'shorts').some(([x,y,z])=>Math.abs(x)<100&&Math.abs(y)<67&&Math.abs(z-447)<1),'seat contact')
  }
  return {samples:a.samples+b.samples,checks:[...a.checks,...b.checks]}
}

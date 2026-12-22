import { X,Model,add,sub,len,unit,cross,rad,spline,mix } from '../../renderer/geometry.mjs'
import { arm,leg } from '../../character/figure.mjs'
import { solveLeg,solveArm,drawSeated } from '../../character/articulated.mjs'
import { upper } from '../../poses/pulldown.mjs'
import { outlet } from '../mq0b/machine.mjs'
import { ensure } from '../pulldowns/quality.mjs'
import { audit,checkMotion,column } from '../reversecable/column.mjs'
import { suspended } from '../crosscable/scene.mjs'
import { openArm,checkCuffs } from '../crosscable/strap.mjs'

export const variants=['standing','lean'].flatMap(a=>['handle','softhandle','cuff'].map(id=>a+'-'+id))
export const views={
  full:{yaw:192,elevation:16,pad:1.074},
  detail:{yaw:209,elevation:12,groups:['brace','body','arm','hand','band','link','lead','bar','shorts']},
}
export const detailTime=()=>.46
const across=(a,y)=>[-Math.sin(a*rad)*Math.sqrt(1-y*y),y,-Math.cos(a*rad)*Math.sqrt(1-y*y)]
// The side upright of the MQ0B uses a 32 mm steel tube. Resolve the
// centreline on the same pair of rings as the actual curved frame.
function brace(S,o,station) {
  const edge=spline([[183,587,287],[217,532,296],[238,412,329],[238,386,407],
    [238,386,1820],[227,412,1940],[195,580,2197]].map(([x,y,z])=>station.point([x,y+o.y,z])))
  const [a,b]=edge.slice(14,16),hand=mix(a,b,.48),rail=unit(sub(b,a))
  return {...solveArm(S,1,{hand,rail,palm:-1,pole:[441,-48,1180],wristLimit:23}),rest:true}
}
export function geometry(v,t,m) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown lateral setup '+v)
  const [action,id]=v.split('-'),leaning=action==='lean'
  const hip=leaning?[-56,0,927]:[0,0,936]
  const station=column(-90,[0,424,0]),o=outlet(leaning?205:339,244)
  const theta=leaning?9*rad:0,u=Math.cos(theta),h=Math.sin(theta)
  const axis=([x,y,z])=>[x*u-z*h,y,z*u+x*h]
  const rotate=q=>add(hip,axis(sub(q,hip)))
  const S=s=>add(hip,axis([197*s,0,536]))
  const legs=[-1,1].map(s=>solveLeg(add(hip,X,s*94),s,{sole:[s*(leaning?128:175),-8,0],toe:[s*.08,1,0]}))
  const E=add(S(-1),axis(across(3+97*t,.31-.12*t)),upper)
  const F=axis(across(-23+99*t,.5-.07*t))
  const {a,part,contact}=suspended(m,station,o,S(-1),E,F,id,-1)
  const support=brace(S(1),o,station)
  return {parts:[part],contacts:[contact,null],rotate,p:{hip,lean:0,reach:0,drop:12,legs,arms:[a,support],t}}
}
export function scene(v,t) {
  const m=new Model(),body=new Model()
  const {p,parts,contacts,rotate}=geometry(v,t,m)
  drawSeated(body,{...p,arms:[],legs:[]})
  for(const q of body.meshes)m.meshes.push({...q,verts:q.verts.map(rotate)})
  for(const l of body.lines)m.lines.push({...l,path:l.path.map(rotate)})
  for(const l of p.legs)leg(m,l)
  if(v.endsWith('cuff'))openArm(m,p.arms[0])
  else arm(m,p.arms[0])
  arm(m,p.arms[1])
  // Inside the original 16 mm tube, preserve a short section of the
  // supporting rail when the rest of the frame is hidden for detail.
  const {hand,rail}=p.arms[1]
  m.group='brace'
  m.rod(add(hand,rail,-155),add(hand,rail,155),15.8,188)
  m.pose=p
  m.audit={...audit(parts,contacts),cuff:parts[0].center??null,support:p.arms[1].hand}
  return m
}
export function validate() {
  const config={geometry,scene,detailTime}
  const a=checkMotion({...config,variants:variants.filter(v=>!v.endsWith('cuff'))})
  const b=checkCuffs({...config,variants:variants.filter(v=>v.endsWith('cuff'))})
  for(const v of variants) {
    const m=scene(v,.5),{hand,rail}=m.pose.arms[1]
    for(const f of m.meshes.filter(o=>o.tag==='finger').slice(-5)) {
      const r=Math.min(...f.verts.map(p=>len(cross(sub(p,hand),rail))))
      ensure(r>11&&r<17.5,'support hand contact')
    }
    const edge=m.meshes.filter(q=>q.group==='frame').flatMap(q=>q.verts).filter(p=>len(sub(p,hand))<264)
    ensure(edge.filter(p=>Math.abs(len(cross(sub(p,hand),rail))-16)<.15).length>=32,'steel rail at support')
  }
  return {samples:a.samples+b.samples,checks:[...a.checks,...b.checks]}
}

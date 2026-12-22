import assert from 'node:assert/strict'
import { Model,X,Y,add,sub,dot,unit } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { solveArm } from '../../character/articulated.mjs'
import { stance,swing,both,sin,cos,blend,dist,avatar,checkBody,moveMeshes } from '../../library/athlete.mjs'
import { openArm } from '../crosscable/strap.mjs'
import { column } from '../reversecable/column.mjs'
import { cableAttachment } from '../accessories/cable.mjs'
import { outlet,checkRoute } from '../mq0b/machine.mjs'
import { checkFingers,avg } from '../pulldowns/quality.mjs'
import { close,rnd } from '../mg50/parts.mjs'
import { shoes } from '../mg50/shoes.mjs'

export const variants=['dead-handles','dead-bar','rdl-handle','through-rope','through-longrope','upright-bar','upright-rope']
export const views={
  full:{yaw:0,elevation:15,pad:1.074},
  detail:{yaw:0,elevation:14,groups:['body','shorts','arm','hand','bar','link','lead'],pad:1.105},
}
export const detailTime=v=>v.startsWith('through')?.61:v.startsWith('upright')?.41:.52
const turn=a=>([x,y,z])=>[x*cos(a)+y*sin(a),y*cos(a)-x*sin(a),z]
function singleStance(t) {
  const b=blend(9,65,t),k=blend(24,78,t)
  const hip=[0,-16-216*t,932-86*t]
  return stance({hip,lean:4+65*t,foot:s=>{
    if(s<0)return {sole:[-128,0,0],toe:Y,kneePole:[-163,442,384]}
    const kneePole=add(hip,[94,-434*sin(b),-434*cos(b)])
    const ankle=add(kneePole,[0,-435*sin(k),-435*cos(k)])
    const p=blend(5,54,t),normal=[0,sin(p),cos(p)]
    return {sole:add(ankle,normal,-76),toe:[0,cos(p),-sin(p)],normal,kneePole}
  }})
}
function setup(m,v,t) {
  const [action,id]=v.split('-')
  const pair=id==='handles',row=action==='upright',through=action==='through',single=action==='rdl'
  const rope=id.endsWith('rope'),fold=1-t
  const body=single?singleStance(t):row?stance({height:935,x:153}):
    through?stance({height:786+119*t,lean:62*fold,dy:-307*fold,foot:s=>({sole:[332*s,0,0],
      toe:[.32*s,1,0],kneePole:[s*618,294,480]})}):
    stance({height:615+317*t,lean:51*fold,dy:-305*fold,x:125})
  const S=body.S(1),y=single?blend(174,328,t):pair?68:through?blend(-228,174,t):row?201:blend(255,154,t)
  const w=single?242:pair?308:through?49:row?184:207
  const reach=through?647:646
  const h=row?blend(870,1370,t):S[2]-Math.sqrt(reach**2-(y-S[1])**2-(w-S[0])**2)
  const parts=[],contacts=[]
  if(pair||single) {
    for(const s of single?[1]:both) {
      const rail=pair?Y:X,hand=[s*w,y,h]
      const station=pair?column(-90*s,[0,y,0]):column(0,[w,0,0])
      const o=outlet(pair?721:875,238)
      const up=unit(sub(station.point([0,o.y,o.h]),hand))
      const q=station.attach(m,o,'handle',add(hand,up,118),up,rail,{side:s})
      q.contacts[0].palm=pair?-s:1
      contacts.push(...q.contacts)
      parts.push(q)
    }
  }else{
    const station=column(through?180:0),o=outlet(through?944:row?832:777,234)
    const target=[-w,y,h]
    const up=unit(sub(station.point([0,o.y,o.h]),[0,y,h]))
    const down=through?unit([0,1,.55*t-.84*fold]):unit([0,-1,-.12])
    const opts={spacing:2*w,spread:w,down}
    const proto=cableAttachment(null,id,[0,0,0],up,X,opts)
    const q=station.attach(m,o,id,sub(target,proto.contacts[0].hand),up,X,opts)
    if(rope)for(const c of q.contacts)c.palm=through?-c.s:c.s
    parts.push(q)
    contacts.push(...q.contacts)
  }
  const arms=both.map(s=>{
    if(single&&s===-1)return {...swing(body,s,[-.69,-.21,-.68],[-.62,.04,-.78],Y,1),rest:true}
    const c=contacts.find(c=>c.s===s)
    const pole=add(body.S(s),row?[s*613,163,145]:through?[s*37,389,-120]:[s*211,-442,-97])
    return solveArm(body.S(s),s,{...c,pole,wristLimit:row?32:22})
  })
  const yaw=single?111:through?-130:row?137:pair?156:119
  return {body,parts,contacts,arms,yaw,single,through}
}
function model(v,t) {
  const m=new Model(),st=setup(m,v,t)
  const {body,arms,single}=st
  avatar(m,body,[],t,{head:-body.lean*.32})
  for(const a of arms)if(a.rest)openArm(m,a);else arm(m,a)
  m.pose.arms=arms
  shoes(m,m.pose)
  if(single)assert.ok(arms[0].rest)
  return {m,st}
}
export function scene(v,t) {
  assert.ok(variants.includes(v))
  const {m,st}=model(v,t)
  const {arms,yaw,parts,through}=st,inset=t===detailTime(v)
  const origin=inset?avg(arms.filter(a=>!a.rest).map(a=>a.hand)):[0,0,0]
  if(inset&&through) {
    // Remove the overlapping near thigh from the attachment view only.
    for(const obj of [...m.meshes,...m.lines])if(obj.group==='shorts')obj.group='hidden'
  }
  const orient=turn(inset?(through?148:154):yaw),world=q=>add(orient(sub(q,origin)),X,inset||parts.length>1?0:through?-693:st.single?-411:-508)
  moveMeshes(m,world)
  const pos=q=>world(q).map(rnd)
  m.audit={outlets:parts.map(q=>q.run.o.h),eyes:parts.map(q=>pos(q.eye)),loadRise:parts.map(q=>rnd(q.run.lift)),
    contacts:arms.map(a=>a.rest?null:pos(a.hand)),feet:m.pose.legs.map(l=>pos(l.sole)),
    wristBend:arms.map(a=>rnd(a.bend)),kneeFlex:m.pose.legs.map(l=>rnd(l.flex)),inset}
  return m
}
function cableGap(m,parts) {
  let gap=Infinity
  for(const {eye,P}of parts) {
    const d=unit(sub(P,eye)),length=dist(P,eye)
    for(const o of m.meshes)if(['body','leg','shorts','shin','arm'].includes(o.group))for(const p of o.verts) {
      const k=Math.max(0,Math.min(length,dot(sub(p,eye),d)))
      gap=Math.min(gap,dist(p,add(eye,d,k))-(k<103?21:4))
    }
  }
  return gap
}
export function validate() {
  const checks=[]
  for(const v of variants) {
    let prev,travel,minStep=Infinity,margin=Infinity,elbow=0,bend=0,shoe=Infinity
    for(let i=0;i<=100;i++) {
      const {parts,arms,body,single}=setup(null,v,i/100)
      for(const q of parts) {
        checkRoute(q.run)
        for(const c of q.contacts)close(dist(c.hand,arms[(c.s+1)/2].hand),0)
      }
      bend=Math.max(bend,...arms.map(a=>a.bend))
      for(const a of arms) {
        close(dist(a.S,a.elbow),322)
        close(dist(a.elbow,a.wrist),267)
        close(dist(a.wrist,a.hand),67)
        if(prev)elbow=Math.max(elbow,dist(a.elbow,prev.arms[(a.s+1)/2].elbow))
      }
      for(const l of body.legs) {
        close(dist(l.hip,l.knee),434)
        close(dist(l.knee,l.ankle),435)
        if(!single||l.s===-1)close(l.sole[2],0)
      }
      const lift=parts[0].run.lift
      if(prev)minStep=Math.min(minStep,(single?-1:1)*(lift-prev.lift))
      if(!i)travel=-lift
      if(i===100)travel+=lift
      prev={lift,arms}
    }
    for(const t of [0,.25,detailTime(v),.75,1]) {
      const {m,st}=model(v,t)
      checkBody(m)
      checkFingers(m)
      const cables=m.meshes.filter(o=>o.group==='cable'),leads=m.meshes.filter(o=>o.group==='lead')
      for(const [j,obj]of cables.entries())close(dist(avg(obj.verts.slice(-16)),avg(leads[j].verts.slice(-24))),0)
      margin=Math.min(margin,cableGap(m,st.parts))
      const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
      for(const [j,o] of soles.entries()) {
        const height=Math.min(...o.verts.map(p=>p[2]))
        if(st.single&&j===1)shoe=Math.min(shoe,height)
        else close(height,0)
      }
    }
    assert.ok(margin>10&&minStep>0&&elbow<40&&bend<=33&&shoe>0,v+JSON.stringify({margin,minStep,elbow,bend,shoe}))
    checks.push({v,travel:rnd(travel),minStep:rnd(minStep),margin:rnd(margin),elbow:rnd(elbow),bend:rnd(bend),...(Number.isFinite(shoe)?{shoe:rnd(shoe)}:{})})
  }
  return {samples:variants.length*101,meshSamples:variants.length*5,checks}
}

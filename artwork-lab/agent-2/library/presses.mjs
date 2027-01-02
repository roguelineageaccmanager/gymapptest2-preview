// PG04, mm. +Y faces the feet. A fixed horizontal seat and two backrest stops.
import {Model,add,sub,mul,dot,len,unit,mix,X,Z} from '../../renderer/geometry.mjs'
import {avatar,both,cos,sin,moveMeshes,rotate,stance,swing} from '../../library/athlete.mjs'
import {scene as flatBench,references as pg04} from '../next/dbbench.mjs'
import {dumbbell} from '../next/weights.mjs'

const incline='incline dumbbell press', shoulder='dumbbell shoulder press'
const angles={[incline]:30,[shoulder]:85}
const shared='Technogym Pure PG04, seat at 0°. Pad dimensions, hinge and adjustment hardware are estimates from the manufacturer image. Both hands use matching fixed dumbbells with 30 mm grips. No mass is assigned.'
export const assumptions={
  [incline]:[shared,'Backrest at 30°. The existing pictures show the lowering phase from arms up to upper chest. The written guide describes the upward press first.'],
  [shoulder]:[shared,'Backrest at 85°. The seated press starts at shoulder height with palms forward. The inner end caps meet overhead.']
}
export const references=Object.fromEntries(Object.keys(angles).map(id=>[id,pg04.slice(0,3)]))

const seat=450,hinge=[0,-67,409],face=seat-hinge[2]
// Reuse the flat study’s exact chassis, including its wheels, feet and transport grip.
const chassis=flatBench(0).meshes.filter(o=>o.group==='base')
function bench(m,angle){
  m.meshes.push(...structuredClone(chassis))
  const at=(x,d,h)=>add(hinge,rotate([x,-d,h],angle))
  const pivot=(p,r)=>{
    m.rod(add(p,X,-82),add(p,X,82),r,145)
    for(const s of both){
      m.rod(add(p,X,s*81),add(p,X,s*88),r*.69,208)
      m.rod(add(p,X,s*88),add(p,X,s*90),r*.28,71)
    }
  }
  const cushion=(model,y,z,length,w)=>{
    model.group='pad'
    model.block([0,y,z-84],[164,length-34,35],151,6)
    model.block([0,y,z-65],[w-12,length-12,16],70,7)
    model.block([0,y,z-30],[w,length,60],99,19,.25,'pad')
  }
  m.group='frame'
  m.block([0,110,258],[78,292,75],134,7)
  const back=new Model()
  for(const s of both){
    const x=s*62,base=[x,-302,76],stop=at(x,474,-91)
    // Paired support arms, collars and the two side plates at the seat hinge.
    m.tube([base,mix(base,stop,.58)],[21,35],148,X,.38)
    m.tube([mix(base,stop,.55),mix(base,stop,.61)],[24,38],96,X,.38)
    m.tube([mix(base,stop,.59),stop],[16,27],184,X,.38)
    m.tube([[x,-32,241],[x,-50,323],[x,-67,386]],[16,32],125,X,.38)
    m.block([x,132,327],[27,265,62],114,6)
    back.block([x,-435,-76],[27,804,46],113,6)
    back.tube([[x,-78,-78],[x,-20,-78],rotate([x,0,-36],-angle)],[14,20],132,X,.4)
  }
  pivot([0,-302,76],37)
  pivot([0,-67,373],24)
  pivot([0,104,323],24)
  pivot(at(0,474,-91),25)
  for(const [x,y,z] of [at(78,474,-91),[78,156,311]]){
    m.tube([[x,y,z],[113,y,z],[126,y,z-15],[126,y+21,z-49],[126,y+104,z-49]],7,190,X)
    m.rod([126,y+29,z-49],[126,y+105,z-49],13,207)
  }
  cushion(m,154,seat,340,282)
  cushion(back,-454,face,910,300)
  moveMeshes(back,p=>add(hinge,rotate(p,angle)))
  m.meshes.push(...back.meshes)
}

export function press(id,t){
  const angle=angles[id],high=id===shoulder
  if(!angle)throw Error('Unknown press '+id)
  const up=rotate(Z,angle-90),normal=rotate(Z,angle)
  // Solve the hip against both pad planes. A small shoulder lift follows the upright press.
  const z=seat+103,y=hinge[1]+(face+105-(z-hinge[2])*cos(angle))/sin(angle)
  const b=stance({hip:[0,y,z],lean:angle-90,drop:high?-26*t*t:0,foot:s=>({
    sole:[s*257,y+413,0],toe:unit([s*.18,1,0]),kneePole:[s*304,y+450,1030]
  })})
  const arms=both.map(s=>{
    const f=high?1-t:t,az=high?17:31
    // The upper arm swings in the scapular plane. The forearm stacks at both ends.
    const out=[s*cos(az),sin(az),0]
    const top=high?-Math.asin(31/(322*cos(az)))*180/Math.PI:5
    const a=top+((high?115:123)-top)*f
    const u=rotate(add(mul(out,sin(a)),Z,cos(a)),high?6.8*(1-f):0)
    const fore=add(Z,out,-.185*Math.sin(Math.PI*f))
    const twist=high?6*f:8
    return swing(b,s,u,fore,[cos(twist),s*sin(twist),0],1)
  })
  const m=avatar(new Model(),b,arms,t)
  const gap=p=>dot(sub(p,hinge),normal)-face
  // Place the occiput and upper back against the inclined cushion in its own frame.
  moveMeshes(m,p=>{
    const a=Math.max(0,Math.min(1,(dot(sub(p,b.hip),up)-554)/148))
    return add(p,normal,-Math.min(gap(p)+.8,(high?69.8:67.5)*a*a*(3-2*a)))
  },['body'])
  moveMeshes(m,p=>{
    const q=add(p,normal,Math.max(0,-.8-gap(p)))
    q[2]=Math.max(q[2],seat-.8)
    return q
  },['shorts','leg'])
  for(const item of m.meshes)if(item.tag==='finger'){
    const {hand,rail}=arms[item.verts[0][0]>0?1:0]
    item.verts=item.verts.map(p=>{
      const c=add(hand,rail,dot(sub(p,hand),rail)),d=sub(p,c),r=len(d)
      return r<22?add(c,mul(d,Math.max(14.9,r-.55*(22-r)/7)/r)):p
    })
  }
  bench(m,angle)
  for(const arm of arms)dumbbell(m,arm,'medium')
  m.support={seat,hinge,angle,up,normal,face}
  return m
}

import {Model,add,sub,dot,cross,unit,len,X,Y,rad,spline} from '../../renderer/geometry.mjs'
import { solveSeated } from '../../character/articulated.mjs'
import { runner } from '../treadmill/runner.mjs'
const sides=[-1,1]
const pitch=39*rad
const toe=[0,Math.cos(pitch),Math.sin(pitch)],normal=[0,-toe[2],toe[1]]
const feet=sides.map(s=>({sole:[s*135,55,326],toe,normal}))
const outlet=[0,811,824],seat=457
const fade=(u,start,end)=>{
  const t=Math.max(0,Math.min(1,(u-start)/(end-start)))
  return t*t*(3-2*t)
}
export const variants=['row']
export const hasDetail=false
export const views={full:{yaw:117,elevation:16,roll:-3.4,pad:1.074}}
export function motion(t){
  // Legs initiate, the trunk opens, then the elbows draw behind the ribs.
  const leg=fade(t,-.06,.57),swing=fade(t,.37,.84),pull=fade(t,.69,1)
  const hip=[0,-425-405*leg,seat+103],lean=16-40*swing
  const S=add(hip,[0,Math.sin(lean*rad),Math.cos(lean*rad)],548)
  const reach=24-45*pull,drop=24
  const z=859+28*swing-27*pull
  const extended=S[1]+reach+Math.sqrt(652**2-(S[2]-drop-z)**2-(215-197)**2)
  const center=[0,extended*(1-pull)+(hip[1]+20)*pull,z]
  const hands=sides.map(s=>({hand:add(center,X,s*215),rail:X,palm:1,pole:add(hip,[s*373,-474,91])}))
  const p=solveSeated({hip,lean,reach,drop,hands,feet,t})
  p.ties=[]
  return {p,center}
}
function frame(m){
  m.group='base'
  for(const y of [-1045,960]){
    m.tube([[-299,y,28],[299,y,28]],[32,24],139,Y,.38)
    for(const s of sides)m.block([s*262,y,9],[83,82,18],61,7)
  }
  m.group='frame'
  m.tube([[0,-1045,39],[0,-795,350]],[47,52],181,X,.39)
  m.tube([[0,960,39],[0,533,454]],[54,59],180,X,.43)
  m.tube([[0,-1190,355],[0,650,355]],[53,48],162,X,.32)
  m.tube([[0,-1185,399],[0,-92,399]],[46,12],202,X,.32)
  m.block([0,-1183,361],[114,53,122],111,15)
  m.tube([[0,79,426],[0,796,776]],[64,65],178,X,.43)
  m.tube([[0,548,413],[0,864,621]],[91,145],145,X,.43)
  for(const s of sides){
    m.rod([s*251,984,37],[s*285,984,37],35,60)
    m.rod([s*285,984,37],[s*289,984,37],16,161)
  }
  const rotor=[0,994,769]
  m.rod(add(rotor,X,-158),add(rotor,X,158),246,147)
  for(const s of sides){
    const P=x=>add(rotor,X,s*x)
    m.rod(P(157),P(168),231,93)
    m.rod(P(167),P(174),201,115)
    m.rod(P(173),P(177),165,100)
    m.rod(P(176),P(180),35,135)
  }
  m.block([0,850,824],[91,114,97],95,15,.55)
  m.tube(spline([[0,861,910],[0,709,982],[0,524,1054],[0,523,1114]],4),[27,19],148,X,.57)
  m.block([0,517,1127],[226,45,158],131,14,.32)
  m.block([0,493,1129],[193,8,121],67,5,.32)
  m.block([0,551,1212],[38,39,133],103,11)
  m.rod([-53,545,1268],[53,545,1268],11,83)
  m.rod([0,161,447],[0,124,526],37,100)
  for(const {sole} of feet){
    const P=(d,x,z)=>add(add(add(sole,toe,d),normal,z),X,x)
    m.rod([0,87,334],P(40,0,-31),30,115)
    m.skin([-88,-67,207,225].map(d=>[...P(d,0,-16),d===-88||d===225?54:69,16]),X,normal,116,.36,28,'platform')
    m.rod(P(-78,-62,21),P(-78,62,21),11,79)
    for(const s of sides)m.tube([P(-75,s*58,21),P(-31,s*58,1)],12,84)
    const shape=[[-61,-8],[-59,33],[-43,61],[-20,75],[18,75],[46,58],[60,26],[61,-9]]
    m.tube(spline(shape.map(([x,z])=>P(81,x,z)),3),[21,5],87,toe,.53)
  }
}
export function scene(variant,t){
  if(variant!=='row')throw Error('Unknown Skillrow mode')
  const m=new Model(),{p,center}=motion(t),y=p.hip[1]
  frame(m)
  m.group='seat'
  m.block([0,y,409],[162,178,34],82,12)
  m.block([0,y,436],[289,232,42],112,21,.58)
  m.group='cable'
  m.rod(outlet,center,5,39)
  m.group='link'
  m.rod(center,add(center,unit(sub(outlet,center)),46),14,112)
  m.rod([-151,center[1],center[2]],[151,center[1],center[2]],16,112)
  m.group='bar'
  for(const {hand} of p.arms)m.rod(add(hand,X,-71),add(hand,X,71),16.5,65,'rail-grip')
  runner(m,p)
  if(p.lean<0){
    const base=add(p.hip,[0,Math.sin(p.lean*rad),Math.cos(p.lean*rad)],650)
    const upright=q=>{
      const [x,y,z]=sub(q,base), a=(-p.lean+1)*rad*Math.min(1,Math.max(0,(z+86)/88))
      return add(base,[x,y*Math.cos(a)+z*Math.sin(a),z*Math.cos(a)-y*Math.sin(a)])
    }
    for(const o of m.meshes)if(o.group==='body')o.verts=o.verts.map(upright)
    for(const l of m.lines)if(l.group==='body')l.path=l.path.map(upright)
  }
  m.audit={machine:'DJR0NDT',outlet,center,seatY:y}
  return m
}
const distance=(a,b)=>len(sub(a,b))
const range=a=>[Math.min(...a),Math.max(...a)].map(n=>Number(n.toFixed(3)))
function ensure(ok,why){if(!ok)throw Error(why)}
export function validate(){
  const knees=[],elbows=[],wrists=[],lengths=[],ankles=[],steps=[]
  let maxError=0,prev
  const exact=(a,b)=>{maxError=Math.max(maxError,Math.abs(a-b))}
  const endpoints=[scene('row',0),scene('row',1)]
  const stamp=m=>JSON.stringify(m.meshes.filter(o=>['frame','base'].includes(o.group)))
  ensure(stamp(endpoints[0])===stamp(endpoints[1]),'Skillrow frame')
  for(const m of endpoints){
    const digits=m.meshes.filter(o=>o.tag==='finger')
    ensure(digits.length===10,'hand geometry')
    const pts=m.meshes.filter(o=>['body','leg'].includes(o.group)).flatMap(o=>o.verts)
    ensure(Math.min(...pts.map(v=>len(cross(sub(v,m.audit.center),X))))>16,'handle clearance')
    const seatTop=Math.max(...m.meshes.filter(o=>o.group==='seat').flatMap(o=>o.verts.map(p=>p[2])))
    exact(m.pose.hip[2]-seatTop,103)
  }
  for(let i=0;i<=100;i++){
    const {p,center}=motion(i/100)
    const length=distance(center,outlet)
    if(i)ensure(length>lengths.at(-1),'tether payout')
    lengths.push(length)
    for(const [j,l] of p.legs.entries()){
      exact(distance(l.hip,l.knee),434)
      exact(distance(l.knee,l.ankle),435)
      exact(distance(l.sole,feet[j].sole),0)
      for(const q of [l.heel,l.tip])exact(dot(sub(q,l.sole),normal),0)
      const a=p.arms[j]
      exact(distance(a.S,a.elbow),322)
      exact(distance(a.elbow,a.wrist),267)
      exact(distance(a.wrist,a.hand),67)
      exact(distance(a.hand,add(center,X,a.s*215)),0)
      knees.push(l.flex)
      elbows.push(a.flex)
      wrists.push(a.bend)
      ankles.push(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad)
      if(prev)steps.push(distance(a.elbow,prev.arms[j].elbow),distance(l.knee,prev.legs[j].knee))
    }
    prev=p
  }
  ensure(maxError<.001&&Math.max(...steps)<45,'contact and continuity')
  ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145&&Math.max(...wrists)<24,'arm limits')
  ensure(Math.min(...knees)>10&&Math.max(...knees)<130&&Math.min(...ankles)>60&&Math.max(...ankles)<125,'leg limits')
  return {samples:101,maxError,elbowDegrees:range(elbows),kneeDegrees:range(knees),wristDegrees:range(wrists),
    ankleDegrees:range(ankles),tetherMm:range(lengths),maxJointStepMm:Math.max(...steps)}
}

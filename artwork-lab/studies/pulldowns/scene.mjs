import { Model, X, Z, add, sub, dot, len, unit, mix, rad } from '../../renderer/geometry.mjs'
import { solveArm } from '../../character/articulated.mjs'
import { torso, pelvis, arm, leg } from '../../character/figure.mjs'
import { pose } from '../../poses/pulldown.mjs'
import { machine, cable } from '../../machines/mnlc.mjs'
import { attachment } from './handles.mjs'
import { drawRest, restPose } from './rest.mjs'
import { avg, ensure, checkArms, checkFingers, clearance, meshPoints } from './quality.mjs'

export const variants=['neutralhandle','mediumhandle','widehandle','ergowideover','vbar','handle','softhandle']
export const views={
  full:{yaw:-35,elevation:23,pad:1.075},
  detail:{yaw:0,elevation:60,t:.062,groups:['body','arm','hand','bar','link','lead','support']},
}
const legs=pose('overhand',0).legs
const unilateral=id=>id==='handle'||id==='softhandle'
const fixedArm=restPose()
const reach=(s,t)=>[s*(192+10*t),-221-12*t,1134-41*t]
const distance=(a,b)=>len(sub(a,b))

// Use the original two fixed sheaves. A one-arm draw adds a lateral
// component only beyond the outlet. The projected tangent is unchanged.
function route(center) {
  const planar=[0,center[1],center[2]]
  const run=cable(planar)
  const extra=distance(run.P,center)-distance(run.P,planar)
  run.lift+=extra
  run.A=add(run.A,Z,extra)
  run.points[0]=run.A
  run.eye=center
  run.up=unit(sub(run.P,center))
  run.points[run.points.length-1]=add(center,run.up,141)
  return {run,planar,extra}
}
function station(m,r,single) {
  const {run,planar,extra}=r
  machine(m,planar)
  if(!single)return
  m.cable=run
  m.meshes=m.meshes.filter(o=>o.group!=='lead'&&o.group!=='cable')
  for(const o of m.meshes) {
    if(o.tag==='load')o.verts=o.verts.map(p=>add(p,Z,extra))
    // Let the close view retain the real pad beneath the resting hand.
    if(o.group==='frame'&&o.verts.every(([x,y,z])=>Math.abs(x)<290&&Math.abs(y-167)<67&&Math.abs(z-660)<67))
      o.group='support'
  }
  const joint=add(run.eye,run.up,Math.min(295,distance(run.P,run.eye)))
  m.group='cable'
  m.tube([...run.points.slice(0,-1),joint],3.8,37,X,1,12)
  m.group='lead'
  m.rod(run.points.at(-1),joint,3.8,37)
}
function local(id,t,z) {
  const single=unilateral(id),v=id==='vbar'
  const center=single?[-58-142*t,-6-32*t**3,z]:
    [0,15*Math.sin(Math.PI*t)-(v?70:id==='neutralhandle'?30:42)*t**4,z]
  const line=route(center)
  const turn=single?-50*t*rad:0
  const right=[Math.cos(turn),Math.sin(turn),0]
  return {center,line,right,parts:attachment(null,id,center,line.run.up,right,-1)}
}
const tops={}
for(const id of variants) {
  let lo=1530, hi=1940
  for(let i=0;i<32;i++) {
    const z=(lo+hi)/2
    const {parts:{contacts:[{hand}]}}=local(id,0,z)
    if(distance(hand,reach(-1,0))>644)hi=z
    else lo=z
  }
  tops[id]=(lo+hi)/2
}
const bottoms={neutralhandle:1200,mediumhandle:1250,widehandle:1250,
  ergowideover:1170,vbar:1128,handle:1220,softhandle:1260}
function guide(id,s,t) {
  const w=id==='widehandle',e=id==='ergowideover',v=id==='vbar'
  if(unilateral(id))return mix([s*262,-20,1360],[s*315,-238,762],t)
  const side=w?450:e?387:v?245:308
  return mix([s*side,e?-53:-20,1340],[s*(v?288:side),e?-224:v?-163:-174,762],t)
}
export function geometry(id,t) {
  if(!variants.includes(id)||!(t>=0&&t<=1))throw Error('Unknown MNLC setup or travel')
  const config=local(id,t,tops[id]*(1-t)+bottoms[id]*t)
  const arms=config.parts.contacts.map(c=>solveArm(reach(c.s,t),c.s,{...c,pole:guide(id,c.s,t),wristLimit:23}))
  if(unilateral(id))arms.push(fixedArm)
  return {...config,pose:{arms,legs,grip:id,t,center:config.center}}
}
export function scene(id,t) {
  const {center,line,right,pose:p}=geometry(id,t)
  const m=new Model()
  station(m,line,unilateral(id))
  const parts=attachment(m,id,center,line.run.up,right,-1)
  torso(m,t)
  pelvis(m)
  for(const l of legs)leg(m,l)
  for(const a of p.arms)if(a.rest)drawRest(m,a)
  else arm(m,a)
  m.pose=p
  m.audit={center,eye:parts.eye,lead:parts.lead,contacts:parts.contacts.map(c=>c.hand),
    loadRise:line.run.lift,rest:unilateral(id)?fixedArm.hand:null}
  return m
}
function inspect(m) {
  checkFingers(m)
  const cableEnd=meshPoints(m,'cable').slice(-12)
  const lead=meshPoints(m,'lead')
  ensure(distance(avg(cableEnd),avg(lead.slice(24)))<.001,'cable seam')
  ensure(distance(avg(lead.slice(0,24)),m.audit.lead)<.001,'cable stop')
  for(const s of [-1,1]) {
    const points=meshPoints(m,'leg').filter(([x])=>x*s>0)
    ensure(Math.min(...points.map(p=>p[2]))===0&&Math.max(...points.map(p=>p[1]))<520,'feet')
    const thigh=points.filter(([x,y,z])=>Math.abs(x)>75&&Math.abs(x)<275&&z>400&&Math.abs(y-167)<70)
    ensure(Math.abs(Math.min(...thigh.map(([,y,z])=>Math.hypot(y-167,z-660)))-65)<1,'restraint contact')
  }
  if(m.audit.rest) {
    for(const o of m.meshes.filter(o=>o.group==='hand').slice(-6)) {
      const d=Math.min(...o.verts.map(([,y,z])=>Math.hypot(y-167,z-660)-65))
      ensure(Math.abs(d)<1,'resting palm or digit off roller')
    }
  }
}
export function validate() {
  const checks=[]
  for(const id of variants) {
    const flex=[],bend=[],lift=[]
    let prev,step=0,error=0,tangent=0,gap=Infinity,span
    const initial=scene(id,0)
    const body=meshPoints(initial,'body')
    for(const m of [initial,scene(id,views.detail.t),scene(id,1)])inspect(m)
    for(let i=0;i<=100;i++) {
      const {line,parts,pose:p}=geometry(id,i/100)
      const arms=checkArms(p,parts.contacts,prev)
      step=Math.max(step,arms.step)
      error=Math.max(error,arms.err,distance(parts.lead,line.run.points.at(-1)))
      prev=p
      flex.push(...p.arms.map(a=>a.flex));bend.push(...p.arms.map(a=>a.bend))
      const {up,P,A,B,pivots,points}=line.run
      tangent=Math.max(tangent,Math.abs(dot(up,unit(sub(P,pivots[1])))))
      gap=Math.min(gap,clearance(body,line.run))
      ensure(i===0||line.run.lift>lift.at(-1),'load reversal')
      ensure(A[2]<B[2]&&distance(P,p.center)>235,'travel')
      lift.push(line.run.lift)
      const length=points.slice(1).reduce((sum,q,j)=>sum+distance(q,points[j]),0)
      if(!i)span=length
      error=Math.max(error,Math.abs(length-span))
    }
    ensure(tangent<.00001&&error<.01&&gap>0,id+' route or clearance')
    checks.push({id,samples:101,start:tops[id],lift:[lift[0],lift.at(-1)],flex:[Math.min(...flex),Math.max(...flex)],
      wrist:Math.max(...bend),step,tangent,minBodyToLinkMm:gap,maxErrorMm:error})
  }
  return {samples:variants.length*101,checks}
}

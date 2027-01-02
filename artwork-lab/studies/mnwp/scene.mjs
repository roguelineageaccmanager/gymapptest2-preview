import { X,Model,add,sub,len,mix,unit,rad,dot } from '../../renderer/geometry.mjs'
import { solveLeg,solveArm,drawSeated } from '../../character/articulated.mjs'
import { cableAttachment } from '../accessories/cable.mjs'
import { machine,route,seatZ,feet } from './machine.mjs'
import { restPose,drawRest } from './rest.mjs'
import { checkArms,checkFingers,meshPoints,avg,ensure } from '../pulldowns/quality.mjs'

export const variants=['neutralhandle','mediumhandle','widehandle','overhand','underhand','rope','handle','softhandle']
export const views={
  full:{yaw:-126,elevation:27,pad:1.079},
  detail:{yaw:0,elevation:80,t:.13,groups:['arm','hand','body','bar','link','lead','shorts','leg']},
}

const single=v=>v==='handle'||v==='softhandle'
const straight=v=>v==='overhand'||v==='underhand'
const hip=[0,0,seatZ+103]
const legs=feet.map((f,i)=>solveLeg(add(hip,X,(2*i-1)*94),2*i-1,f))
const height={neutralhandle:104,mediumhandle:120,widehandle:145,overhand:0,underhand:0,
  rope:160,handle:118,softhandle:158}
const distance=(a,b)=>len(sub(a,b))

function shoulder(s,t,rest=false) {
  return [s*197,rest?-15:25-51*t,hip[2]+548-(rest?18:12+15*t)]
}
function mount(v,t,y) {
  const sg=single(v)
  const targetZ=(v==='rope'?57:0)+(v==='widehandle'?945:903)*(1-t)+(v==='widehandle'?866:812)*t
  const pitch=unit([0,1070-y,555-targetZ])
  const p=[sg?-83-133*t:0,y,targetZ]
  const center=add(p,pitch,height[v])
  const run=route(center)
  const angle=sg?90*t**2.5*rad:0
  const right=[Math.cos(angle),0,Math.sin(angle)]
  const opts={palm:v==='underhand'?-1:1,side:-1,spread:94+65*t,down:[0,0,-1]}
  const id=straight(v)?'bar':v
  const parts=cableAttachment(null,id,center,run.up,right,opts)
  return {center,run,right,opts,id,parts}
}
const start={}
for(const v of variants) {
  let lo=350,hi=740
  for(let i=0;i<32;i++) {
    const y=(lo+hi)/2
    const {parts:{contacts:[{hand}]}}=mount(v,0,y)
    if(distance(hand,shoulder(-1,0))>646)hi=y
    else lo=y
  }
  start[v]=(lo+hi)/2
}
const finish={neutralhandle:176,mediumhandle:157,widehandle:156,overhand:175,underhand:182,
  rope:140,handle:170,softhandle:170}

export function geometry(v,t) {
  if(!variants.includes(v)||!(t>=0&&t<=1))throw Error('Unknown cable row or travel')
  const config=mount(v,t,start[v]*(1-t)+finish[v]*t)
  const wide=v==='widehandle'
  const arms=config.parts.contacts.map(c=>{
    const {s}=c
    const pole=straight(v)?mix([s*(v==='overhand'?294:220),253,831],[s*(v==='overhand'?330:254),-289,800],t):single(v)?mix([s*248,253,854],[s*326,-271,747],t):mix([s*(wide?470:276),253,854],[s*(wide?492:298),-271,747],t)
    return solveArm(shoulder(s,t),s,{...c,pole,wristLimit:single(v)?24.5:23})
  })
  const reach=arms.map(a=>a.S[1])
  const drop=arms.map(a=>hip[2]+548-a.S[2])
  if(single(v)) {
    reach.push(-15)
    drop.push(18)
    arms.push(restPose(shoulder(1,t,true)))
  }
  return {...config,p:{arms,legs,hip,lean:0,reach,drop,t}}
}
export function scene(v,t) {
  const {p,id,center,run,right,opts}=geometry(v,t)
  const m=new Model()
  machine(m,run)
  const parts=cableAttachment(m,id,center,run.up,right,opts)
  drawSeated(m,{...p,arms:p.arms.filter(a=>!a.rest)})
  if(single(v))drawRest(m,p.arms[1])
  m.pose=p
  m.audit={center,eye:parts.eye,lead:parts.lead,contacts:parts.contacts.map(c=>c.hand),loadRise:run.lift,feet:p.legs.map(l=>l.sole),rest:single(v)?p.arms[1].hand:null}
  return m
}
function inspect(m) {
  checkFingers(m)
  const cableEnd=meshPoints(m,'cable').slice(-16)
  const lead=meshPoints(m,'lead')
  ensure(distance(avg(cableEnd),avg(lead.slice(24)))<.001,'cable seam')
  ensure(distance(avg(lead.slice(0,24)),m.audit.lead)<.001,'cable stop')
  const plates=m.meshes.filter(o=>o.tag==='footplate')
  for(const [i,l] of legs.entries()) {
    const {toe,normal,sole}=l
    const front=avg(plates[i].verts.slice(-44))
    const shoes=meshPoints(m,'shin').filter(([x])=>l.s*x>0)
    const solePoints=shoes.filter(p=>Math.abs(dot(sub(p,sole),normal))<.001)
    ensure(shoes.every(p=>dot(sub(p,front),normal)>-.001),'shoe through footplate')
    ensure(solePoints.length>6&&solePoints.every(p=>Math.abs(dot(sub(p,front),toe))<156&&Math.abs(p[0]-front[0])<76),'footplate edges')
    ensure(solePoints.some(p=>dot(sub(p,front),toe)<-125)&&solePoints.some(p=>dot(sub(p,front),toe)>125),'heel or toe contact')
    ensure(Math.abs(distance(l.knee,l.hip)-434)<.001&&Math.abs(distance(l.ankle,l.knee)-435)<.001,'leg lengths')
  }
}
function slotMargin(r) {
  const u=unit([0,.66,.76]),n=[0,-u[2],u[1]]
  const gaps=[]
  for(const depth of [0,-50]) {
    const g=add([0,955,569],n,depth)
    const k=dot(sub(g,r.lead),n)/dot(r.up,n)
    const hit=add(r.lead,r.up,k)
    ensure(k>0,'stop in outlet')
    gaps.push(48.5-Math.abs(hit[0])-3.8,133-dot(sub(hit,g),u)-3.8)
  }
  return Math.min(...gaps)
}
export function validate() {
  const checks=[]
  for(const id of variants) {
    const flex=[],bend=[],lift=[]
    let prev,span,tangent=0,gap=Infinity,step=0,error=0,routeError=0
    for(const t of [0,views.detail.t,1])inspect(scene(id,t))
    for(let i=0;i<=100;i++) {
      const {center,parts,run,p}=geometry(id,i/100)
      const arms=checkArms(p,parts.contacts,prev)
      step=Math.max(step,arms.step)
      error=Math.max(error,arms.err,distance(parts.lead,run.lead))
      prev=p
      flex.push(...p.arms.map(a=>a.flex));bend.push(...p.arms.map(a=>a.bend))
      tangent=Math.max(tangent,Math.abs(dot(run.up,unit(sub(run.contact,run.axle)))))
      gap=Math.min(gap,slotMargin(run))
      ensure(i===0||run.lift>lift.at(-1),'load reversal')
      ensure(run.head[2]<1610&&run.free>272,'travel')
      lift.push(run.lift)
      const length=run.path.slice(1).reduce((sum,q,j)=>sum+distance(q,run.path[j]),0)+run.free
      if(!i)span=length
      routeError=Math.max(routeError,Math.abs(length-span))
      if(id==='rope')for(const c of parts.contacts)
        ensure(Math.abs(distance(c.start,add(center,X,c.s*19))-183)<.001,'equal rope tails')
    }
    ensure(tangent<.00001&&error<.001&&routeError<.02&&gap>0,id+' route or clearance')
    checks.push({id,samples:101,start:start[id],lift:[lift[0],lift.at(-1)],flex:[Math.min(...flex),Math.max(...flex)],
      wrist:Math.max(...bend),step,tangent,minSlotMarginMm:gap,maxErrorMm:error,routeErrorMm:routeError})
  }
  return {samples:variants.length*101,checks}
}

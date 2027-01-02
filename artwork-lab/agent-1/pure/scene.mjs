// Pure Strength independent press family. Coordinates in mm from seat centre.
// +Y is the athlete's front. Rails, horns and elbows share rigid lever transforms.
import assert from 'node:assert/strict'
import {X,Y,Z,rad, Model, unit, dot, add, sub, mul, len, cross, spline, mix} from '../../renderer/geometry.mjs'
import {solveSeated, drawSeated} from '../../character/articulated.mjs'
import {shoes,supportHead} from '../../studies/mg50/shoes.mjs'
import {tilt,pad,beam} from '../../studies/mg50/parts.mjs'
const config={
 MG05:{seat:538,lean:-17,pivot:[587,34,1681],axis:[1,.376,0],head:[399,488,1393],root:[575,54,948],hand:[356,21,925],rail:[1,.264,.14],start:9,end:46,peg:391,base:575},
 MG10:{seat:565,lean:-28,pivot:[522,20,1733],axis:[1,.617,0],head:[315,353,1382],root:[612,-141,772],hand:[456,-141,821],rail:[1,-.314,-.61],start:7,end:41,peg:405,base:614},
 MG15:{seat:453,lean:-16,pivot:[526,-538,1637],axis:[1,.236,.163],head:[514,45,1213],root:[511,45,922],hand:[335,18,878],rail:[1,.145,.28],start:8,end:48,peg:360,base:642},
 MG35:{seat:397,lean:-8,pivot:[284,-930,1390],axis:[1,0,.165],head:[326,-329,1368],root:[332,-78,1131],hand:[343,54,1104],rail:[1,-.115,.115],start:5,end:35,peg:415,base:530}
}
export const variants=Object.keys(config).flatMap(k=>[k,k+'Single']).concat(['MG35Neutral'])
export const fitGroup=v=>v.slice(0,4)
export const views={full:{yaw:65,elevation:32,roll:0,pad:1.074},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','grip','rest'],pad:1.095}}
export const detailTime=()=>.61
const sides=[-1,1]
const loadDiameter=450 // mm, illustrative full-size 20 kg plate
const seatCrown=3 // cushion top meets the frozen athlete's pelvis
const P=(s,[x,y,z])=>[x*s,y,z]
function lever(v,s,t){
 const code=fitGroup(v),spec=config[code]
 const {start,end}=spec
 const active=s===1||!v.endsWith('Single')
 const pivot=P(s,spec.pivot)
 const axis=unit([1,s*spec.axis[1],s*spec.axis[2]])
 const a=(active?start+t*(end-start):0)*rad
 const rotate=v=>add(add(mul(v,Math.cos(a)),cross(axis,v),Math.sin(a)),axis,dot(axis,v)*(1-Math.cos(a)))
 const map=p=>add(pivot,rotate(sub(P(s,p),pivot)))
 const bar={hand:map(spec.hand),rail:rotate(unit([1,s*spec.rail[1],s*spec.rail[2]])),palm:1}
 const side={hand:map([470,-11,1134]),rail:rotate(unit([0,-1,.18])),palm:-s}
 const grip=v==='MG35Neutral'?side:bar
 const head=map(spec.head),root=map(spec.root),out=rotate(unit([s,code==='MG35'?0:spec.axis[1],0]))
 return {s,t,active,code,pivot,axis,angle:a,rotate,map,head,root,out,bar,side,grip,horn:add(head,out,102)}
}
export function assembly(v,t){
 const code=fitGroup(v),spec=config[code],{seat,lean}=spec,hip=[0,0,seat+106]
 const arms=sides.map(s=>lever(v,s,t)),overhead=code==='MG35'
 const reach=arms.map(l=>l.active?10+35*t:4)
 const drop=arms.map(l=>l.active?(overhead?-16-25*t:14-14*t):23)
 const feet=sides.map(s=>({sole:[s*194,spec.peg,0],normal:Z,toe:unit([s*.14,1,0]),kneePole:[s*247,415,545]}))
 const hands=arms.map(l=>l.active?{...l.grip,pole:[l.s*(overhead?650:498),overhead?204:-325,seat+106],wristLimit:23}
   :{hand:[-190,code==='MG10'?209:249,({MG05:702,MG10:733,MG15:659,MG35:634})[code]],rail:X,palm:1,pole:[-323,-302,seat+164],wristLimit:21})
 const pose=solveSeated({hip,lean,reach,drop,hands,feet,t})
 return {arms,pose,code,spec}
}
const axle=(m,c,r,l,axis=X,tone=132,tag='')=>m.rod(add(c,axis,-l/2),add(c,axis,l/2),r,tone,tag)
function plate(m,p,axis,front,r=200,tag='disc'){
  const u=unit(cross(axis,front)),v=unit(cross(u,axis))
  const point=(radius,a,h)=>add(add(add(p,axis,h),u,radius*Math.sin(a)),v,radius*Math.cos(a))
  const segment=(profile,lo,hi,tone)=>{
    const n=Math.ceil((hi-lo)*13),verts=[],faces=[]
    for(let i=0;i<=n;i++)for(const [j,[radius,h]] of profile.entries()){
      const k=verts.length,l=k-profile.length
      verts.push(point(radius,lo+(hi-lo)*i/n,h))
      if(i&&j)faces.push(k,k-1,l,l,l-1,k-1)
    }
    m.meshes.push({verts,faces,tone,group:m.group,tag})
  }
  const tau=Math.PI*2
  segment([[25,-23],[.55*r,-23],[.55*r,23],[25,23]],0,tau,148)
  segment([[r*.82,-23],[r*.92,-23],[r*.92,23],[r*.82,23],[r*.82,-23]],0,tau,148)
  segment([[r*.92,-23],[r*.97,-24],[r,-18],[r,18],[r*.97,24],[r*.92,23]],0,tau,74)
  for(const a of [0,Math.PI]){
    const q=.32
    segment([[r*.54,-23],[r*.82,-23],[r*.82,23],[r*.54,23]],a+q,a+Math.PI-q,148)
    for(const edge of [a-q,a+q]){
      const verts=[[.55,-23],[.82,-23],[.82,23],[.55,23]].map(([x,h])=>point(r*x,edge,h))
      m.meshes.push({verts,faces:[0,1,2,2,3,0],tone:103,group:m.group,tag})
    }
  }
  axle(m,p,48,53,axis,85)
  axle(m,p,31,57,axis,198)
}
function horn(m,p,axis,front,span,loaded,stored=false,diameter=400) {
 const pt=x=>add(p,axis,x)
 axle(m,pt(30),42,98,axis,72)
 axle(m,pt(span/2),25,span,axis,200)
 axle(m,pt(span-4),26,9,axis,110)
 axle(m,pt(span+1),17,4,axis,157)
 if(loaded)plate(m,pt(102),axis,front,diameter/2,stored?'stored':'disc')
}
function seat(m,pose,spec){
 const {hip}=pose,{seat,lean}=spec
 const up=tilt(90-lean),normal=tilt(-lean)
 const back=add(add(hip,normal,-156),up,362)
 const q=(z,d=0)=>add(add(back,up,z),normal,d)
 m.group='saddle'
 const base=q(-302,-72)
 beam(m,[0,base[1]+24,88],q(354,-72),85,68,149)
 beam(m,[0,base[1],seat-120],[0,166,seat-120],70,63,149)
 for(let i=0;i<7;i++)m.rod([0,base[1]-45,seat-210+i*19],[0,base[1]+41,seat-210+i*19],7,72)
 m.block([0,base[1],seat-109],[100,91,82],112,9)
 axle(m,[0,base[1]-30,seat-134],17,146,X,194)
 axle(m,[74,base[1]-30,seat-134],20,28,X,96)
 m.block([0,50,seat-88],[351,380,36],76,14)
 pad(m,[0,50,seat-43+seatCrown],Y,387,418,86,99,'saddle')
 pad(m,q(15,-49),up,274,803,24,76)
 pad(m,back,up,315,818,84,102,'back')
 return back
}
function frame(m,arms,pose,spec,code){
 const wide=code==='MG10',over=code==='MG35',incline=code==='MG15'
 const w=spec.base,front=over?280:wide?535:644,back=over?-997:incline?-682:-614
 m.group='base'
 const points=[[w,front,65],[w,0,65],[w,back+201,65],[w-20,back+86,65],[w-95,back+20,65],[w-220,back,65],[0,back,65]]
 m.tube(spline([...points,...points.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z])]),[41,27],154,Z,.36)
 beam(m,[0,back,68],[0,over?92:-66,68],71,68,157)
 if(over)beam(m,[0,-70,67],[0,-70,spec.seat-80],76,70,153)
 const c=over?-215:incline?347:wide?85:271
 m.tube([[-w,-99,62],[w,-99,62]],[31,34],142,Z,.38)
 for(const a of arms){
   const {s,pivot,axis}=a
   const pt=(x,y,z)=>[x*s,y,z]
   for(const [x,y] of [[w,front-32],[w-170,back]])m.block(pt(x,y,18),[83,95,36],67,8,.52)
   m.block(pt(w,front,66),[57,10,78],82,4)
   const curve=over?
    [[479,-211,80],[447,-401,462],[412,-421,594],[363,-437,862],[310,-452,1203],[283,-525,1320],[284,-780,1390],[284,-930,1390]]:
    incline?[[591,339,57],[583,118,502],[569,-56,749],[552,-92,858],[538,-168,1210],[531,-304,1440],[526,-538,1637]]:
    wide?[[603,88,60],[604,-245,476],[591,-318,690],[570,-308,843],[524,-208,1020],[470,-114,1178],[460,-65,1356],[505,0,1610],[522,20,1733]]:
    [[557,267,50],[557,-15,497],[557,-162,762],[551,-181,954],[533,-100,1130],[507,-17,1252],[525,46,1414],[587,34,1681]]
   const path=curve.map(q=>P(s,q))
   m.tube(spline(path),[38,58],146,X,.43)
   const x0=path[0]
   m.block(x0,[134,124,39],103,11)
   m.tube([x0,pt(w,c,65)],[40,31],138,Z,.48)
   m.group='storage'
   if(!wide)horn(m,over?mix(path[0],path[1],.43):path[1],[s,0,0],Y,204,true,true,250)
   const anchor=wide?path[1]:over?path[3]:path[2]
   horn(m,anchor,[s,0,0],Y,193,true,true,400)
   m.group='base'
   const axisOut=mul(axis,s)
   axle(m,pivot,54,164,axisOut,108)
   axle(m,pivot,32,175,axisOut,81)
   axle(m,pivot,17,185,axisOut,210)
   for(const i of [1,2,3])axle(m,path[i],12,88,X,208)
   const stay=over?[pt(0,-353,1177),pt(280,-424,1199),path[4]]:
     incline?[pt(0,-358,1323),pt(173,-374,1334),path[5]]:
     [pt(0,-453,1255),pt(410,-491,1226),pt(532,-454,1236),pt(546,-396,1287),pt(546,-95,1486),path[7]]
   m.tube(spline(stay),[35,29],136,Z,.46)
   if(!over)m.tube(spline([path[2],pt(400,-278,722),pt(257,-373,735),pt(0,-393,730)]),[34,24],130,Z,.43)
 }
 return seat(m,pose,spec)
}
function moving(m,a){
 const {pivot,head,root,out,s,axis,code,bar,side}=a
 const over=code==='MG35'
 m.group=a.active?'moving':'idle'
 if(over){
   boxBeam(m,pivot,head,axis,43,59)
   boxBeam(m,head,root,axis,45,54)
   boxBeam(m,pivot,a.map([282,-963,1318]),axis,54,44)
 } else {
   boxBeam(m,pivot,head,axis,48,60)
   boxBeam(m,head,root,axis,48,60)
 }
 axle(m,head,57,97,out,192)
 axle(m,head,34,107,out,104)
 axle(m,root,43,94,out,181)
 horn(m,head,out,a.rotate(Y),over?288:310,a.active,false,loadDiameter)
 m.group=a.active?'grip':'idle'
 const axisBar=mul(bar.rail,s),end=add(bar.hand,axisBar,111)
 if(over){
   const x=add(side.hand,side.rail,74),y=add(side.hand,side.rail,-73)
   m.tube(spline([root,a.map([445,-89,1154]),x]),17,80)
   m.tube(spline([y,a.map([463,42,1129]),end]),17,81)
   axle(m,side.hand,17,148,side.rail,92,'neutral')
 }else{
   m.rod(root,end,17,163)
 }
 axle(m,bar.hand,16.5,222,axisBar,174,'cross')
 axle(m,add(bar.hand,axisBar,-111),18,8,axisBar,69)
 axle(m,end,18,8,axisBar,79)
}
function boxBeam(m,a,b,axis,x,z){
 m.tube([a,b],[x,z],199,axis,.39)
}
export function contact(v,t){
 const m=new Model(),{pose,arms,spec,code}=assembly(v,t)
 const back=frame(m,arms,pose,spec,code)
 for(const l of arms)moving(m,l)
 drawSeated(m,pose)
 const recline=supportHead(m,pose.hip,pose.lean,back,84)
 shoes(m,pose)
 m.audit={machine:code,contacts:pose.arms.map(a=>a.hand),pivots:arms.map(a=>a.pivot),horns:arms.map(a=>a.horn),plateDiameter:loadDiameter,
    elbowFlex:pose.arms.map(a=>a.flex),wristBend:pose.arms.map(a=>a.bend),rails:pose.arms.map(a=>a.rail),activeSide:arms[0].active?'both':1,recline}
 return m
}
export function scene(v,t){
 const m=contact(v,t)
 if(fitGroup(v)==='MG05'){m.audit.stationYaw=0;return m}
 const turn=([x,y,z])=>[-x,-y,z]
 for(const o of m.meshes)o.verts=o.verts.map(turn)
 for(const o of m.lines)o.path=o.path.map(turn)
 m.audit.stationYaw=180
 return m
}
const check=(x,y,tol=1e-4)=>assert.ok(Math.abs(x-y)<tol,'Expected '+y+', got '+x)
const distance=(a,b)=>len(sub(a,b))
function checkMesh(v,t,m) {
 const {arms,pose}=assembly(v,t)
 const {meshes}=m
 let clearance=Infinity
 const ring=vs=>vs.reduce((a,p)=>add(a,p,1/vs.length),[0,0,0])
 const figs=meshes.filter(o=>o.tag==='finger')
 assert.equal(figs.length,10)
 for (const [i,l] of arms.entries()) {
   const {hand,rail}=pose.arms[i]
   const fingers=figs.filter(o=>l.s*o.verts[0][0]>0)
   assert.equal(fingers.length,5)
   if(l.active){
    const tag=l.grip===l.side?'neutral':'cross'
    const g=meshes.find(o=>o.tag===tag&&o.group==='grip'&&o.verts[0][0]*l.s>0)
    const a=ring(g.verts.slice(0,24)),b=ring(g.verts.slice(-24))
    check(len(cross(sub(hand,a),rail)),0)
    assert.ok(dot(sub(hand,a),sub(hand,b))<0)
    for (const f of fingers) {
      const d=Math.min(...f.verts.map(p=>len(cross(sub(p,hand),rail))))
      assert.ok(d>11&&d<17.5)
    }
    const plate=meshes.filter(o=>o.tag==='disc'&&o.verts[0][0]*l.s>0)
    const extent=Math.max(...plate.flatMap(o=>o.verts.map(p=>len(cross(sub(p,l.horn),l.out)))))
    check(extent,loadDiameter/2)
    check(distance(l.head,l.horn),102)
    // Radial/axial clearance against sampled vertices outside the moving load assembly.
    for (const o of meshes) if(o.group!=='moving') for(const p of o.verts){
      const d=sub(p,l.horn),axial=Math.abs(dot(d,l.out))-24
      if(axial>=clearance)continue
      clearance=Math.min(clearance,Math.max(axial,len(cross(d,l.out))-extent))
    }
   }else{
    const top=meshes.find(o=>o.group==='leg').verts.filter(p=>p[1]>155&&p[1]<325)
    const contact=fingers.flatMap(f=>f.verts)
    let gap=Infinity
    for(const f of contact)for(const p of top)if(Math.abs(f[0]-p[0])<8&&Math.abs(f[1]-p[1])<8)gap=Math.min(gap,f[2]-p[2])
    assert.ok(Math.abs(gap)<2,v+' free-hand clearance '+gap)
   }
 }
 const soles=meshes.filter(o=>o.group==='shin'&&o.tone===173)
 for (const sole of soles)check(Math.min(...sole.verts.map(p=>p[2])),0)
 assert.equal(soles.length,2)
 const n=tilt(-pose.lean)
 const skull=meshes.filter(o=>o.group==='body')[1]
 const gap=Math.min(...skull.verts.map(p=>dot(sub(p,pose.hip),n)))+114
 check(gap,0,.01)
 const hipGap=Math.min(...meshes.find(o=>o.group==='shorts').verts.map(p=>p[2]))-(config[fitGroup(v)].seat+seatCrown)
 check(hipGap,0,1.5)
 assert.ok(clearance>0,v+' disc intrusion at '+t)
 return {gap,hipGap,clearance}
}
function inspect(v) {
 let maxBend=0,maxStep=0,last
 const first=assembly(v,0),final=assembly(v,1)
 for(let i=0;i<=100;i++){
   const {arms,pose}=assembly(v,i/100)
   for(const [j,l] of arms.entries()){
     const a=pose.arms[j],leg=pose.legs[j]
     check(distance(a.S,a.elbow),322)
     check(distance(a.elbow,a.wrist),267)
     check(distance(a.wrist,a.hand),67)
     check(distance(leg.hip,leg.knee),434)
     check(distance(leg.knee,leg.ankle),435)
     assert.ok(a.flex>10&&a.flex<150&&a.bend<25)
     maxBend=Math.max(maxBend,a.bend)
     if(l.active){
       check(distance(a.hand,l.grip.hand),0)
       check(distance(a.hand,l.horn),distance(first.pose.arms[j].hand,first.arms[j].horn))
       check(distance(l.pivot,l.horn),distance(first.arms[j].pivot,first.arms[j].horn))
       check(distance(l.pivot,a.hand),distance(first.arms[j].pivot,first.pose.arms[j].hand))
       if(last){
         assert.ok(l.horn[2]>last.arms[j].horn[2])
         maxStep=Math.max(maxStep,distance(a.elbow,last.pose.arms[j].elbow))
       }
     }else{
       check(distance(l.horn,first.arms[j].horn),0)
       check(distance(a.hand,first.pose.arms[j].hand),0)
     }
   }
   last={arms,pose}
 }
 assert.ok(maxStep<25,v+' elbow jump '+maxStep)
 const fixed=m=>m.meshes.filter(o=>['base','saddle','storage','idle'].includes(o.group))
 const ref=fixed(contact(v,0)),samples=[0,.25,.5,detailTime(v),.75,1]
 const checks=samples.map(t=>{
   const m=contact(v,t)
   assert.deepEqual(fixed(m),ref)
   return checkMesh(v,t,m)
 })
 return {samples:101,meshChecks:samples.length,loadedDiameterMm:loadDiameter,minSampledDiscClearanceMm:Math.min(...checks.map(o=>o.clearance)),
   loadRiseMm:final.arms[1].horn[2]-first.arms[1].horn[2],maxBend,maxStep,
   maxHeadGapMm:Math.max(...checks.map(o=>o.gap)),hipGapMm:checks[0].hipGap,stationYaw:fitGroup(v)==='MG05'?0:180}
}
export const validate=()=>Object.fromEntries(variants.map(v=>[v,inspect(v)]))

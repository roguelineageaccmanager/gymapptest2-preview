import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {checkBody} from '../../library/athlete.mjs'
import {gap} from '../next/clearance.mjs'
import {add,sub,dot,len} from '../../renderer/geometry.mjs'
import {jobs,dir} from './models.mjs'

const qa={}
for(const j of jobs.slice(0,6)){
 const spans={},samples=101,first=j.model(0)
 const track=(name,value,min=-Infinity,max=Infinity)=>{
   assert(Number.isFinite(value)&&value>=min&&value<=max,j.id+' '+name+' '+value)
   const range=spans[name]??=[Infinity,-Infinity]
   range[0]=Math.min(range[0],value);range[1]=Math.max(range[1],value)
 }
 let prev
 for(let k=0;k<samples;k++){
   const m=j.model(k/100),{arms,legs}=m.pose
   checkBody(m)
   for(let i=0;i<2;i++){
     assert.deepEqual(legs[i].sole,first.pose.legs[i].sole)
     for(const p of [legs[i].heel,legs[i].tip])track('soleMm',p[2],-.001,.001)
     const a=arms[i],digits=m.meshes.filter(o=>o.tag==='finger'&&o.verts[0][0]*a.s>0)
     assert.equal(digits.length,5)
     track('elbowDeg',a.flex);track('wristDeg',a.bend,0,m.bar?25:.001)
     for(const o of digits)track('gripGapMm',Math.min(...o.verts.map(p=>{
       const d=sub(p,a.hand),x=dot(d,a.rail)
       if(!m.bar)track('collarClearanceMm',58-Math.abs(x),0)
       return len(add(d,a.rail,-x))-(m.bar?14.5:15)
     })),-.26,.25)
     if(m.bar){
       assert.equal(a.palm,j.i===3?-1:1)
       assert(Math.abs(a.rail[0])>.999999)
       assert(Math.abs(a.hand[1]-m.bar[1])<.001&&Math.abs(a.hand[2]-m.bar[2])<.001)
       if(j.i===0)assert(a.flex<.001)
       if(j.i===2){assert.equal(m.pose.lean,first.pose.lean);assert.deepEqual(a.S,first.pose.arms[i].S)}
       if(j.i===3)assert.deepEqual(a.elbow,first.pose.arms[i].elbow)
     }
   }
   const z=arms[1].hand[2]
   if(k)track('verticalTravelPerStepMm',(z-prev)*(j.i===4?-1:1),.00001)
   prev=z
   if(m.bar){
     track('barHeightMm',z)
     track('gripWidthMm',arms[1].hand[0]-arms[0].hand[0],0)
     track('barToLegMm',gap(m,['leg','shorts','shin']),0)
     track('barToBodyMm',gap(m,['body']),0)
     const ends=m.meshes.filter(o=>o.group==='bar').flatMap(o=>o.verts.map(p=>p[0]))
     track('barLengthMm',Math.max(...ends)-Math.min(...ends),2199.99,2200.01)
     for(const s of [-1,1]){
       const v=m.meshes.filter(o=>o.tag==='disc'+s).flatMap(o=>o.verts)
       const radius=Math.max(...v.map(p=>Math.hypot(p[1]-m.bar[1],p[2]-z)))
       track('discRadiusMm',radius,m.plate-.001,m.plate+.001)
       if(j.i===0&&k===0)track('startPlateFloorGapMm',z-radius,-.001,.001)
     }
   }else{
     const {up,hinge,normal,seat,face}=m.support
     const body=m.meshes.filter(o=>o.group==='body')
     for(const [key,obj,from,to] of [['backPadGapMm',body[0],380,589],['headPadGapMm',body[1],670,895]]){
       const v=obj.verts.filter(p=>Math.abs(p[0])<130&&dot(sub(p,hinge),up)>from&&dot(sub(p,hinge),up)<to)
       track(key,Math.min(...v.map(p=>dot(sub(p,hinge),normal)-face)),-1,1)
     }
     const pelvis=m.meshes.find(o=>o.group==='shorts').verts.filter(p=>Math.abs(p[0])<120&&p[1]>0&&p[1]<306)
     track('pelvisGapMm',Math.min(...pelvis.map(p=>p[2]-seat)),-1,1)
     assert.equal(m.meshes.filter(o=>o.tag==='weight').length,4)
     for(const a of arms){
       const v=m.meshes.filter(o=>o.group==='bar'&&Math.sign(o.verts[0][0])===a.s).flatMap(o=>o.verts)
       track('endCapGapMm',Math.min(...v.map(p=>p[0]*a.s))*2,-.001)
       let nearest=Infinity
       for(const p of body.flatMap(o=>o.verts)){
         const d=sub(p,a.hand),x=dot(d,a.rail)
         nearest=Math.min(nearest,Math.hypot(Math.max(0,Math.abs(x)-166),Math.max(0,len(add(d,a.rail,-x))-89)))
       }
       track('dumbbellToHeadAndChestMm',nearest,90)
     }
   }
 }
 for(const v of Object.values(spans))for(let i=0;i<2;i++)v[i]=+v[i].toFixed(3)
 qa[j.key]={samples,spans}
 console.log(j.id,samples,spans.gripGapMm)
}
await writeFile(dir+'geometry.json',JSON.stringify(qa,null,2))


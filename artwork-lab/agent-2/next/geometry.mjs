import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {checkBody} from '../../library/athlete.mjs'
import {gap} from './clearance.mjs'
import {len,sub,dot,add} from '../../renderer/geometry.mjs'
import {studies,dir} from './render.mjs'
import {studyCamera} from '../../studies/build.mjs'
const almost=(a,b,tol=.001)=>assert(Math.abs(a-b)<tol,'Expected '+b+' got '+a)
const round=x=>+x.toFixed(3)
const span=a=>[round(Math.min(...a)),round(Math.max(...a))]
const results={}
for(const [key] of studies){
 const {scene,full}=await import('./'+key+'.mjs')
 const points=[],start=scene(0),finish=scene(1),cam=studyCamera(full,[start,finish])
 let last=Infinity
 const isBar=!!start.bar
 for(let i=0;i<=100;i++){
   const t=i/100,m=i===0?start:i===100?finish:scene(t),{legs,arms,hip}=m.pose
   checkBody(m)
   assert.equal(m.meshes.filter(o=>o.tag==='finger').length,10)
   for(const [j,l] of legs.entries()){
     almost(l.heel[2],0);almost(l.tip[2],0)
     assert.deepEqual(l.sole,start.pose.legs[j].sole)
   }
   const offsets=[]
   for(const [j,a] of arms.entries()){
     almost(dot(a.rail,a.direction),0)
     const fingers=m.meshes.filter(o=>o.tag==='finger').slice(j*5,j*5+5)
     for(const o of fingers){
       const d=Math.min(...o.verts.map(p=>{
        const dp=sub(p,a.hand)
        return len(add(dp,a.rail,-dot(dp,a.rail)))
       }))
       offsets.push(d-(isBar?14.5:15))
     }
     if(isBar){
       almost(a.hand[1],m.bar[1]);almost(a.hand[2],m.bar[2]);almost(Math.abs(a.rail[0]),1)
       assert.equal(a.palm,1)
     }
   }
   assert(Math.min(...offsets)>-1&&Math.max(...offsets)<.25)
   const record={t,hipZ:hip[2],kneeZ:legs[0].knee[2],kneeAngle:legs[0].flex,fingerMin:Math.min(...offsets),fingerMax:Math.max(...offsets),elbowAngle:arms[1].flex}
   if(isBar){
     assert(m.bar[2]<last)
     last=m.bar[2]
     const squat=key==='squat',cl=gap(m,squat?['body']:['leg','shin','shorts'])
     record.barGap=cl
     record.shaftY=m.bar[1];record.shaftZ=m.bar[2]
     if(squat){
       almost(m.bar[1],37);almost(cl,0,.2)
       if(i===100)assert(hip[2]<legs[0].knee[2]-22)
     }else{
       assert(cl>5&&cl<25,'Bar to leg '+cl)
       almost(arms[0].flex,0,.01)
       assert(m.bar[2]>225)
       if(i===100){
         assert(m.bar[2]<legs[0].knee[2]&&hip[1]<-250&&m.pose.lean>=65)
         assert(Math.abs(legs[0].knee[1]-legs[0].ankle[1])<20)
       }
     }
     for(const sign of [-1,1]){
       const verts=m.meshes.filter(o=>o.tag==='disc'+sign).flatMap(o=>o.verts)
       almost(2*Math.max(...verts.map(([x,y,z])=>Math.hypot(y-m.bar[1],z-m.bar[2]))),450)
     }
     const xs=m.meshes.filter(o=>o.group==='bar').flatMap(o=>o.verts.map(p=>p[0]))
     almost(Math.max(...xs)-Math.min(...xs),2200)
   }else{
     assert.equal(m.meshes.filter(o=>o.tag==='grip').length,2)
     assert.equal(m.meshes.filter(o=>o.tag==='weight').length,4)
   }
   points.push(record)
 }
 results[key]={samples:points.length,sole:'Fixed heel and toe at zero for both feet',plateDiameterMm:isBar?450:undefined,barLengthMm:isBar?2200:undefined,contact:isBar?(key==='squat'?'Bar to upper back':'Bar to front of leg'):undefined,barSurfaceOffsetMm:isBar?span(points.map(p=>p.barGap)):undefined,digitSurfaceOffsetMm:span(points.flatMap(p=>[p.fingerMin,p.fingerMax])),elbowFlexDeg:span(points.map(p=>p.elbowAngle)),kneeFlexDeg:span(points.map(p=>p.kneeAngle)),finishHipBelowKneeMm: key==='squat'?round(points.at(-1).kneeZ-points.at(-1).hipZ):undefined}
 console.log(key,results[key].samples,results[key].barSurfaceOffsetMm,results[key].digitSurfaceOffsetMm)
}
await writeFile(dir+'geometry.json',JSON.stringify(results,null,2))


import {queue,dir,check} from './draft.mjs'
import {families} from './render.mjs'
import {add,sub,len,dot} from '../../../renderer/geometry.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import './mobility-check/validate.mjs'
const report={}
const near=(x,v,tol=.001)=>assert(Math.abs(x-v)<=tol,x+' vs '+v)
const verts=(m,tag)=>m.meshes.filter(o=>o.tag===tag).flatMap(o=>o.verts)
const lo=(v,i)=>Math.min(...v.map(p=>p[i])),hi=(v,i)=>Math.max(...v.map(p=>p[i]))
const round=x=>+x.toFixed(3)
function loaded(m,n,t){
 const plates=m.meshes.filter(o=>o.tag==='plate')
 assert.equal(plates.length,n===53?2:1)
 const shaft=verts(m,n===53?'sleeve':'suspension pin')
 const bush=m.meshes.filter(o=>o.tag==='bushing')
 return plates.map((o,i)=>{
   const p=o.verts,l=m.loads[i],c=l.center
   const r=q=>Math.hypot(q[1]-c[1],q[2]-c[2])
   assert.equal(l.kg,20)
   near(hi(p,0)-lo(p,0),50)
   near(hi(p,2)-lo(p,2),450)
   near(hi(p,1)-lo(p,1),450)
   near(Math.min(...bush[i].verts.map(r)),25.25)
   near(Math.max(...shaft.map(r)),25)
   const floor=lo(p,2)
   assert(floor>=-.001)
   const obstacles=['leg','shin','shorts','body','arm','hand','support']
   const clearance=Math.min(...m.meshes.filter(x=>obstacles.includes(x.group)).map(x=>Math.min(...x.verts.map(q=>Math.max(Math.abs(q[0]-c[0])-25,r(q)-225)))))
   assert(clearance>0,'Plate intersects bench or athlete '+n)
   if(n===53){
     if(!t)near(floor,0)
     near(Math.abs(c[0]),665)
     const s=Math.sign(c[0])
     near(Math.min(...verts(m,'collar').filter(q=>q[0]*s>0).map(q=>Math.abs(q[0]))),690)
     near(Math.max(...verts(m,'log').map(q=>Math.abs(q[0]))),640)
     const a=m.pose.arms[i]
     near(a.hand[0],230*s);near(a.hand[1],c[1]);near(a.hand[2],c[2]);near(Math.abs(a.rail[1]),1)
   }else{
     near(c[0],0)
     near(Math.min(...verts(m,'spacer').map(q=>Math.abs(q[0]))),25)
     const pads=m.meshes.filter(o=>o.tag==='pad')
     for(const a of m.pose.legs){
        near(a.sole[2],446)
        assert(pads.some(o=>hi(o.verts,2)===446&&a.sole[0]>lo(o.verts,0)&&a.sole[0]<hi(o.verts,0)))
     }
   }
   return {kg:l.kg,center:c.map(round),floorGapMm:round(floor),diameterMm:450,boreMm:50.5,widthMm:50,shaftMm:50,nearestObstacleVertexClearanceMm:round(clearance)}
 })
}
let count=0,poses=0
for(const family of families){
 const mod=await import('./'+family+'.mjs')
 const ts=family==='implements'?[0,1]:[0,.25,.5,.75,1]
 for(const n of mod.ids){
  const samples=[],key=queue[n-1].key
  for(const t of ts){
    const m=mod.scene(n,t)
    check(m)
    const actors=m.poses||[m.pose]
    assert(!m.warnings?.length,'Clamped reach '+key+' '+t)
    const digits=m.meshes.filter(o=>o.tag==='finger').length
    assert.equal(digits,actors.length*10,key+' digit count')
    const sample={t,figures:actors.length}
    if(n===53||n===113)sample.plates=loaded(m,n,t)
    if(n===31){near(m.footContact,0,.01);sample.archGapMm=round(m.footContact)}
    if(m.residual!==undefined){
       near(m.residual,0,.21)
       assert(m.radius>0)
       sample.tangentRadiusErrorMm=round(m.residual)
       sample.implementRadiusMm=m.radius
    }
    if(family==='supports'&&[3,62].includes(n)){
       const c=m.detail.center,a=m.pose.arms[1],d=unitHand(m)
       for(const arm of m.pose.arms)near(Math.abs(dot(arm.rail,d)),1)
       const g=n===3?'shin':'body',r=n===3?32:29,w=n===3?102:210
       const gap=Math.min(...m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts.map(p=>{
          const u=sub(p,c),ax=dot(u,d)
          return Math.max(Math.abs(ax)-w,len(add(u,d,-ax))-r)
       })))
       near(gap,0,1)
       sample.rollerGapMm=round(gap)
    }
    samples.push(sample);count++;poses+=actors.length
  }
  assert(new Set(samples.map(x=>x.implementRadiusMm)).size===1)
  report[key]=samples
 }
 console.log(family,mod.ids.length,'checked')
}
function unitHand(m){
 const v=sub(m.pose.arms[1].hand,m.pose.arms[0].hand)
 return v.map(q=>q/len(v))
}
assert.equal(Object.keys(report).length,123)
const results={count,poses,report}
await writeFile(dir+'contacts.json',JSON.stringify(results,null,2))
console.log('Verified',count,'scenes and',poses,'poses')


import {fileURLToPath} from 'node:url'
import {readFileSync,existsSync} from 'node:fs'
import {lift} from './bars.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {add} from '../../renderer/geometry.mjs'
export const dir=fileURLToPath(new URL('.',import.meta.url))
export const json=f=>JSON.parse(readFileSync(dir+f,'utf8'))
export const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
export const jobs=json('assignment.json').map((r,i)=>({...r,id:r.exercise_id,key:slug(r.exercise_id),i,focus:i<6}))
for(const family of 'press curls extensions hinge shoulders squats stride'.split(' ')){
 const {entries,scene}=await import('../../library/'+family+'.mjs')
 for(const e of entries){
   const work=jobs.find(j=>j.id===e.id)
   if(!work||work.focus)continue
   const c=e.cfg
   const variant=family==='press'?(c.floor?'floor':c.reverse?'overhead-band':(c.bar&&!c.ez?'rack':'bench')+(c.angle||0)):
     family==='stride'?(c.rear?'rear':c.step?'step':c.front?'front':c.side?'side':'stride'):
     family==='hinge'?(c.reverse?'overhead-band':c.rack?'rack':c.row?'row':'pull'):
     family==='extensions'?(c.kick?'kick':c.vertical?'vertical':'bench'+(c.angle||0)):
     family==='curls'?(c.sit?'seated'+(c.incline||0):c.ez?'ez':c.width?'bar':'standing'):
     family==='squats'?(c.reverse?'overhead-band':c.overhead?'overhead':c.seat?'box':c.fold?'hinge':'stand'):
     (c.sit?'seated-':'standing-')+(c.press?'press':c.shrug?'shrug':c.rear?'rear':c.row?'row':'raise')
   Object.assign(work,{family,c,group:family+'-'+variant,model:t=>scene(e,t)})
 }
}
const bench=existsSync(dir+'presses.mjs')?await import('./presses.mjs'):null
for(const j of jobs.slice(0,6)){
 j.family=j.i<4?'bars':'presses'
 j.group=j.i<4?j.key:'adjustable-pg04'
 j.model=t=>j.i<4?lift(j.id,t):bench.press(j.id,t)
}
export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export const close={yaw:28,elevation:61,roll:0}
const memo=new Map()
export function framing(job){
 if(memo.has(job.group))return memo.get(job.group)
 const members=jobs.filter(j=>j.group===job.group),frames=[]
 for(const m of members)for(const t of [0,1]){
   const scene=m.model(t),f=studyCamera({...full,pad:1},[scene])
   // Collect real projected extrema without keeping a hundred meshes live.
   let x1=Infinity,x2=-Infinity,y1=Infinity,y2=-Infinity
   for(const mesh of scene.meshes)for(const v of mesh.verts){
      const [x,y]=f.project(v)
      x1=Math.min(x,x1);x2=Math.max(x,x2);y1=Math.min(y,y1);y2=Math.max(y,y2)
   }
   frames.push({x1,y1,x2,y2,f})
 }
 const lo=k=>Math.min(...frames.map(r=>r[k])),hi=k=>Math.max(...frames.map(r=>r[k]))
 const l=lo('x1'),r=hi('x2'),t=lo('y1'),b=hi('y2')
 const camera={...frames[0].f,cx:(l+r)/2,cy:(t+b)/2,size:full.pad*Math.max(r-l,b-t)}
 const result={camera,fit:members.map(j=>j.key)}
 memo.set(job.group,result)
 return result
}
export function shot(job,models){
 const c=job.c||{}
 let [thumb,t,side,size]=[[0,0,1,251],[1,1,1,251],[1,0,0,251],[1,1,0,251],[0,1,1,368],[1,0,1,368]][job.i]||
   [c.press||c.fly||c.row||job.family==='hinge'?0:1,c.width&&!c.reverse?1:0,c.width&&!c.reverse?0:1,c.db||job.equipment==='dumbbell'?360:260]
 const lowerBody=(job.family==='stride'&&!c.db&&!c.bar&&!c.rear&&!c.front&&!c.step)||c.free
 if(lowerBody&&!c.jump)t=1
 if(c.width>850||c.bar===974){side=0;t=0}
 if(job.family==='curls'&&!c.width){t=1;side=1}
 if(job.family==='hinge'&&c.db){t=c.row?0:1;side=0}
 if(job.family==='shoulders'&&!c.bar&&!c.press&&!c.shrug&&!c.post){t=1}
 if(job.family==='extensions'&&c.kick)t=1
 if(job.key==='drag-curl')t=0
 const m=models[t],a=m.pose.arms[side]
 let center=add(a.hand,a.direction,-18),groups=['hand','arm','bar'],label='Grip'
 if(!m.meshes.some(o=>o.group==='bar')){
   const leg=m.pose.legs[c.rear?0:1]
   if(lowerBody){
     center=add(leg.ankle,[0,25,170])
     groups=['leg','shin','shorts','body'];label='Knee and foot'
   }else{
     center=add(leg.sole,[0,45,20])
     groups=['leg','shin','support','frame'];label=c.rear?'Rear support':'Foot position'
   }
 }else if(c.arms){
   center=add(a.S,[0,40,25]);groups.push('body');label='Front rack'
 }else if(c.post){
   const v=m.meshes.filter(o=>o.tag==='finger').slice(-5).flatMap(o=>o.verts)
   center=v.reduce((r,p)=>add(r,p,1/v.length),[0,0,0])
 }
 const spec={...close,center,size:lowerBody?850:label==='Grip'?size:435,groups}
 return {thumb,t,side,label,spec,detail:studyCamera(spec,[m])}
}

// The depth at each tested landmark is interpolated on the actual mesh triangles.
// This flags a blocked point, not the percentage of a whole limb visible.
import {jobs,json,dir,framing,shot} from './models.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {add} from '../../renderer/geometry.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
sharp.cache(false);sharp.concurrency(1)
function cover(m,cam){
 const targets=[]
 for(let i=0;i<2;i++){
   const a=m.pose.arms[i],l=m.pose.legs[i],side=i?'near':'far'
   for(const [name,q,allowed] of [['Hand',a.hand,['hand','arm','bar']],['Elbow',a.elbow,['arm']],['Knee',l.knee,['leg','shin']],['Shoe',add(l.ankle,l.toe,68),['shin']]]){
     const [x,y,z]=cam.project(q)
     targets.push({name:side+name,x,y,z,allowed,front:z})
   }
 }
 for(const o of m.meshes){
   const v=o.verts.map(cam.project),f=o.faces
   for(let i=0;i<f.length;i+=3){
     const a=v[f[i]],b=v[f[i+1]],c=v[f[i+2]]
     const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],d=bx*cy-cx*by
     if(Math.abs(d)<1e-8)continue
     const x1=Math.min(a[0],b[0],c[0]),x2=Math.max(a[0],b[0],c[0]),y1=Math.min(a[1],b[1],c[1]),y2=Math.max(a[1],b[1],c[1])
     for(const p of targets){
       if(p.x<x1||p.x>x2||p.y<y1||p.y>y2)continue
       const x=p.x-a[0],y=p.y-a[1],u=(x*cy-y*cx)/d,v=(y*bx-x*by)/d
       if(u<0||v<0||u+v>1)continue
       const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
       if(z>p.front){p.front=z;p.group=o.group}
     }
   }
 }
 return Object.fromEntries(targets.filter(p=>p.group&&p.front-p.z>65&&(!p.allowed.includes(p.group)||p.front-p.z>235)).map(p=>[p.name,p.group]))
}
const result={}
for(const j of jobs.filter(j=>j.model)){
 const root='renders/'+j.key+'/',meta=json(root+'scene.json')
 const pair=[j.model(0),j.model(1)],{camera,fit}=framing(j)
 assert.deepEqual(meta.fit,fit)
 for(const k of ['cx','cy','size'])assert.equal(camera[k],meta.full[k])
 const {thumb,t,side,spec,label}=shot(j,pair)
 assert.deepEqual(meta.detail,{...spec,label,t,side})
 assert.equal(meta.thumb,thumb)
 const blocked=pair.map(m=>cover(m,camera))
 for(let i=0;i<=8;i++)checkBody(i===0?pair[0]:i===8?pair[1]:j.model(i/8))
 const masks=await Promise.all(['start','finish'].map(async s=>sharp(dir+root+s+'.webp').resize(40).flatten({background:'#eeeeee'}).greyscale().raw().toBuffer()))
 const changed=masks[0].reduce((n,v,i)=>n+(Math.abs(v-masks[1][i])>=24),0)
 const flags=[]
 if(changed<45)flags.push('Subtle movement at 40 px. Inspect the full poses.')
 if(j.c?.post)flags.push('The support tilt moves both hand meshes. Recheck the post grip against transformed geometry.')
 if(j.c?.jump)flags.push('Verify launch and landing order against the written instructions.')
 if(j.c?.ez)flags.push('Check the grip on the angled EZ bar before using this draft.')
 if(j.c?.arms)flags.push('Shoulders support the front rack. The hands stay outstretched.')
 result[j.key]={samples:9,blocked,changedPixelsAt40:changed,flags}
 if(Object.keys(result).length%50===0)console.log('Checked',Object.keys(result).length)
}
await writeFile(dir+'screen.json',JSON.stringify(result,null,2))
console.log('Screened',Object.keys(result).length)


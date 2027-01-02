import {existsSync,mkdirSync,writeFileSync as write,renameSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {dir,json,jobs,load,sha,hash} from './jobs.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import {stage,orient} from './stage.mjs'
import {dot,X} from '../../renderer/geometry.mjs'
import {tilt} from '../../studies/mg50/parts.mjs'
sharp.cache(false);sharp.concurrency(1)
const detail={yaw:28,elevation:61,roll:0}
const root='supplement/'
mkdirSync(dir(root),{recursive:true})
const manifest=root+'manifest.json'
const records=existsSync(dir(manifest))?json(manifest):{}
const save=()=>{write(dir(manifest+'.tmp'),JSON.stringify(records,null,2));renameSync(dir(manifest+'.tmp'),dir(manifest))}
const byFit=new Map()
for(const j of jobs){
 const f='rendered/'+j.family+'/manifest.json'
 if(!existsSync(dir(f)))continue
 const m=json(f),v=m.variants[j.variant]
 if(!v||v.files.detail)continue
 assert.equal(m.sha256,sha(m.source))
 const tag=j.family+':'+JSON.stringify(v.fit)
 if(!byFit.has(tag))byFit.set(tag,[])
 byFit.get(tag).push({...j,source:m.sha256})
}
function focus(j,mod){
 const {family:f,variant:v}=j
 const time=f==='treadmill'?0:f==='legstances'||f==='mg50'||f==='pressvariants'?.74:.43
 const original=mod.scene(j.entry||v,time)
 const m=stage(original,f)
 let label='Grip',groups=['body','arm','hand','shorts'],tags=['grip','rail-grip']
 if(['mnjc','mnup','mnic','mg65','mg70'].includes(f)){
  label='Roller contact';groups=['shorts','leg','shin','roller'];tags=['thigh-pad','seat-pad']
 }else if(['legstances','mg50','pressvariants','pendulum'].includes(f)){
  const shoes=original.meshes.filter(o=>o.group==='shin')
  const single=v==='single'
  const ink=original.lines.filter(o=>o.group==='shin')
  const keep=shoes.filter((o,i)=>i%3&&(!single||o.verts[0][0]>0))
  const lines=ink.filter((o,i)=>(f==='pressvariants'?i%11>=3:i>=6)&&(!single||o.path[0][0]>0))
  assert(keep.length===(single?2:4),j.model)
  const deck=original.meshes.filter(o=>o.group==='plate'&&(f!=='pendulum'||o.tag==='backing'||o.tag==='tread'))
  const deckLines=original.lines.filter(o=>o.group==='plate'&&f!=='pendulum')
  const angle=f==='legstances'?80:f==='pendulum'?34:115
  const y=tilt(angle),z=tilt(90+angle)
  const subset=orient({meshes:deck.concat(keep),lines:deckLines.concat(lines)},p=>[dot(p,X),dot(p,y),dot(p,z)])
  return {subset,label:single?'Working foot':'Foot placement',time,j}
 }else if(f==='treadmill'){
  label='Stride';groups=['shorts','leg','shin','base'];tags=[]
 }else if(f==='mndc'){
  label='Pad contact';groups=['shorts','leg','shin'];tags=['roller','roller-axle']
 }else if(f==='mnoc'){
  label='Thigh supports';groups=['shorts','leg','shin'];tags=['thigh-rest','foot-rail']
 }else if(f==='mg95'){
  label='Foot placement';groups=['shorts','leg','shin'];tags=['leg-rest','tread']
 }else if(['mg46','mn2p','mg80','mg86'].includes(f)){
  groups.push('leg','belt');tags.push('thigh-pad','roller','roller-axis');label=f==='mg86'?'Belt':f==='mg46'?'Grip':'Hip pad'
 }else if(f==='stairs'){
  label='Foot placement';groups=['shorts','leg','shin','steps'];tags=[]
 }else if(['ellipticals','seatedcardio'].includes(f)||f==='cardiofive'&&!['rope','jlx'].includes(v)||f==='cycles'&&v!=='arm'){
  label='Pedal contact';groups=['shorts','leg','shin','pedal','crank'];tags=[]
 }else if(f==='sled'&&m.meshes.some(o=>o.group==='harness')){
  groups.push('harness');label='Harness';tags=[]
 }else if(f==='mb91'){
  groups.push('dipbar');tags=[]
 }else if(f==='skillrow'||f==='skillup'||f==='mnnc'||f==='cardiofive'||f==='sled'||f==='cycles'){
  groups.push('bar')
 }
 const pick=o=>groups.includes(o.group)||tags.includes(o.tag)
 const subset={meshes:m.meshes.filter(pick),lines:m.lines.filter(o=>groups.includes(o.group))}
 assert(subset.meshes.some(o=>!['body','leg','shin','arm','hand','shorts'].includes(o.group)),j.model+' no contact')
 return {subset,label,time,j}
}
for(const [group,js] of byFit){
 if(process.argv.length>2&&!process.argv.slice(2).includes(js[0].family))continue
 if(js.every(j=>records[j.model]?.source===j.source&&sha(records[j.model].asset.file)===records[j.model].asset.sha256)&&!process.env.REDO)continue
 const mod=await load(js[0])
 const models=js.map(j=>focus(j,mod))
 const cam=studyCamera({...detail,pad:1.107},models.map(o=>o.subset))
 for(const {subset,label,time,j} of models){
  const file=root+j.family+'-'+j.variant+'.webp'
  const px=288
  const b=await render(subset,cam,1152,'ink',true).resize(px).webp({lossless:true,effort:2}).toBuffer()
  const a=await sharp(b).extractChannel(3).raw().toBuffer()
  let l=px,r=0,t=px,h=0,n=0
  for(let i=0;i<a.length;i++)if(a[i]>1){
   const x=i%px,y=Math.floor(i/px)
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);h=Math.max(h,y);n++
  }
  assert(n>800&&Math.min(l,t,px-1-r,px-1-h)>0,j.model+' bounds '+[l,t,r,h])
  write(dir(file),b)
  records[j.model]={source:j.source,asset:{file,px,sha256:hash(b),bounds:[l,t,r,h]},detail:{...detail,time,label,fit:[cam.cx,cam.cy,cam.size]}}
  save()
 }
 console.log(js[0].family,models.length)
}

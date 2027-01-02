import {studyCamera} from '../../../studies/build.mjs'
import {render} from '../../../renderer/ink.mjs'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {readFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {add,sub,len} from '../../../renderer/geometry.mjs'
import assert from 'node:assert/strict'
export const dir=fileURLToPath(new URL('.',import.meta.url))
export const queue=JSON.parse(await readFile(dir+'queue.json'))
export const full={yaw:65,elevation:32,roll:0,pad:1.074}
export const close={yaw:28,elevation:61,roll:0}
export function shot(pair){
 const t=pair[0].detailT??1,m=pair[t],d=m.detail
 assert(d&&d.center?.length===3&&d.size>0&&d.label,'missing detail')
 const spec={...close,center:d.center,size:d.size,...(d.groups?{groups:d.groups}:{})}
 return {t,spec,label:d.label,thumb:pair[0].thumb??1,cam:studyCamera(spec,[m])}
}
export function check(m){
 const mm=(a,b,k)=>assert(Math.abs(len(sub(a,b))-k)<.01,'Bone length '+k)
 const poses=m.poses||[m.pose]
 for(const p of poses){
  for(const a of p.arms){mm(a.S,a.elbow,322);mm(a.elbow,a.wrist,267);mm(a.wrist,a.hand,67)}
  for(const l of p.legs){mm(l.hip,l.knee,434);mm(l.knee,l.ankle,435);mm(l.ankle,l.sole,76)}
 }
 assert(m.meshes.every(o=>o.verts.every(v=>v.every(Number.isFinite))),'nonfinite mesh')
 assert(m.lines.every(o=>o.path.every(v=>v.every(Number.isFinite))),'nonfinite line')
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
 const [family,...args]=process.argv.slice(2)
 assert(/^[a-z]+$/.test(family))
 const {ids,scene}=await import('./'+family+'.mjs')
 const selected=args.length?args.map(Number):ids
 await mkdir(dir+'checks-'+family,{recursive:true})
 let page=0,images=[],row=0
 const flush=async()=>{
   if(!row)return
   const dest=dir+'checks-'+family+'/sheet'+(++page)+'.png'
   await sharp({create:{width:674,height:row*204,channels:3,background:'#dde4e7'}}).composite(images).png().toFile(dest)
   images=[];row=0
 }
 for(const i of selected){
  try{
   const pair=[scene(i,0),scene(i,1)]
   pair.forEach(check)
   const {cam,t}=shot(pair),c=studyCamera(full,pair)
   const report=pair.map(m=>[Math.round(Math.min(...m.meshes.map(o=>Math.min(...o.verts.map(p=>p[2]))))),m.warnings||[]])
   console.log(i,JSON.stringify(report))
   const inputs=[]
   for(const [k,m] of [...pair,pair[t]].entries()){
     inputs.push({input:await render(m,k===2?cam:c,450,'ink',false).resize(200).png().toBuffer(),top:row*204,left:54+k*207})
   }
   images.push(...inputs,{input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="32"><text x="3" y="23" font-size="21">'+i+'</text></svg>'),left:0,top:row*204})
   row++
   if(row===6)await flush()
  }catch(e){console.error(i,e.stack.split('\n').slice(0,3).join(' '));process.exitCode=1}
 }
 await flush()
}

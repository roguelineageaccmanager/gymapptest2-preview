import {fileURLToPath} from 'node:url'
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dir,shot,queue,full,check} from './draft.mjs'
import {render} from '../../../renderer/ink.mjs'
import {studyCamera} from '../../../studies/build.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
export const families=['supports','floorwork','implements','mobility']
export const hash=v=>createHash('sha256').update(v).digest('hex')
export const digest=async f=>hash(await readFile(dir+f))
export const json=async f=>JSON.parse(await readFile(dir+f,'utf8'))
export const src=async f=>Object.fromEntries(await Promise.all(['pose.mjs','draft.mjs','render.mjs',f+'.mjs'].map(async p=>[p,await digest(p)])))
sharp.cache(false);sharp.concurrency(1)
function assess(m){
 check(m)
 const all=m.poses||[m.pose],ss=all.flatMap(p=>p.arms),ll=all.flatMap(p=>p.legs)
 const floor=Math.min(...m.meshes.map(o=>Math.min(...o.verts.map(p=>p[2]))))
 const round=v=>Math.round(v*10)/10
 return {figures:all.length,floor:round(floor),maxKnee:round(Math.max(...ll.map(l=>l.flex))),maxElbow:round(Math.max(...ss.map(a=>a.flex))),reach:m.warnings||[],radius:m.radius?round(m.radius):undefined}
}
export function fits(mod){
 const pool=new Map()
 for(const n of mod.ids){
  const pair=[mod.scene(n,0),mod.scene(n,1)]
  const key=pair[0].fit||queue[n-1].key
  if(!pool.has(key))pool.set(key,{key,ids:[],extrema:[]})
  const entry=pool.get(key)
  entry.ids.push(n)
  // Retain original extreme vertices, not a 3D bounding box, to fit all variants exactly.
  const cam=studyCamera(full,pair),vertices=[null,null,null,null],best=[Infinity,Infinity,Infinity,Infinity]
  for(const m of pair)for(const obj of m.meshes)for(const v of obj.verts){
    const [x,y]=cam.project(v)
    for(const [k,d] of [x,-x,y,-y].entries())if(d<best[k]){best[k]=d;vertices[k]=v}
  }
  entry.extrema.push(...vertices)
 }
 const lookup=new Map()
 for(const group of pool.values()){
   const cam=studyCamera(full,[{meshes:[{verts:group.extrema}]}])
   for(const n of group.ids)lookup.set(n,{key:group.key,fit:group.ids,cam})
 }
 return lookup
}
async function make(mod,family,n,frame,source){
 const job=queue[n-1],dest=dir+'renders/'+job.key+'/'
 await mkdir(dest,{recursive:true})
 const {fit,cam,key}=frame
 const {size,cx,cy}=cam
 const primary={...full,cx,cy,size}
 if(existsSync(dest+'scene.json')&&!process.argv.includes('--force')){
   const old=JSON.parse(await readFile(dest+'scene.json'))
   if(JSON.stringify(old.source)===JSON.stringify(source)&&JSON.stringify(old.full)===JSON.stringify(primary))return
 }
 const pair=[mod.scene(n,0),mod.scene(n,1)],detail=shot(pair)
 const motion=[0,.25,.5,.75,1].map(t=>assess(t===0?pair[0]:t===1?pair[1]:mod.scene(n,t)))
 const files={},bounds={}
 for(const [name,index,c,px] of [['start',0,cam,480],['finish',1,cam,480],['contact',detail.t,detail.cam,420],['thumb',detail.thumb,cam,160]]){
   const thumb=name==='thumb'
   const webp=await render(pair[index],c,thumb?790:1220,'ink',thumb).resize(px).webp({lossless:true,effort:3}).toBuffer()
   const alpha=await sharp(webp).extractChannel('alpha').raw().toBuffer()
   let xmin=px,xmax=-1,ymin=px,ymax=-1,empty=0,count=0
   for(let i=0;i<alpha.length;i++){
     if(!alpha[i])empty++
     if(alpha[i]<12)continue
     const x=i%px,y=Math.floor(i/px)
     xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);count++
   }
   assert(empty>0&&count>px*px*.003,job.key+' '+name+' empty or opaque')
   if(name!=='contact')assert(xmin>0&&xmax<px-1&&ymin>0&&ymax<px-1,job.key+' clip '+name)
   bounds[name]=[xmin,ymin,xmax,ymax]
   await writeFile(dest+name+'.webp',webp);files[name+'.webp']=hash(webp)
   if(thumb){
     const png=await sharp(webp).resize(40).png().toBuffer()
     await writeFile(dest+'40.png',png);files['40.png']=hash(png)
   }
 }
 assert.notEqual(files['start.webp'],files['finish.webp'],job.key+' duplicate poses')
 const notes=mod.notes[n]
 assert(notes,job.key+' missing notes')
 const result={n,id:job.id,key:job.key,family,group:key,fit,full:primary,detail:{...detail.spec,t:detail.t,label:detail.label},thumb:detail.thumb,notes,motion,bounds,source,files}
 await writeFile(dest+'scene.tmp',JSON.stringify(result,null,2))
 await rename(dest+'scene.tmp',dest+'scene.json')
 console.log(n,job.key,motion.flatMap(x=>x.reach).length)
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
 const args=process.argv.slice(2)
 for(const family of families.filter(f=>args.includes(f)||args.includes('--all'))){
   const mod=await import('./'+family+'.mjs'),source=await src(family)
   const lookup=fits(mod),only=args.filter(a=>/^\d+$/.test(a)).map(Number)
   const seq=only.length&&!args.includes('--first')?only:[...new Set([...only,...mod.ids])]
   for(const n of seq.filter(i=>mod.ids.includes(i)))try{
     await make(mod,family,n,lookup.get(n),source)
   }catch(e){console.error('FAILED',n,e.message);process.exitCode=1}
 }
}

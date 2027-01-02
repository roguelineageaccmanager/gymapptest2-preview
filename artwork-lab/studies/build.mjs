/* global process, console, URL */
// Usage from the repo root: node artwork-lab/studies/build.mjs [family|all] [--draft]
import { fileURLToPath } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { render } from '../renderer/ink.mjs'
import { dot, cross, rad } from '../renderer/geometry.mjs'
import sharp from 'sharp'

const root=fileURLToPath(new URL('../',import.meta.url))
const families=['mnhc','mg25','mg75']
const dir=(...args)=>path.join(root,...args)
export function studyCamera(settings,models) {
  const {yaw,elevation,groups,fitGroups=groups,center,size,pad=1.085,roll=0}=settings
  if(![yaw,elevation].every(Number.isFinite))throw Error('Missing camera angle')
  const a=yaw*rad,h=elevation*rad
  const dir=[Math.sin(a)*Math.cos(h),-Math.cos(a)*Math.cos(h),Math.sin(h)]
  const R=[Math.cos(a),Math.sin(a),0],U=cross(dir,R),cs=Math.cos(roll*rad),sn=Math.sin(roll*rad)
  const right=roll?R.map((x,i)=>x*cs+U[i]*sn):R,up=roll?U.map((x,i)=>x*cs-R[i]*sn):U
  const project=p=>[dot(right,p),-dot(up,p),dot(dir,p)]
  const show=g=>!groups||groups.includes(g)
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const model of models)for(const obj of model.meshes) {
    if(fitGroups&&!fitGroups.includes(obj.group))continue
    for(const pt of obj.verts) {
      const [x,y]=project(pt)
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
  }
  if(![l,r,t,b].every(Number.isFinite))throw Error('Invalid mesh geometry or no visible groups')
  const [cx,cy]=center?project(center):[(l+r)/2,(b+t)/2]
  return {name:'study',dir,show,project,cx,cy,size:size||Math.max(r-l,b-t)*pad}
}
export async function build(id,draft=false) {
  if(!/^[a-z0-9][a-z0-9-]*$/.test(id))throw Error('Invalid family')
  const {variants,views,scene,validate,detailTime,hasDetail=true,detailVariants=variants}=await import('./'+id+'/scene.mjs')
  const dest=draft?'.cache':'exports',proof=dir('.cache',id)
  for(const d of draft?['.cache']:['.cache','exports','prototypes','comparisons'])
    await mkdir(dir(d,id),{recursive:true})
  const stems=variants.map(v=>{if(!/^[a-zA-Z0-9-]+$/.test(v))throw Error('Invalid variant');return v})
  const poses=stems.flatMap(v=>[0,1].map(t=>scene(v,t)))
  const times=hasDetail?stems.map(v=>detailVariants.includes(v)?(detailTime?.(v)??views.detail.t??0.25):null):[]
  const details=times.map((t,i)=>t===null?null:scene(stems[i],t))
  const full=studyCamera(views.full,poses),detail=details.some(Boolean)?studyCamera(views.detail,details.filter(Boolean)):null
  const frames=[],tiles=[]
  const n=draft?330:420
  async function frame(model,cam,variant,role,t,idx,col) {
    const stem=variant+'-'+role, isDetail=role==='detail'
    const asset=dest+'/'+id+'/'+stem+'.webp',master='prototypes/'+id+'/'+stem+'.webp'
    const px=draft?480:isDetail?288:480
    const renderFrame=(res,small=false)=>render(model,cam,res,'ink',small)
    const write=async(p,img,w)=>img.resize(w).webp({lossless:true,effort:3}).toFile(dir(p))
    await write(asset,renderFrame(draft?768:1536,isDetail),px)
    tiles.push({input:await sharp(dir(asset)).resize(n).png().toBuffer(),top:idx*n,left:col*n})
    if(draft)return
    await write(master,renderFrame(2560),1536)
    const record={variant,role,t,asset,master,px,framing:[cam.cx,cam.cy,cam.size],audit:model.audit}
    if(role==='start') {
      record.thumb=dest+'/'+id+'/'+variant+'-thumb.webp'
      await write(record.thumb,renderFrame(960,true),160)
    }
    frames.push(record)
  }
  for(const [i,v] of stems.entries()) {
    await frame(poses[2*i],full,v,'start',0,i,0)
    await frame(poses[2*i+1],full,v,'finish',1,i,1)
    if(details[i])await frame(details[i],detail,v,'detail',times[i],i,2)
  }
  const sheet=await sharp({create:{width:(hasDetail?3:2)*n,height:n*stems.length,channels:3,background:'#f3f6f7'}})
    .composite(tiles).png().toBuffer()
  await writeFile(path.join(proof,'sheet.png'),sheet)
  if(!draft){
    const checks=await validate()
    await writeFile(dir('comparisons',id,'views.json'),JSON.stringify({id,variants,views,frames,checks},null,2)+'\n')
    await writeFile(dir('comparisons',id,'sheet.png'),sheet)
  }
  console.log(id,stems.length,'variants',draft?'draft':'verified',path.join(proof,'sheet.png'))
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const which=process.argv.find((arg,i)=>i>1&&!arg.startsWith('-'))||'all'
  for(const id of which==='all'?families:[which])await build(id,process.argv.includes('--draft'))
}

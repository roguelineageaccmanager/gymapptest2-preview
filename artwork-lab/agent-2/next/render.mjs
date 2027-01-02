import {fileURLToPath} from 'node:url'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import path from 'node:path'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
import {createHash} from 'node:crypto'
export const dir=fileURLToPath(new URL('.',import.meta.url))
export const studies=[["squat","barbell back squat","squats","Barbell Back Squat"],["rdl","romanian deadlift","hinge","Romanian Deadlift"],["lateral","dumbbell lateral raise","shoulders","Dumbbell Lateral Raise"],["curl","dumbbell curl","curls","Dumbbell Curl"],["dbbench","flat dumbbell bench press","press","Flat Dumbbell Bench Press"],["hammer","hammer curl","curls","Hammer Curl"]]
export const thumbs={squat:1,rdl:1,lateral:1,curl:0,dbbench:0,hammer:1}
export const digest=async p=>createHash('sha256').update(await readFile(p)).digest('hex')
export async function make(slug,draft=false){
 const {scene,detail,full}=await import('./'+slug+'.mjs')
 const folder=path.join(dir,draft?'draft':'renders',slug)
 await mkdir(folder,{recursive:true})
 const poses=[scene(0),scene(1)],fit=[...poses],related=slug==='curl'?'hammer':slug==='hammer'?'curl':null
 if(related){
   const other=await import('./'+related+'.mjs')
   fit.push(other.scene(0),other.scene(1))
 }
 const camera=studyCamera(full,fit),hand=poses[detail.t]
 const grip=studyCamera(detail,[hand]),thumb=thumbs[slug]
 for(const [role,m,cam,size] of [['start',poses[0],camera,480],['finish',poses[1],camera,480],['contact',hand,grip,480],['thumb',poses[thumb],camera,160]]){
  const basename=path.join(folder,role)
  const sma=role==='thumb'
  const out=render(m,cam,draft?865:sma?1090:1800,'ink',sma)
  await out.resize(size).webp({lossless:true,effort:4}).toFile(basename+'.webp')
  if(!draft&&!sma)await render(m,cam,2420).resize(1440).webp({lossless:true,effort:4}).toFile(basename+'-master.webp')
 }
 await sharp(path.join(folder,'thumb.webp')).resize(40).png().toFile(path.join(folder,'40.png'))
 const sources=await Promise.all([slug+'.mjs',...(['squat','rdl'].includes(slug)?['bar.mjs']:['weights.mjs']),'render.mjs'].map(async file=>[file,await digest(path.join(dir,file))]))
 await writeFile(path.join(folder,'scene.json'),JSON.stringify({slug,thumb,sharedFit:related?[slug,related].sort():[slug],full:{...full,cx:camera.cx,cy:camera.cy,size:camera.size},detail:{...detail,cx:grip.cx,cy:grip.cy},sources:Object.fromEntries(sources)},null,2))
 console.log(slug,draft?'draft':'rendered')
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
 const keys=process.argv.slice(2).filter(x=>!x.startsWith('-'))
 for(const [key] of studies)if(!keys.length||keys.includes(key))await make(key,process.argv.includes('--draft'))
}

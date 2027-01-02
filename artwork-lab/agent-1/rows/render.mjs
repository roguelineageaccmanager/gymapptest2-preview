import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import {full,detail} from './camera.mjs'
const folder=process.argv[2]
assert(/^[a-z0-9]+$/.test(folder))
const local=p=>resolve(import.meta.dirname,'../'+folder,p)
const {scene,validate,variants,views,detailTime}=await import(pathToFileURL(local('scene.mjs')))
const sha=p=>createHash('sha256').update(read(local(p))).digest('hex')
const checks=validate()
const poses=variants.map(key=>[scene(key,0),scene(key,1),scene(key,detailTime(key))])
const configs=[full,{...detail,groups:views.detail.groups||detail.groups}]
const cameras=configs.map((settings,j)=>studyCamera(settings,poses.flatMap(row=>j?[row[2]]:row.slice(0,2))))
const evidence={folder,status:'visual review only',camera:configs.map((config,j)=>({...config,fit:[cameras[j].cx,cameras[j].cy,cameras[j].size]})),sceneHash:sha('scene.mjs'),checks,variants:{}}
for(const dir of ['study','masters'])mkdirSync(local(dir),{recursive:true})
async function bake(file,model,cam,res,px,bold){
 const path=local(file)
 await render(model,cam,res,'ink',bold).resize(px).webp({lossless:true,effort:3}).toFile(path)
 const {data,info}=await sharp(path).extractChannel(3).raw().toBuffer({resolveWithObject:true})
 assert.equal(px,info.width);assert.equal(px,info.height)
 let left=px,right=0,top=px,bottom=0,ink=0
 for(let i=0;i<data.length;i++) if(data[i]>4){
   const x=i%px,y=Math.floor(i/px)
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);ink++
 }
 assert(ink>.04*px**2&&ink<.93*px**2&&Math.min(left,top,px-1-right,px-1-bottom)>=2,file)
 return {file,sha256:sha(file),px,bounds:[left,top,right,bottom]}
}
for(const [i,key] of variants.entries()){
 const row=evidence.variants[key]={}
 for(const [j,role] of ['thumb','start','finish','detail'].entries()){
  const m=poses[i][Math.max(0,j-1)],cam=cameras[+(j===3)]
  const filename=key+'-'+role+'.webp'
  const asset=await bake('study/'+filename,m,cam,j?1600:1120,[160,480,480,288][j],!j||j===3)
  row[role]={...asset,audit:m.audit}
  if(j)row[role].master=await bake('masters/'+filename,m,cam,2320,1536,false)
 }
 assert.notEqual(row.start.sha256,row.finish.sha256)
 console.log(key,'rendered and verified')
}
for(const role of ['thumb','start','finish','detail'])assert.equal(new Set(Object.values(evidence.variants).map(o=>o[role].sha256)).size,variants.length)
write(local('manifest.json'),JSON.stringify(evidence,null,2))

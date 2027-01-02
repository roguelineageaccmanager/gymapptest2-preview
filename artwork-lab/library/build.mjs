/* global process,console,URL,Buffer */
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {render} from '../renderer/ink.mjs'
import {studyCamera} from '../studies/build.mjs'
import {checkBody} from './athlete.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
const lookup=JSON.parse(await readFile(path.join(root,'.cache/coverage.json'))).inventory
const draft=process.argv.includes('--draft'),check=process.argv.includes('--check')
const families=process.argv.slice(2).filter(s=>!s.startsWith('--'))
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const digest=d=>createHash('sha256').update(d).digest('hex')
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;')
sharp.cache(false)
sharp.concurrency(1)
async function picture(m,cam,base,suffix,px,thumb=false){
 const work=render(m,cam,draft?640:thumb?960:1536,'ink',thumb)
 const data=await work.resize(px).webp({lossless:true,effort:2}).toBuffer()
 const image=sharp(data)
 const {data:raw,info}=await image.raw().toBuffer({resolveWithObject:true})
 assert.deepEqual([info.width,info.height,info.channels],[px,px,4])
 let border=px,count=0,partial=0
 for(let i=3;i<raw.length;i+=4){
   if(!raw[i])continue
   const j=(i-3)/4,x=j%px,y=Math.floor(j/px)
   border=Math.min(border,x,y,px-1-x,px-1-y)
   count++
   if(raw[i]<255)partial++
 }
 assert.ok(count>px*px*.008&&border>0&&partial>0,'clipping or empty '+base+' '+suffix+' margin '+border)
 const asset=base+'-'+suffix+'.webp'
 await writeFile(path.join(root,asset),data)
 return {asset,px,sha256:digest(data),border}
}
for(const family of families){
 assert.match(family,/^[a-z0-9-]+$/)
 const {scene,entries}=await import('./'+family+'.mjs')
 const prefix=(draft?'.cache':'exports')+'/library/'+family
 const proof=(draft?'.cache':'comparisons')+'/library/'+family
 for(const d of [prefix,proof])await mkdir(path.join(root,d),{recursive:true})
 let records=[],errors=[],seen=new Set()
 const tiles=[]
 const n=draft?196:210,cols=3,cell=n*2,height=n+39,rows=Math.ceil(entries.length/cols)
 for(const [i,e] of entries.entries()){
   const {id,view}=e
   const name=slug(id)
   const ref=lookup.find(x=>x.id===id)
   assert.ok(ref&&!seen.has(id),'Unknown or repeated ID '+id)
   seen.add(id)
   const base=prefix+'/'+name
   try{
     const models=[0,1].map(t=>scene(e,t))
     const cam=studyCamera(view,models)
     let maxBend=0
     for(let j=0;j<=8;j++){
       const m=j===0?models[0]:j===8?models[1]:scene(e,j/8)
       checkBody(m)
       maxBend=Math.max(maxBend,...m.pose.arms.map(a=>a.bend))
     }
     if(check)continue
     const pair=[]
     for(let j=0;j<2;j++)pair.push(await picture(models[j],cam,base,j?'finish':'start',draft?320:480))
     if(!e.still)assert.notEqual(pair[0].sha256,pair[1].sha256)
     if(!draft)pair.push(await picture(models[0],cam,base,'thumb',160,true))
     records.push({id,variant:name,base,view,framing:[cam.cx,cam.cy,cam.size],maxBend,files:pair,still:e.still})
     const left=(i%cols)*cell,top=Math.floor(i/cols)*height
     const txt='<svg xmlns="http://www.w3.org/2000/svg" width="'+cell+'" height="35"><rect width="100%" height="100%" fill="#e1eeec"/><text x="10" y="23" font-size="'+(id.length>43?12:14)+'" font-family="Arial" font-weight="bold" fill="#173e39">'+(i+1)+' · '+xml(ref.name)+'</text></svg>'
     tiles.push({left,top,input:Buffer.from(txt)})
     for(const [j,f] of pair.slice(0,2).entries())tiles.push({left:left+j*n,top:top+35,input:await sharp(path.join(root,f.asset)).resize(n).png().toBuffer()})
   }catch(err){
     errors.push({id,reason:err.message})
     console.error(id,err.message,err.stack.split('\n')[1])
   }
 }
 if(!check){
   const image=sharp({create:{width:cell*cols,height:rows*height,channels:3,background:'#f9fafb'}}).composite(tiles)
   await image.png().toFile(path.join(root,proof,'sheet.png'))
   const p=path.join(root,proof,'index.json')
   await writeFile(p+'.tmp',JSON.stringify({family,records,errors},null,2)+'\n')
   await rename(p+'.tmp',p)
 }
 console.log(family,entries.length-errors.length,'of',entries.length,'passed',check?'geometry':draft?'draft':'geometry and pixels')
 if(errors.length)process.exitCode=1
}

/* global URL,console */
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../../',import.meta.url))
const family='mb91'
const out=root+'comparisons/'+family+'/'
const {frames,variants}=JSON.parse(await readFile(out+'views.json','utf8'))
const seen=new Set(),bounds=[],tiles=[]
const sizes=[192,96,64,48]
for(const row of frames){
 const {master,asset,thumb,role,variant}=row
 if(role!=='detail')assert.deepEqual(row.framing,frames[0].framing)
 const left={start:0,finish:400,detail:800}[role]
 const offset=variants.indexOf(variant)*192
 for(const [file,n] of [[master,1536],[asset,role==='detail'?288:480],[thumb,160]]){
  if(!file)continue
  const {data,info}=await sharp(root+file).raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[n,n,4])
  let inset=n,coverage=0,soft=0,borderInk=0
  for(let i=3;i<data.length;i+=4){
   if(data[i]===0)continue
   const x=(i>>2)%n,y=Math.floor((i>>2)/n)
   if(x===0||x===n-1||y===0||y===n-1)borderInk++
   inset=Math.min(inset,x,y,n-x-1,n-y-1)
   if(data[i]<255)soft++
   coverage++
  }
  assert.equal(borderInk,0,file+' perimeter')
  assert.ok(inset>=2&&soft>n&&coverage>n*n*.04,'alpha '+file)
  const hash=createHash('sha256').update(data).digest('hex')
  assert.ok(!seen.has(hash),'duplicate '+file)
  seen.add(hash)
  bounds.push({file,borderInk,inset,coverage,soft})
 }
 let x=left
 for(const px of role==='detail'?[144,48]:sizes){
  const file=px<192&&thumb?thumb:asset
  tiles.push({input:await sharp(root+file).resize(px).png().toBuffer(),left:x,top:offset+(192-px)/2})
  x+=px
 }
}
for(const dir of ['exports','prototypes']){
 const files=(await readdir(root+dir+'/'+family)).filter(f=>f.endsWith('.webp'))
 const expected=bounds.filter(r=>r.file.startsWith(dir+'/')).map(r=>r.file.split('/').at(-1))
 assert.deepEqual(files.sort(),expected.sort())
}
await sharp({create:{width:992,height:variants.length*192,channels:3,background:'#e8eef2'}}).composite(tiles).png().toFile(out+'sizes.png')
await writeFile(out+'quality.json',JSON.stringify({uniqueFiles:seen.size,bounds},null,2)+'\n')
console.log(family,seen.size,'distinct files passed, all borders clear, smallest inset',Math.min(...bounds.map(r=>r.inset)))

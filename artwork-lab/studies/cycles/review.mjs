/* global URL, console, process */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
const path=f=>fileURLToPath(new URL('../../'+f,import.meta.url))
const family=process.argv[2]||'cycles'
assert.ok(/^[a-z0-9-]+$/.test(family))
const output=f=>path('comparisons/'+family+'/'+f)
const {frames,variants}=JSON.parse(await readFile(output('views.json'),'utf8'))
const seen=new Set()
const scales=[192,96,64,48]
const sheet=(width,height,tiles,name,background='#e8eef2')=>sharp({create:{width,height,background,channels:3}})
  .composite(tiles).png().toFile(output(name+'.png'))
const tiles=[]
const bounds=[]
for(const [i,record] of frames.entries()){
  const {master,asset,thumb,framing}=record
  assert.deepEqual(framing,frames[0].framing)
  for(const [file,n] of [[master,1536],[asset,480],[thumb,160]]){
    if(!file)continue
    const {info,data}=await sharp(path(file)).raw().toBuffer({resolveWithObject:true})
    assert.equal(info.width,n)
    assert.equal(info.height,n)
    assert.equal(info.channels,4)
    const hash=createHash('sha256').update(data).digest('hex')
    assert.ok(!seen.has(hash),'Duplicate '+file)
    seen.add(hash)
    let coverage=0,soft=0,inset=n
    for(let k=3;k<data.length;k+=4){
      if(!data[k])continue
      const x=(k>>2)%n,y=Math.floor((k>>2)/n)
      inset=Math.min(inset,x,y,n-x-1,n-y-1)
      coverage++
      if(data[k]!==255)soft++
    }
    assert.ok(coverage>n*n*.05&&soft>n&&inset>=2,'Alpha check '+file)
    bounds.push({file,inset,coverage,soft})
  }
  let x=(i%2)*400
  for(const size of scales){
    const src=size<192&&thumb?thumb:asset
    tiles.push({input:await sharp(path(src)).resize(size).png().toBuffer(),
      left:x,top:Math.floor(i/2)*192+Math.floor((192-size)/2)})
    x+=size
  }
}
await sheet(800,192*variants.length,tiles,'sizes')
await writeFile(output('quality.json'),JSON.stringify({uniqueFiles:seen.size,bounds},null,2)+'\n')
console.log(family,'checks passed for',seen.size,'transparent images')

import {studyCamera} from '../build.mjs'
import {render} from '../../renderer/ink.mjs'
if(family==='cycles'){
const {scene}=await import('./scene.mjs')
const proof=[]
for(const [i,name] of variants.entries()){
  const models=[scene(name,0),scene(name,1)]
  const cam=studyCamera({yaw:name==='recline'||name==='fan'?175:8,elevation:63,
    fitGroups:['body','hand','arm'], groups:['body','arm','hand','bar','crank','shorts','leg','shin','saddle','frame'],pad:1.115},models)
  for(const [j,m] of models.entries())proof.push({input:await render(m,cam,1024).resize(326).png().toBuffer(),top:i*326,left:j*326})
}
await sheet(652,326*variants.length,proof,'controls')
}

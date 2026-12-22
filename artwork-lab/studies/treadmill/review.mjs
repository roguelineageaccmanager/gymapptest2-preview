/* global URL, console */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {scene} from './scene.mjs'
import {studyCamera} from '../build.mjs'
import {render} from '../../renderer/ink.mjs'
const path=f=>fileURLToPath(new URL('../../'+f,import.meta.url))
const output=f=>path('comparisons/treadmill/'+f)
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
const contacts=[]
for(const [i,key] of ['sled','curved-sled','parachute'].entries()){
  const model=scene(key,0)
  const harness=i===2
  // Isolate the contacts from the complete loaded model and drop the
  // console from this diagnostic view to see both forearms.
  const groups=['body','arm','hand','shorts','bar','link','harness']
  if(harness)groups.push('frame','leg','shin','base')
  const cam=studyCamera({yaw:harness?14:0,elevation:harness?41:64,groups,
    center:harness?[0,5,1290]:[0,475,1470],size:harness?1430:1220},[model])
  contacts.push({input:await render(model,cam,1536,'ink').resize(532).png().toBuffer(),top:0,left:i*532})
}
await sheet(1596,532,contacts,'contacts')
await writeFile(output('quality.json'),JSON.stringify({uniqueFiles:seen.size,bounds},null,2)+'\n')
console.log('Treadmill checks passed for',seen.size,'transparent images')

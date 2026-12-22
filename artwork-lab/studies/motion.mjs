/* global URL, console */
// Twelve intervals on the very same mechanism. The strip stays in the lab.
// Trajectories are projections from 3D contacts, not screen-space tweens.
import {fileURLToPath} from 'node:url'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {studyCamera} from './build.mjs'
import {render} from '../renderer/ink.mjs'
import {stations} from '../review/stations.js'
import sharp from 'sharp'
const out=fileURLToPath(new URL('../comparisons/travel/',import.meta.url))
await mkdir(out,{recursive:true})
const tracks={}
const markers={
  mnhc:a=>[a.active,a.parked,a.brace,a.pivot],
  mg25:a=>[a.contacts[0],a.movingHorns[0],a.fixedHorns[0],a.pivots[0]],
  mg75:a=>[a.feet[0],a.discCenters[0],a.hands[0]],
}
const steps=12,px=480
for(const id of Object.keys(stations)){
  const {scene,views,variants}=await import('./'+id+'/scene.mjs')
  const camera=studyCamera(views.full,variants.flatMap(v=>[0,1].map(t=>scene(v,t))))
  const {frames}=JSON.parse(await readFile(out+'../'+id+'/views.json','utf8'))
  assert.deepEqual(frames[0].framing,[camera.cx,camera.cy,camera.size])
  const project=p=>camera.project(p).slice(0,2).map((q,i)=>Number((px*(.5+(q-(i?camera.cy:camera.cx))/camera.size)).toFixed(2)))
  for(const v of variants){
    const tiles=[],sample=[]
    for(let i=0;i<=steps;i++){
      const m=scene(v,i/steps)
      const input=await render(m,camera,1536,'ink').resize(px).png().toBuffer()
      if(i===0||i===steps){
        const suffix=i?'finish':'start'
        const [a,b]=await Promise.all([sharp(input).raw().toBuffer(),sharp(out+'../../exports/'+id+'/'+v+'-'+suffix+'.webp').raw().toBuffer()])
        // WebP discards colour in fully transparent pixels.
        for(let j=3;j<a.length;j+=4){
          if(a[j]!==b[j]||(a[j]&&!a.subarray(j-3,j).equals(b.subarray(j-3,j))))throw Error('Stale '+id+' '+v+' '+suffix)
        }
      }
      tiles.push({input,top:0,left:px*i})
      sample.push(markers[id](m.audit).map(project))
    }
    tracks[v]=sample
    await sharp({create:{width:px*(steps+1),height:px,channels:4,background:'#00000000'}}).composite(tiles)
      .webp({lossless:true,effort:3}).toFile(out+v+'.webp')
    console.log(id,v,'verified endpoints')
  }
}
await writeFile(out+'tracks.json',JSON.stringify(tracks)+'\n')

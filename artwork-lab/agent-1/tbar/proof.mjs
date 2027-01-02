import {variants,contact,scene,views,detailTime} from './scene.mjs'
import {render} from '../../renderer/ink.mjs'
import {studyCamera} from '../../studies/build.mjs'
import sharp from 'sharp'
import {resolve} from 'node:path'
const poses=variants.map(v=>[0,1,detailTime(v)].map((t,j)=>j===2?contact(v,t):scene(v,t)))
const full=studyCamera({...views.full,pad:1.088},poses.flatMap(a=>a.slice(0,2)))
const detail=studyCamera({...views.detail,pad:1.096},poses.map(a=>a[2]))
for (const [i,v] of variants.entries()) {
 const cells=[]
 for (const [j,m] of poses[i].entries()){
   const input=await render(m,j===2?detail:full,768,'ink',j===2).resize(290).png().toBuffer()
   cells.push({input,top:0,left:j*290})
 }
 await sharp({create:{width:870,height:290,channels:3,background:'#f7f9fa'}}).composite(cells).png().toFile(resolve(import.meta.dirname,v+'.png'))
}


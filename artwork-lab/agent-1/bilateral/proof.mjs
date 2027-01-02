import {variants,camera,scene,contact,detailTime} from './scene.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
import {resolve} from 'node:path'
for (const v of variants) {
 const full=camera(v,'full').c,detail=camera(v,'detail').c
 const cells=[]
 for (const [j,t] of [0,1,detailTime(v),0].entries()){
   const edge=j===3?40:340
   const input=await render(j===2?contact(v,t):scene(v,t),j===2?detail:full,j===3?960:1536,'ink',j>=2).resize(edge).png().toBuffer()
   cells.push({input,top:j===3?140:0,left:j*340})
 }
 await sharp({create:{width:1070,height:340,channels:3,background:'#f7f9fa'}}).composite(cells).png().toFile(resolve(import.meta.dirname,v+'.png'))
}

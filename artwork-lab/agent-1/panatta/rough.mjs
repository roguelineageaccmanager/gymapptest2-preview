import {scene,views,variants,detailTime} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
const tiles=[]
for (const [j,v] of variants.entries()){
 const frames=[0,1,detailTime(v)].map(t=>scene(v,t))
 const cam=studyCamera(views.full,frames)
 for(const [i,f] of frames.entries()){
   const c=i<2?cam:studyCamera(views.detail,[f])
   tiles.push({left:i*350,top:j*350,input:await render(f,c,1030,'ink',false).resize(350).png().toBuffer()})
 }
}
await sharp({create:{width:1050,height:350*variants.length,channels:3,background:'#f7f9fa'}}).composite(tiles).png().toFile(import.meta.dirname+'/rough.png')

import {scene,scene as contact,views,variants,detailTime} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
const tiles=[]
const which=process.argv.slice(2)
for(const v of variants.filter(v=>!which.length||which.includes(v))){
 const frames=[scene(v,0),scene(v,1),contact(v,detailTime(v))]
 const cam=studyCamera(views.full,frames.slice(0,2))
 const imgs=[]
 for(const [i,f] of frames.entries()){
   const c=i<2?cam:studyCamera(views.detail,[f])
   imgs.push({left:i*305,top:0,input:await render(f,c,810,'ink',false).resize(305).png().toBuffer()})
 }
 await sharp({create:{width:915,height:305,channels:3,background:'#f7f9fa'}}).composite(imgs).png().toFile(import.meta.dirname+'/'+v+'.png')
}


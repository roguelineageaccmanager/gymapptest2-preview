import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
import {scene} from './scene.mjs'
import {render} from '../renderer/ink.mjs'
import {studyCamera} from '../studies/build.mjs'
export const dir='agent-2/renders/'
export const full={yaw:151,elevation:36,pad:1.058}
export const poses=[scene(0),scene(1)]
export const view=studyCamera(full,poses)
export const detail={yaw:207,elevation:27,center:poses[0].pose.arms[1].hand.map((v,i)=>v-(i===2?26:0)),groups:['arm','hand','bar'],size:226}
const grip=studyCamera(detail,[poses[0]])
if(process.argv[1]?.replaceAll('\\','/').endsWith('agent-2/build.mjs')){
 await mkdir(dir,{recursive:true})
 for(const [role,i,cam,res,n,small] of [['start',0,view,1800,480,false],['finish',1,view,1800,480,false],['contact',0,grip,1600,480,false],['thumb',0,view,960,160,true]]){
   await render(poses[i],cam,res,'ink',small).resize(n).webp({lossless:true,effort:4}).toFile(dir+role+'.webp')
   if(role!=='thumb'&&!process.argv.includes('--draft'))await render(poses[i],cam,2688).resize(1536).webp({lossless:true,effort:4}).toFile(dir+role+'-master.webp')
 }
 await sharp(dir+'thumb.webp').resize(40).png().toFile(dir+'40.png')
 console.log({cx:view.cx,cy:view.cy,size:view.size})
}

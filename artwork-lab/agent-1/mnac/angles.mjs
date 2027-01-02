import {scene,validate} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
console.log(validate())
const frames=[0,1].map(t=>scene(t))
const angles=[[-52,29],[-58,24],[-60,20],[-65,23],[-67,28],[-70,19],[-73,27],[-79,24],[-97,26],[-105,32]]
const cells=[]
for(const [i,[yaw,elevation]] of angles.entries()){
 const cam=studyCamera({yaw,elevation,pad:1.06},frames)
 for(const [j,m] of frames.entries())cells.push({
   input:await render(m,cam,620,'ink',false).resize(232).png().toBuffer(),
   left:(2*(i%2)+j)*232, top:Math.floor(i/2)*232
 })
}
await sharp({create:{width:928,height:1160,channels:3,background:'#fafafa'}}).composite(cells).png().toFile('agent-1/mnac/angles.png')

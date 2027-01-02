import {scene,contact} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
const frames=[0,1,.76].map(t=>scene(t))
const cells=[]
for(const [i,[yaw,elevation]] of [[-61,27],[-64,25]].entries()){
 const cam=studyCamera({yaw,elevation,pad:1.07},frames)
 for(const [j,m] of frames.slice(0,2).entries()){
 cells.push({input:await render(m,cam,1500,'ink',false).resize(434).png().toBuffer(),left:j*434, top:i*434})
 cells.push({input:await render(m,cam,860,'ink',true).resize(40).png().toBuffer(),left:j*434+365, top:i*434+28})
 }
}
frames[2]=contact(.76)
for(const [i,elevation] of [10,23,34].entries()){
 const cam=studyCamera({yaw:0,elevation,groups:['plate','shin'],pad:1.08},frames.slice(2))
 cells.push({input:await render(frames[2],cam,1100,'ink',true).resize(280).png().toBuffer(),left:i*290,top:870})
}
await sharp({create:{width:868,height:1152,channels:3,background:'#f7f9fa'}}).composite(cells).png().toFile('agent-1/mnac/rough.png')

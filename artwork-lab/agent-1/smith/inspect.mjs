import {scene,entries} from '../../library/mb82.mjs'
import {moveMeshes} from '../../library/athlete.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
import {resolve} from 'node:path'
const names=['smith machine squat','smith machine bench press','smith machine bent over row','smith machine calf raise','smith machine shoulder press']
const cells=[]
const w=186
for(const [i,name] of names.entries()){
 const e=entries.find(x=>x.id===name)
 for(const [j,theta] of [0,180,210].entries()){
  const pair=[0,1].map(t=>scene(e,t))
  const c=Math.cos(theta*Math.PI/180),s=Math.sin(theta*Math.PI/180)
  for(const m of pair)moveMeshes(m,([x,y,z])=>[x*c-y*s,y*c+x*s,z])
  const cam=studyCamera({yaw:65,elevation:32},pair)
  for(const [k,m] of pair.entries()){
   cells.push({input:await render(m,cam,528,'ink',false).resize(w).png().toBuffer(),left:w*(j*2+k),top:w*i})
  }
 }
}
await sharp({create:{width:w*6,height:w*names.length,channels:3,background:'#f7f9fa'}}).composite(cells).png().toFile(resolve(import.meta.dirname,'inspect.png'))

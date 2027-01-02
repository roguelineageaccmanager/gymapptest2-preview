import {scene,views,variants,detailTime} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
import {resolve} from 'node:path'
const sweep=false
const pairs=variants.flatMap(v=>[0,1].map(t=>scene(v,t)))
const details=variants.map(v=>scene(v,detailTime(v)))
const cells=[]
const angles=[[views.full.yaw,views.full.elevation,views.detail.yaw,views.detail.elevation]]
const w=sweep?194:360,h=w*angles.length
for(const [i,[yaw,elevation,dy,de]] of angles.entries()){
 const cam=studyCamera({...views.full,yaw,elevation},pairs)
 const contact=studyCamera({...views.detail,yaw:dy,elevation:de},details)
 for(const [j,m] of [pairs[0],pairs[1],details[0],pairs[2],pairs[3],details[1]].entries()){
  const isContact=j%3===2
  cells.push({input:await render(m,isContact?contact:cam,sweep?600:1440,'ink',false).resize(w).png().toBuffer(),left:w*(sweep?j:j%3),top:w*(sweep?i:Math.floor(j/3))})
 }
}
await sharp({create:{width:w*(sweep?6:3),height:sweep?h:2*w,channels:3,background:'#f7f9fa'}}).composite(cells).png().toFile(resolve(import.meta.dirname,sweep?'angles.png':'rough.png'))

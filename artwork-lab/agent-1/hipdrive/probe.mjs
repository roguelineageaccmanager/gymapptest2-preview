import {moveMeshes} from '../../library/athlete.mjs'
import {station} from './deadlift.mjs'
import {render} from '../../renderer/ink.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {resolve} from 'node:path'
const poses=[0,1,.6].map(station)
poses.forEach(checkBody)
for(const m of poses)moveMeshes(m,([x,y,z])=>[-x,-y,z]);const cam=studyCamera({yaw:65,elevation:32},poses)
for(const [i,m] of poses.entries()){
 const view=i<2?cam:studyCamera({yaw:28,elevation:61,groups:['arm','hand','handle','body']},[m])
 await render(m,view,960,'ink',false).resize(340).flatten({background:'white'}).png().toFile(resolve(import.meta.dirname,'proof'+i+'.png'))
}


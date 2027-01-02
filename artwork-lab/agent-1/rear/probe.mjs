import {contact,validate} from './scene.mjs'
import {moveMeshes} from '../../library/athlete.mjs'
import {station} from './frame.mjs'
import {render} from '../../renderer/ink.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {resolve} from 'node:path'
const poses=[0,1,.6].map(station)
poses.forEach(checkBody);poses[2]=contact("MG40",.4)
const cam=studyCamera({yaw:65,elevation:32},poses.slice(0,2))
for(const [i,m] of poses.entries()){
 const view=i<2?cam:studyCamera({yaw:28,elevation:61,groups:['plate','shin']},[m])
 await render(m,view,960,'ink',false).resize(340).flatten({background:'white'}).png().toFile(resolve(import.meta.dirname,'proof'+i+'.png'))
}



console.log(validate())


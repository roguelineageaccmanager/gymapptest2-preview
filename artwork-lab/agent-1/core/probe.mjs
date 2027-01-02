import {moveMeshes} from '../../library/athlete.mjs'
import {station} from './station.mjs'
import {render} from '../../renderer/ink.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {checkBody} from '../../library/athlete.mjs'
import {resolve} from 'node:path'
for(const v of ['MNBC','MNCC']){const poses=[0,1,.6].map(t=>station(v,t))
poses.forEach(checkBody)
const cam=studyCamera({yaw:65,elevation:32},poses)
for(const [i,m] of poses.entries()){
 const view=i<2?cam:studyCamera({yaw:28,elevation:61,groups:['arm','hand','strap','drive','body']},[m])
 await render(m,view,960,'ink',false).resize(340).flatten({background:'white'}).png().toFile(resolve(import.meta.dirname,v+i+'.png'))
}


}


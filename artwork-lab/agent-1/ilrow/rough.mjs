import {scene,views,variants,detailTime} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import sharp from 'sharp'
const both=process.argv.includes('--both')
const frames=variants.filter(v=>v.startsWith('both')===both).flatMap(v=>[0,1,detailTime(v)].map(t=>scene(v,t)))
const cs=Object.values(views).map((v,i)=>studyCamera(v,frames.filter((_,k)=>(k%3===2)===!!i)))
let items=[]
for (const [j,f] of frames.entries())items.push({input:await render(f,cs[+(j%3===2)],815,'ink',false).resize(300).png().toBuffer(),left:j%3*300,top:Math.floor(j/3)*300})
await sharp({create:{width:900,height:1200,channels:3,background:'#fafcfe'}}).composite(items).png().toFile('agent-1/ilrow/qa/'+(both?'both':'rough')+'.png')

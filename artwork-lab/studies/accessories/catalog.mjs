/* global URL, console, process */
// Render hardware previews only. Grip labels and exercise bindings live in
// the family manifests and always point to drawings with a complete athlete.
import { readFile,mkdir,writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { Model,X,Z,add,mul } from '../../renderer/geometry.mjs'
import { attach } from '../../attachments/latbar.mjs'
import { render } from '../../renderer/ink.mjs'
import { ATTACHMENTS } from '../../../js/domain/attachments.js'
import { studyCamera } from '../build.mjs'
import { cableAttachment } from './cable.mjs'
import { wearable } from './wearable.mjs'

const file=p=>fileURLToPath(new URL('../../'+p,import.meta.url))
const output=(family,name)=>file(family+'/accessories/'+name)
const blank=[0,0,0]
export const ids=[
  'latbar','bar','ezbar','vbar','ergowideover','neutralhandle','mediumhandle','widehandle','rope',
  'longrope','singlerope','handle','softhandle','handles','cuff','ankle','hipbelt','headharness',
]
function shortLead(m,t,d=51) {
  m.group='lead'
  m.rod(t.lead,add(t.lead,t.up||Z,d),3.7,37)
}
export function equipment(id) {
  const m=new Model()
  let yaw=-12,elevation=19
  if(id==='latbar') {
    attach(m,blank)
    shortLead(m,{lead:mul(Z,141)},90)
    yaw=-7
  } else if(id==='handles') {
    for(const s of [-1,1])shortLead(m,cableAttachment(m,'handle',[s*107,0,0],Z,X,{side:s}))
  } else if(['cuff','ankle','hipbelt','headharness'].includes(id)) {
    const part=wearable(m,id,blank)
    shortLead(m,part,39)
    yaw=id==='cuff'?-116:id==='ankle'?114:149
    elevation=id==='headharness'?15:id==='ankle'?41:25
  } else {
    const neutral=['neutralhandle','mediumhandle','widehandle'].includes(id)
    const rope=id.endsWith('rope')
    if(neutral){yaw=-27;elevation=34}
    if(id==='vbar'){yaw=4;elevation=-29}
    if(id==='ergowideover'){yaw=10;elevation=37}
    if(id==='handle'||id==='softhandle'){yaw=-12;elevation=8}
    if(rope){yaw=-4;elevation=7}
    const opts=rope?{spread:id==='longrope'?128:88,down:mul(Z,-1),hanging:true}:{}
    shortLead(m,cableAttachment(m,id,blank,Z,X,opts),id==='ergowideover'?76:51)
  }
  return {m,settings:{yaw,elevation,pad:1.115}}
}

export async function buildCatalog(draft=false) {
  const directory=draft?'.cache':'exports'
  for(const d of draft?['.cache']:['.cache','exports','prototypes','comparisons'])
    await mkdir(file(d+'/accessories'),{recursive:true})
  const cards=[],rows=[],keys=new Set(),tile=214
  for(const [i,id] of ids.entries()) {
    const {m,settings}=equipment(id)
    const cam=studyCamera(settings,[m])
    if(id==='rope'||id==='longrope')cam.size=781
    const name=ATTACHMENTS[id]
    const img=render(m,cam,draft?720:1536)
    const asset=directory+'/accessories/'+id+'.webp'
    await img.resize(480).webp({lossless:true,effort:3}).toFile(file(asset))
    const entry={id,name,asset,yaw:settings.yaw,elevation:settings.elevation,extentMm:cam.size}
    if(!draft) {
      entry.thumb='exports/accessories/'+id+'-thumb.webp'
      entry.master='prototypes/accessories/'+id+'.webp'
      await render(m,cam,960,'ink',true).resize(160).webp({lossless:true,effort:3}).toFile(file(entry.thumb))
      await render(m,cam,2304).resize(1536).webp({lossless:true,effort:3}).toFile(file(entry.master))
      for(const [path,px] of [[asset,480],[entry.thumb,160],[entry.master,1536]]) {
        const {data,info}=await sharp(await readFile(file(path))).raw().toBuffer({resolveWithObject:true})
        const hash=createHash('sha256').update(data).digest('hex')
        if(info.width!==px||info.height!==px||info.channels!==4||keys.has(hash))throw Error('Incorrect image format or repeated pixels '+path)
        keys.add(hash)
        let ink=0,partial=0,margin=px
        for(let j=3;j<data.length;j+=4)if(data[j]) {
          const k=(j-3)/4,r=Math.floor(k/px),c=k%px
          if(data[j]===255)ink++
          else partial++
          margin=Math.min(margin,c,r,px-c-1,px-r-1)
        }
        if(!ink||!partial||margin<2)throw Error('Check alpha '+path)
      }
    }
    const input=await sharp(file(asset)).resize(tile).png().toBuffer()
    cards.push({input,top:Math.floor(i/6)*tile,left:(i%6)*tile})
    rows.push(entry)
  }
  const sheet=await sharp({create:{width:tile*6,height:tile*3,channels:3,background:'#f1f4f6'}})
    .composite(cards).png().toBuffer()
  await writeFile(output('.cache','sheet.png'),sheet)
  if(!draft) {
    await writeFile(output('comparisons','views.json'),JSON.stringify({entries:rows,verified:keys.size},null,2)+'\n')
    await writeFile(output('comparisons','sheet.png'),sheet)
  }
  console.log(ids.length,'accessories',draft?'draft':keys.size+' files verified')
}
if(process.argv[1]===fileURLToPath(import.meta.url))await buildCatalog(process.argv.includes('--draft'))

// Both grip selectors use the same down-sampled Ink pass and one pooled fit.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {studyCamera} from '../studies/build.mjs'
import {render} from '../renderer/ink.mjs'
import {lab,hash,guard} from './agent2-gate.mjs'
import {scene,config} from './agent2-tbar.mjs'
import sharp from 'sharp'
const entries=guard(['close','wide'].map(config))
const detail=entries.map(e=>scene(e,0))
for(let j=0;j<=16;j++){
 const [a,b]=entries.map(e=>scene(e,j/16))
 const hardware=m=>m.meshes.filter(o=>['bar','support'].includes(o.group))
 assert.deepEqual(hardware(a),hardware(b))
}
const cam=studyCamera({yaw:180,elevation:42,groups:['hand','arm','bar','body'],pad:1.10},detail)
for(const [i,m] of detail.entries()){
 const e=entries[i],path=lab+'comparisons/library/agent2-tbar-'+e.position+'/index.json'
 const db=JSON.parse(fs.readFileSync(path)),r=db.records[0]
 assert.equal(r.id,e.id)
 const asset=r.base+'-grip.webp'
 const image=await render(m,cam,1536,'ink',true).resize(288).webp({lossless:true,effort:2}).toBuffer()
 const raw=await sharp(image).raw().toBuffer()
 let border=288
 for(let k=0;k<288*288;k++)if(raw[k*4+3])border=Math.min(border,k%288,287-k%288,Math.floor(k/288),287-Math.floor(k/288))
 assert(border>1)
 fs.writeFileSync(lab+asset,image)
 r.position=e.position
 r.detail={t:0,yaw:180,elevation:42,framing:[cam.cx,cam.cy,cam.size]}
 r.files[3]={asset,px:288,sha256:hash(image),border}
 fs.writeFileSync(path,JSON.stringify(db,null,2)+'\n')
}

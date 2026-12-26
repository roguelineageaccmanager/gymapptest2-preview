// In-memory reproduction only. This command never overwrites the original study.
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {pairs} from '../renderer/model.mjs'
import {camera} from '../cameras/fit.mjs'
import {render} from '../renderer/ink.mjs'
const src=p=>readFile(new URL('../'+p,import.meta.url))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const proof=JSON.parse(await src('comparisons/library/agent3-pilot/reference.json'))
assert.equal(process.versions.node.split('.')[0],'24')
const poses=pairs(),cam=camera('mid',poses)
assert.deepEqual([cam.cx,cam.cy,cam.size],proof.framing)
const bytes=await render(poses[0],cam,1536,'ink',false).resize({width:480,kernel:sharp.kernel.lanczos3})
  .webp({lossless:true,effort:3}).toBuffer()
assert.equal(sha(bytes),proof.reproduction)
assert.deepEqual(bytes,await src('exports/overhand-start.webp'))
const layer=await sharp({create:{width:480,height:480,channels:3,background:'#f9fafb'}}).composite([{input:bytes}]).png().toBuffer()
const crop=(buf,left,top)=>sharp(buf).removeAlpha().extract({left,top,width:320,height:460}).raw().toBuffer()
const rgb=await crop(layer,0,20),kit=await crop(await src('comparisons/contact.png'),15,60)
assert.equal(sha(rgb),proof.rgb)
assert.equal(sha(kit),proof.sheet)
assert.deepEqual(kit,rgb)
console.log('PASS',sha(bytes),rgb.length,'matched RGB channels')

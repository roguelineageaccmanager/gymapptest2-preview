import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {resolve,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const home=import.meta.dirname,app=resolve(process.argv[2])
const id='machine incline chest press'
const scope=JSON.parse(read(resolve(home,'../batch/scope.json'),'utf8')).filter(o=>o.exercise_id===id)
const guide=await import(pathToFileURL(resolve(app,'js/domain/guide-media.js')))
assert.deepEqual(scope.map(o=>o.position).sort(),['','angled','neutral','overhand'])
const rows=scope.map(o=>{
 assert.equal(o.attachment,'')
 assert.equal(o.action,'REVIEW')
 const old=guide.getGuideMedia('exercise',id,undefined,o.position||undefined)
 const src=[old.thumbnail,...old.images,old.closeup].filter(Boolean).map(fileURLToPath)
 const names=src.map(p=>relative(app,p).replaceAll('\\','/'))
 assert.deepEqual(names,[o.thumbnail,o.start,o.finish,o.detail].filter(Boolean))
 return {id,attachment:'',position:o.position,previous:names.map((file,i)=>({file,sha256:createHash('sha256').update(read(src[i])).digest('hex')})),maximumConsumers:Number(o.max_consumers)}
})
console.log(rows.map(r=>[r.id,r.position,r.maximumConsumers,r.previous.length]))
write(resolve(home,'previous.json'),JSON.stringify({candidate:'M965',purpose:'Read-only comparison of old assets. No changes proposed by this file.',rows},null,2))

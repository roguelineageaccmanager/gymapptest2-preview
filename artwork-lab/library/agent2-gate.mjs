import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
export const lab=fileURLToPath(new URL('../',import.meta.url))
export const hash=b=>createHash('sha256').update(b).digest('hex')
const raw=fs.readFileSync(process.env.AGENT2_ASSIGNMENTS||lab+'../../kit/Gym-Tracker-Parallel-Art-20261220/agent-2-assignments.json')
export const digest=hash(raw)
assert.equal(digest,'9c3561ef5bd924dab47a7850ef3b92ad1cb9eac204f577217b2a78ac197c8ff4')
export const rows=JSON.parse(raw).rows
assert.equal(new Set(rows.map(r=>r.id)).size,214)
const lookup=JSON.parse(fs.readFileSync(lab+'.cache/coverage.json')).inventory
export const key=r=>JSON.stringify([r.id,r.attachment??null,r.position??null])
export function guard(entries){
 const keys=new Set()
 for(const e of entries){
  const r=rows.find(x=>x.id===e.id),ref=lookup.find(x=>x.id===e.id)
  assert.ok(r&&r.owner==='2'&&r.setups.some(s=>key({...s,id:r.id})===key(e)&&!s.candidate),key(e))
  assert.ok(ref&&ref.name===r.name&&ref.equipment===r.equipment&&ref.setups.some(s=>key({...s,id:r.id})===key(e)), 'Inventory mismatch '+key(e))
  assert(!keys.has(key(e)),key(e))
  keys.add(key(e))
 }
 return entries
}
if(import.meta.main)setImmediate(async()=>{for(const family of process.argv.slice(2)){
 assert.match(family,/^agent2-[a-z0-9-]+$/)
 console.log(family,guard((await import('./'+family+'.mjs')).entries).length,'assigned')
}})

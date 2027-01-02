// Run from the private lab with node agent-2/next/dev-dbbench/check.mjs.
import assert from 'node:assert/strict'
import {scene,full,detail,pose} from '../dbbench.mjs'
import {checkBody} from '../../../library/athlete.mjs'
import {len,dot,sub,add} from '../../../renderer/geometry.mjs'
import {studyCamera} from '../../../studies/build.mjs'

const models=[scene(0),scene(1)], view=studyCamera(full,models)
const close=(v,n,tol=.001)=>assert(Math.abs(v-n)<=tol, v+' expected '+n)
const low=verts=>Math.min(...verts.map(p=>p[2]))
const extent=(verts,i)=>Math.max(...verts.map(p=>p[i]))-Math.min(...verts.map(p=>p[i]))
const result=[]
let z=Infinity
for(let k=0;k<=100;k++){
  const {arms,b}=pose(k/100)
  assert(arms[0].hand[2]<z)
  z=arms[0].hand[2]
  for(const a of arms){
    close(len(sub(a.elbow,a.S)),322)
    close(len(sub(a.elbow,a.wrist)),267)
    close(len(sub(a.wrist,a.hand)),67)
    close(a.bend,0,.001)
    close(dot(a.direction,a.rail),0)
    assert.equal(a.palm,1)
  }
  for(const leg of b.legs){
    close(leg.heel[2],0)
    close(leg.tip[2],0)
  }
}
for(const m of models){
  checkBody(m)
  const byGroup=g=>m.meshes.filter(o=>o.group===g)
  const byTag=t=>m.meshes.filter(o=>o.tag===t)
  const frame=m.meshes.filter(o=>['base','frame','pad'].includes(o.group)).flatMap(o=>o.verts)
  assert.deepEqual([0,1,2].map(i=>Math.round(extent(frame,i))),[510,1328,450])
  const head=byGroup('body')[1].verts
  const support=[low(head),low(byGroup('body')[0].verts.filter(([x,y])=>Math.abs(x)<140&&y>-580&&y< -379)),low(byGroup('shorts')[0].verts)]
  for(const n of support)close(n,450,1)
  assert.equal(byGroup('shin').filter(o=>Math.abs(low(o.verts))<.01).length,2)
  assert.equal(byTag('weight').length,4)
  assert.equal(byTag('grip').length,2)
  assert.equal(byTag('finger').length,10)
  const distances=byTag('finger').map(o=>{
    const a=m.pose.arms[o.verts[0][0]>0?1:0]
    return Math.min(...o.verts.map(p=>{
      const d=sub(p,a.hand)
      assert(Math.abs(dot(d,a.rail))<58)
      return len(add(d,a.rail,-dot(d,a.rail)))
    }))
  })
  for(const d of distances)close(d,15,.15)
  for(const arm of m.pose.arms){
    const v=byTag('weight').filter(o=>o.verts[0][0]*arm.s>0).flatMap(o=>o.verts)
    close(Math.max(...v.map(p=>{
      const d=sub(p,arm.hand)
      return len(add(d,arm.rail,-dot(d,arm.rail)))
    })),89)
    close(len(sub(arm.elbow.slice(0,2),arm.hand.slice(0,2))),0)
  }
  const weights=byTag('weight').flatMap(o=>o.verts).map(view.project)
  let min=Infinity
  for(const [x,y] of head.map(view.project))for(const [u,v] of weights)min=Math.min(min,Math.hypot(x-u,y-v))
  const projected=min*40/view.size
  assert(projected>1.2)
  result.push({support,contact:Math.min(...distances),minHeadToWeightVertexGap40px:projected})
}
assert.deepEqual(detail.center,add(models[detail.t].pose.arms[1].hand,[0,0,-31]))
console.log(result)

import {dot,len,add,sub,cross,mul,unit} from '../../../renderer/geometry.mjs'
import {checkBody} from '../../../library/athlete.mjs'
import assert from 'node:assert/strict'
for(const id of ['lateral','curl','hammer']){
 const {scene}=await import('../'+id+'.mjs')
 const kind=id==='lateral'
 const end=kind?122:141,r=kind?60:72.5
 const gaps={},ff=[]
 const prev=scene(0).pose
 const sig=x=>Math.round(x*100)/100
 for(let k=0;k<=100;k++){
  const m=scene(k/100)
  checkBody(m)
  for(const l of m.pose.legs){
    assert(Math.abs(l.heel[2])<.001&&Math.abs(l.tip[2])<.001)
    assert.deepEqual(l.sole,prev.legs.find(v=>v.s===l.s).sole)
  }
  for(const a of m.pose.arms){
    const palm=mul(cross(a.rail,a.direction),-a.palm)
    const start=prev.arms.find(v=>v.s===a.s)
    if(kind){
      if(k===0)assert(palm[0]*a.s<-.9)
      if(k===100){
        assert(Math.abs(a.elbow[2]-a.S[2])<.001)
        assert(palm[2]<-.9)
      }
    }else{
      assert.deepEqual(a.elbow,start.elbow)
      if(id==='curl'){
        assert(Math.abs(palm[0])<.26)
        if(k===0)assert(palm[1]>.95)
        if(k===100)assert(palm[2]>.6)
      }else assert(palm[0]*a.s<-.95)
    }
    const others=m.meshes.filter(o=>!['bar','hand'].includes(o.group))
    for(const o of others){
     for(const p of o.verts){
       const d=sub(p,a.hand),x=dot(d,a.rail),v=Math.abs(x)
       if(v>end+55)continue
       const radial=len(add(d,a.rail,-x))
       const signedDistance=Math.max(70-v,v-end,radial-r)
       const g=o.group
       if(!gaps[g]||signedDistance<gaps[g].gap)gaps[g]={gap:sig(signedDistance),at:k/100}
     }
    }
    const fingers=m.meshes.filter(o=>o.tag==='finger'&&o.verts[0][0]*a.s>0)
    assert.equal(fingers.length,5)
    for(const obj of fingers){
      const offset=Math.min(...obj.verts.map(p=>{const d=sub(p,a.hand);return len(add(d,a.rail,-dot(d,a.rail)))}))-15
      ff.push(offset)
    }
  }
 }
 assert(Math.min(...ff)>-1&&Math.max(...ff)<.25)
 assert(Object.values(gaps).every(g=>g.gap>0))
 console.log(id,gaps,'finger offsets',sig(Math.min(...ff)),sig(Math.max(...ff)))
}

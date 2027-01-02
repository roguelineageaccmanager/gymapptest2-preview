import {press,assumptions} from '../presses.mjs'
import {checkBody} from '../../../library/athlete.mjs'
import {dot,sub,len,add} from '../../../renderer/geometry.mjs'
import assert from 'node:assert/strict'
for(const [i,id] of Object.keys(assumptions).entries()){
 const range={}; let prev
 function track(k,v){const r=range[k]??=[Infinity,-Infinity];r[0]=Math.min(v,r[0]);r[1]=Math.max(v,r[1])}
 for(let step=0;step<=100;step++){
  const m=press(id,step/100),{arms,legs}=m.pose
  checkBody(m)
  const {up,hinge,normal,seat,face}=m.support
  const body=m.meshes.filter(o=>o.group==='body')
  const shorts=m.meshes.filter(o=>o.group==='shorts')
  for(const [key,obj,from,to] of [['upperBack',body[0],380,589],['occiput',body[1],670,895]]){
    const v=obj.verts.filter(p=>Math.abs(p[0])<130&&dot(sub(p,hinge),up)>from&&dot(sub(p,hinge),up)<to)
    track(key,Math.min(...v.map(p=>dot(sub(p,hinge),normal)-face)))
  }
  track('pelvis',Math.min(...shorts[0].verts.filter(p=>Math.abs(p[0])<120&&p[1]>0&&p[1]<306).map(p=>p[2]-seat)))
  for(const o of m.meshes.filter(o=>o.group==='shin'&&o.tone===173))track('sole',Math.min(...o.verts.map(p=>p[2])))
  for(const a of arms){
    track('elbow',a.flex);track('wrist',a.bend)
    for(const o of m.meshes.filter(o=>o.tag==='finger'&&o.verts[0][0]*a.s>0)){
      track('finger',Math.min(...o.verts.map(p=>{const d=sub(p,a.hand);track('collar',58-Math.abs(dot(d,a.rail)));return len(add(d,a.rail,-dot(d,a.rail)))-15})))
    }
    const bar=m.meshes.filter(o=>o.group==='bar'&&Math.sign(o.verts[0][0])===a.s)
    track('endCap',Math.min(...bar.flatMap(o=>o.verts.map(p=>p[0]*a.s)))*2)
    for(const p of body.flatMap(o=>o.verts)){
      const d=sub(p,a.hand),x=dot(d,a.rail)
      track('dumbbellToHeadAndChest',Math.hypot(Math.max(0,Math.abs(x)-166),Math.max(0,len(add(d,a.rail,-x))-89)))
    }
  }
  const z=arms[1].hand[2];if(step)track('deltaZ',(z-prev)*(i?1:-1));prev=z
 }
 const near=(key,lo,hi)=>assert(range[key][0]>=lo&&range[key][1]<=hi,id+' '+key+' '+range[key])
 near('upperBack',-1,1)
 near('occiput',-1,1)
 near('pelvis',-1,1)
 near('sole',-.001,.001)
 near('wrist',0,.001)
 near('finger',-.11,.11)
 near('collar',0,58)
 near('endCap',-.001,Infinity)
 near('dumbbellToHeadAndChest',90,Infinity)
 near('deltaZ',.001,Infinity)
 if(i===1)assert(Math.abs(range.endCap[0])<.001)
 console.log(id,range)
}

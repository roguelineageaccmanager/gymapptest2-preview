import {readFileSync as read} from 'node:fs'
const b=read(process.argv[2])
const size=b.readUInt32LE(12),d=JSON.parse(b.slice(20,20+size))
const nn=d.nodes.filter(n=>n.mesh!==undefined)
const objects=nn.map(({matrix:m,mesh},id)=>{
 const a=d.accessors[d.meshes[mesh].primitives[0].attributes.POSITION]
 const view=d.bufferViews[a.bufferView],offset=20+size+8+view.byteOffset+(a.byteOffset??0)
 const pts=[]
 for(let i=0;i<a.count;i++){
   const off=offset+i*(view.byteStride||12),x=b.readFloatLE(off),y=b.readFloatLE(off+4),z=b.readFloatLE(off+8)
   const f=j=>Math.round((m[12+j]+x*m[j]+y*m[4+j]+z*m[8+j])*1000)
   pts.push([f(0),-f(2),f(1)])
 }
 return {id,pts}
})
const bounds=pts=>{
 const lo=[1e6,1e6,1e6],hi=[-1e6,-1e6,-1e6]
 for(const p of pts)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i])}
 return {c:lo.map((x,i)=>Math.round((x+hi[i])/2)),d:lo.map((x,i)=>hi[i]-x),lo,hi}
}
const keys={}
objects.forEach(o=>{
 const {c}=bounds(o.pts)
 const key=Object.keys(keys).find(k=>Math.hypot(c[0]-keys[k].x,c[1]-keys[k].y)<1200)
 if(key)keys[key].objs.push(o)
 else keys[o.id]={objs:[o],x:c[0],y:c[1]}
})
for(const [i,n] of [ [562,618],[618,685],[685,745],[981,1043],[1043,1098],[1309,1374]]){
 const k=String(i),v={objs:objects.slice(i,n)}
 const all=bounds(v.objs.flatMap(x=>x.pts)),es=v.objs.map(o=>o.id)
 if(!process.argv[3])console.log(k,es.length,es.at(-1),all.c.join(','),all.d.join(','))
 console.log(i,'group',all.c.join(','),all.d.join(','))
 if(k===process.argv[3]||process.argv[3]==='all'){
 for(const o of v.objs){
  const bb=bounds(o.pts),center=bb.c.map((x,i)=>i===2?x:x-all.c[i])
  if([562,618,685,981].includes(i)&&center[0]>=-25&&bb.c[2]>630&&bb.c[2]<1230&&bb.d[0]>350)console.log(o.id,center.join(','),bb.d.join(','),o.pts.length)
  if((process.argv[4]||'').split(',').includes(String(o.id))){
    const ps=o.pts.map(pt=>pt.map((x,i)=>i===2?x:x-all.c[i])).filter(([x])=>x>=0)
    const by=new Map()
    for(const pt of ps){const z=Math.round(pt[0]/50)*50;if(!by.has(z))by.set(z,[]);by.get(z).push(pt)}
    for(const [x,arr] of [...by.entries()].sort((a,b)=>a[0]-b[0])){
      const {lo,hi}=bounds(arr);console.log(o.id,x,lo.join(','),hi.join(','),arr.length)
    }
  }
 }
 }
}

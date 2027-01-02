import {add,sub,mul,len} from '../../renderer/geometry.mjs'
function plate(m,p,s){
  // Cast hub with recessed web, two real hand holes and raised outer rim.
  const tau=Math.PI*2
  const pt=(r,x,t)=>[s*(681+x),p[1]+r*Math.cos(t-.4),p[2]+r*Math.sin(t-.4)]
  const ring=(profile,tone,left=0,right=tau)=>{
    let rows=Math.ceil((right-left)*16),verts=[],faces=[]
    for(let i=0;i<=rows;i++){
      const angle=left+(right-left)*i/rows
      for(const [j,[r,x]] of profile.entries()){
        const k=verts.length,h=k-profile.length
        verts.push(pt(r,x,angle))
        if(i&&j)faces.push(k,k-1,h,h,h-1,k-1)
      }
    }
    m.meshes.push({verts,faces,tone,group:'load',tag:'disc'+s})
  }
  ring([[25,-26],[58,-26],[63,-17],[63,17],[58,26],[25,26],[25,-26]],105)
  ring([[61,-16],[138,-16],[138,16],[61,16]],149)
  ring([[191,-16],[205,-16],[205,16],[191,16],[191,-16]],149)
  ring([[202,-16],[207,-23],[219,-23],[225,-17],[225,17],[219,23],[207,23],[202,16]],76)
  for(const a of [0,Math.PI]){
    ring([[137.9,-16],[191.1,-16],[191.1,16],[137.9,16]],149,a+.39,a+Math.PI-.39)
    for(const b of [a-.39,a+.39]){
      m.meshes.push({verts:[[138,-16],[191,-16],[191,16],[138,16]].map(([r,x])=>pt(r,x,b)),faces:[0,1,2,2,3,0],tone:96,group:'load',tag:'disc'+s})
    }
  }
}
export function olympicBar(m,p){
  // Match the inside of the finger curl to the 29 mm shaft.
  for(const item of m.meshes) if(item.tag==='finger'){
    item.verts=item.verts.map(v=>{
      const c=[v[0],p[1],p[2]],d=sub(v,c),r=len(d)
      return r<22?add(c,mul(d,Math.max(14.25,r-.82*(22-r)/7)/r)):v
    })
  }
  m.group='bar'
  const point=x=>[x,p[1],p[2]]
  m.rod(point(-655),point(655),14.5,184,'shaft')
  for(const s of [-1,1]){
    const part=(x1,x2,r,t)=>m.rod(point(s*x1),point(s*x2),r,t)
    part(403,407,14.7,99)
    part(635,655,39,120)
    part(655,1100,25,196)
    part(1085,1099,25.8,120)
    part(1099,1100,16,68)
    plate(m,p,s)
    part(707,752,42,80)
    part(747,754,36,161)
    m.block(add(point(s*729),[0,6,40]),[35,36,17],90,5)
  }
}


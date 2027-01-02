import {scene,assembly,variants} from './scene.mjs'
import {dot,sub,len} from '../../renderer/geometry.mjs'
for(const v of variants.filter(v=>v.includes('Single'))){
 const m=scene(v,.13)
 const finger=m.meshes.filter(o=>o.group==='hand'&&o.verts[0][0]<0).flatMap(o=>o.verts)
 const thigh=m.meshes.find(o=>o.group==='leg').verts
 const top=thigh.filter(([x,y,z])=>y>158&&y<325)
 let gap=Infinity,dist=Infinity,at=null
 for(const f of finger)for (const p of top){
  if(Math.abs(f[0]-p[0])<8&&Math.abs(f[1]-p[1])<8&&gap>f[2]-p[2]){gap=f[2]-p[2];at=f.map(Math.round)}
  dist=Math.min(dist,len(sub(f,p)))
 }
 console.log(v,gap,dist,at,m.audit.elbowFlex[0],m.audit.wristBend[0])
}

import {entries,scene} from './station.mjs'
import {checkBody} from '../../library/athlete.mjs'
for(const e of entries){
 let result=[]
 for(let i=0;i<=8;i++){
  const t=i/8
  try{
   const m=scene(e,t);checkBody(m)
   const nearest=['body','shorts','leg','shin','arm'].map(g=>[g,Math.round(10*(Math.min(...m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts.map(([x,y,z])=>Math.hypot(y,z-m.audit.shaftHeight))))-15))/10]).sort((a,b)=>a[1]-b[1])[0]
   if(nearest[1]<0||e.cfg.clean||e.cfg.row||e.id==='smith machine squat')result.push([t,...nearest])
  }catch(err){
   console.log(e.id,t,err.message,err.stack.split('\n')[1]);break
  }
 }
 if(result.length)console.log(e.id,JSON.stringify(result))
}

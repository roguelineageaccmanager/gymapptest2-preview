import {dot,X} from '../../renderer/geometry.mjs'
import {tilt} from '../../studies/mg50/parts.mjs'
// Keep the entire station rigid. On models with a tower on the viewer's side
// present the open side, without a reflection or a change to the camera.
export const open=new Set(['legstances','mnjc','mnup','mnic','mn2p','mb91'])
export function orient(m,transform){
 return {...m,meshes:m.meshes.map(o=>({...o,verts:o.verts.map(transform)})),
  lines:m.lines.map(o=>({...o,path:o.path.map(transform)}))}
}
export function stage(m,f){
 return open.has(f)?orient(m,([x,y,z])=>[-x,-y,z]):m
}
export function contact(m,f){
 if(!['legstances','mg50','mg75'].includes(f))return m
 // The footplate is the local ground plane for the inset. Keep the rigged
 // shoes, outsole and tread together. Never rotate left and right separately.
 if(f!=='legstances'){
  const parts=m.meshes.filter(o=>o.group==='shin')
  if(parts.length!==6||parts[2].tone!==173||parts[5].tone!==173)throw Error('Missing shoes')
  const cut=new Set([parts[0],parts[3]])
  m.meshes=m.meshes.filter(p=>!cut.has(p))
  const lines=m.lines.filter(o=>o.group==='shin').slice(6)
  m.lines=m.lines.filter(o=>o.group!=='shin').concat(lines)
 }
 const a=f==='legstances'?80:115
 const y=tilt(a),z=tilt(90+a)
 return orient(m,p=>[dot(p,X),dot(p,y),dot(p,z)])
}

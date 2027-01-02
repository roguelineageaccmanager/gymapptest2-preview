import {station} from './deadlift.mjs'
import {add,sub,dot,len} from '../../renderer/geometry.mjs'
import {map} from './pose.mjs'
for(let i=0;i<=10;i++){
 const m=station(i/10),pt=map(m.audit.leverAngleDeg),a=pt([221,-145,404]),b=pt([221,77,404]),d=sub(b,a)
 const gap=p=>len(sub(p,add(a,d,Math.max(0,Math.min(1,dot(sub(p,a),d)/dot(d,d))))))-16
 const c=pt([0,-485,325]),dist=p=>Math.hypot(p[1]-c[1],p[2]-c[2])-44
 const gs=['leg','shin','shorts','arm','hand','body'].map(g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts))
 for(let f of [gap,dist])console.log(i,f.name,...gs.map(v=>Math.round(Math.min(...v.map(f)))))
}

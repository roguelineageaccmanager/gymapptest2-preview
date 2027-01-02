import {add,sub,mix,dot,unit,len} from '../../renderer/geometry.mjs'
import {dist,both} from '../../library/athlete.mjs'
import {circuit} from './frame.mjs'
export function inspect({b,arms,contacts,point}){
 const parts=[]
 for(const a of arms){
   parts.push(['fore'+a.s,a.elbow,a.wrist,37],['arm'+a.s,a.S,a.elbow,48])
 }
 for(const l of b.legs){
   parts.push(['quad'+l.s,l.hip,l.knee,72],['calf'+l.s,l.knee,l.ankle,51])
 }
 const s0=mix(arms[0].S,arms[1].S,.5)
 parts.push(['body',b.hip,s0,129],['head',add(s0,[0,0,85]),add(s0,[0,0,182]),91])
 const reports=[]
 for(const s of both){
  const c=contacts[s]
  if(!c)continue
  const p=circuit(null,s,c).segments[c.port]
  for(const [i,j] of [[0,1],[3,2]]){
    const u=p[i],end=p[j],v=unit(sub(end,u))
    for(const [kind,h,w,r] of parts){
      let gap=Infinity
      for(let k=0;k<=24;k++){
        const a=point(mix(h,w,k/24))
        const b=add(u,v,Math.min(dist(u,end),Math.max(0,dot(v,sub(a,u)))))
        gap=Math.min(gap,len(sub(a,b))-r-4.7)
      }
      reports.push({kind,gap,port:s,lead:i})
    }
  }
 }
 return reports.sort((a,b)=>a.gap-b.gap)
}
// Closest points on the two straight, crossed working leads. Check the
// interior and all four endpoint projections, including nearly parallel cases.
export function separation(contacts){
 const clamp=x=>Math.max(0,Math.min(x,1))
 const lines=both.map(s=>circuit(null,s,contacts[s]).segments[1])
 let gap=Infinity
 for(const i of [0,2])for(const j of [0,2]){
   const p=lines[0][i],q=lines[1][j],a=sub(lines[0][i+1],p),b=sub(lines[1][j+1],q)
   const d=sub(p,q),u=dot(a,a),v=dot(b,b),w=dot(a,b),f=dot(a,d),g=dot(b,d)
   const den=u*v-w*w
   const check=(s,t)=>{gap=Math.min(gap,dist(add(p,a,clamp(s)),add(q,b,clamp(t))))}
   if(den>1e-8)check((w*g-v*f)/den,(u*g-w*f)/den)
   for(const e of [0,1]){check(e,(g+w*e)/v);check((w*e-f)/u,e)}
 }
 return gap
}

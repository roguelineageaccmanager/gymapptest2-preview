// Secondary rig for the guide's explicit assisted exercises. World-space palm targets.
// Rotate the helper by yaw about +Z. Positive 90 degrees faces negative X.
import {Model,add,sub,Z} from '../renderer/geometry.mjs'
import {avatar,both,checkBody,moveMeshes,eye,rest} from './athlete.mjs'
import {open,reach} from './agent3-flexarms.mjs'
export function partner(m,b,targets,{yaw=0,pivot=b.hip,poles=null,head=0,t=0,hands=true}={}){
 const q=new Model()
 const world=p=>add(pivot,eye(sub(p,pivot),Z,yaw))
 const local=p=>add(pivot,eye(sub(p,pivot),Z,-yaw))
 const arms=both.map((s,i)=>targets[i]?reach(b,s,local(targets[i]),poles?.[i]?local(poles[i]):add(b.S(s),[s*224,35,-363]),[1,0,0],1):rest(b,s))
 avatar(q,b,arms,t,{head})
 if(hands)open(q,arms)
 checkBody(q)
 moveMeshes(q,world)
 for(const o of q.meshes){
   if(o.tone===255)o.tone=192
   if(o.tag==='finger')o.tag='partner-finger'
 }
 m.meshes.push(...q.meshes)
 m.lines.push(...q.lines)
 m.audit??={}
 m.audit.partner={hands:arms.map(a=>world(a.hand)),elbows:arms.map(a=>world(a.elbow)),feet:b.legs.map(l=>world(l.sole)),maxFlex:Math.max(...arms.map(a=>a.flex)),maxKnee:Math.max(...b.legs.map(l=>l.flex))}
 return q
}

// Stack the working arm above the glenohumeral joint while the pelvis
// shifts toward the loaded side. The advanced version folds the free arm
// behind the lumbar spine. The double version lowers a second casting.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mix,dot} from '../renderer/geometry.mjs'
import {stance,reachTo,both,sin,swing,arc,eye,rotate,blend,moveMeshes} from './athlete.mjs'
import {registry,rack,wrapped,finish,turn,clamp,bell,foot} from './agent2-kbrig.mjs'
export const entries=registry([
 ['advanced kettlebell windmill',{behind:true},37,13],
 ['bent press',{press:true},158,15],
 ['double kettlebell windmill',{double:true},149,11],
 ['kettlebell windmill',{},-139,11]
])
export function scene({cfg:c},t){
 const m=new Model()
 const low=c.double?817:c.behind?806:730
 const lean=(c.double?25:16)*t
 const b=stance({hip:[171*t,-132*t,908+(low-908)*t],lean,
    foot:s=>({sole:[s*302,0,0],toe:[s<0?-.71:-.47,.71,0],kneePole:[s*357-244,402,514]})})
 let a
 if(c.behind)a=reachTo(b,-1,add(b.hip,rotate([-43,-171,179],lean)),rotate(Z,lean),1,
   add(b.S(-1),[-246,-354,-372]),23)
 turn(b,-(c.double?57:75)*t)
 if(c.behind){
   const relocate=q=>sub(b.transform(add(b.hip,q)),b.hip)
   for(const key of ['S','elbow','wrist','hand'])a[key]=b.transform(a[key])
   for(const key of ['direction','rail'])a[key]=relocate(a[key])
 }else if(c.double){
   const S=b.S(-1)
   const h=add(S,[-193+196*t,119+4*t,-602-44*t])
   h[2]=Math.max(h[2],foot)
   a=reachTo(b,-1,h,X,1,add(S,[-78,-459,-210]),28)
   bell(m,h,X,[0,0,-1])
 }else {
   a=swing(b,-1,arc(17-2*t,-28),arc(12+2*t,-23),Y,1)
   if(t===1)assert(a.hand[2]>=28&&a.hand[2]<80,'Floor reach '+a.hand[2])
 }
 const loaded=rack(b,1,c.press?t:1)
 wrapped(m,loaded)
 finish(m,b,[a,loaded],t,c.double?both:[1],-6*t)
 // Turn the head toward the high bell around the inclined cervical axis.
 const axis=sub(b.transform(add(b.hip,rotate(Z,lean))),b.hip)
 const pivot=add(b.hip,axis,608)
 moveMeshes(m,p=>{
   const d=sub(p,pivot),q=clamp(dot(d,axis)/72)
   return add(pivot,eye(d,axis,-62*t*q*q*(3-2*q)))
 },['body'])
 return m
}

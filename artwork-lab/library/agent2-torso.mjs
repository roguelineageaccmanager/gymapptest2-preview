import {add,sub,Z,Y,mul,unit} from '../renderer/geometry.mjs'
import {eye,rotate,moveMeshes} from './athlete.mjs'
// Rotate the shoulder landmarks before arm IK and apply the same rigid
// transformation to the rib cage, blending out below the waist.
export function turnBody(b,degrees,axis=rotate(Z,b.lean)){
 const S=b.S
 b.transform=p=>add(b.hip,eye(sub(p,b.hip),axis,degrees))
 b.S=s=>b.transform(S(s))
 b.finish=m=>{
   moveMeshes(m,p=>{
     const h=Math.max(0,Math.min(1,(p[2]-b.hip[2]-50)/246))
     return add(b.hip,eye(sub(p,b.hip),axis,degrees*h*h*(3-2*h)))
   },['body'])
   return m
 }
 return b
}

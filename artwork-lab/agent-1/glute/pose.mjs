import {Model,add,sub,X,Y,Z,mul,dot,rad} from '../../renderer/geometry.mjs'
import {stance,reachTo,both,rotate,avatar} from '../../library/athlete.mjs'
import {tilt} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
export const lean=64,axis=tilt(90-lean),up=tilt(180-lean),hip=[0,0,928],pivot=[-356,33,1390]
export function rig(t){
 const a=40*t
 const pt=p=>add(pivot,rotate(sub(p,pivot),a))
 const toe=tilt(-66-a),normal=tilt(24-a),sole=pt([122,-345,361]),center=add(add(sole,toe,60),X,-3)
 const body=stance({hip,lean,foot:s=>s<0?{sole:[-129,-451,501],toe:tilt(-88),normal:tilt(2),kneePole:[-146,400,221]}:{sole,toe,normal,kneePole:[147,223,231]}})
 const arms=both.map(s=>reachTo(body,s,[s*228,889,1033],tilt(120),-s,[s*276,529,810],19))
 const m=new Model()
 avatar(m,body,arms,t,{head:-18})
 shoes(m,m.pose)
 return {a,pt,center,normal,rising:mul(toe,-1),body,arms,m}
}
export const offset=p=>dot(sub(p,hip),up)
export const along=p=>dot(sub(p,hip),axis)



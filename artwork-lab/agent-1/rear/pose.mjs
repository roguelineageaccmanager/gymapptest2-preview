import {Model,add,sub,X,Y,Z,mul,dot,rad} from '../../renderer/geometry.mjs'
import {stance,reachTo,both,rotate,avatar} from '../../library/athlete.mjs'
import {tilt} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
export const axis=tilt(18),up=tilt(108),hip=[0,0,939],pivot=[-356,-17,1597]
export function rig(t){
 const a=29*t
 const pt=p=>add(pivot,rotate(sub(p,pivot),a))
 const toe=tilt(-72-a),normal=tilt(18-a),sole=pt([122,-403,454]),center=add(add(sole,toe,60),X,-112)
 const body=stance({hip,lean:72,foot:s=>s<0?{sole:[-136,-21,0],toe:Y,kneePole:[-146,400,566]}:{sole,toe,normal,kneePole:[147,223,231]}})
 const arms=both.map(s=>reachTo(body,s,[s*130,898,1371],X,1,[s*312,804,747],19))
 const m=new Model()
 avatar(m,body,arms,t,{head:-18})
 shoes(m,m.pose)
 return {a,pt,center,normal,rising:mul(toe,-1),body,arms,m}
}
export const offset=p=>dot(sub(p,hip),up)
export const along=p=>dot(sub(p,hip),axis)



import {Model,add,X,Z} from '../../renderer/geometry.mjs'
import {stance,avatar,both,rotate,sin,cos,reachTo} from '../../library/athlete.mjs'
import {olympicBar} from './bar.mjs'
export const references=['https://www.strengthlog.com/squat/','https://www.technogym.com/en-INT/product/professional-bar-2200mm_BA10.html']
export const assumptions=['Standing after unracking, bar on the upper back. Illustrated midfoot and grip spacing are for this figure only.','Bar centre stays over the same point on the base of support. Hip descends below knee level. No rack forms part of the repetition.']
export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export function pose(t){
 // Keep the bar fixed to the upper back and solve hip position under a vertical bar path.
 const lean=11.8+23*(1.40*t-.4*t*t), contact=rotate([0,-110.1,565],lean)
 const x=194,turn=17, hip=[0,37-contact[1],935-520*(.30*t+.70*t*t)]
 const b=stance({hip,lean,foot:s=>({sole:[s*x,0,0],toe:[s*sin(turn),cos(turn),0],normal:Z,kneePole:[s*(x+87),421,558]})})
 const bar=add(hip,contact)
 const arms=both.map(s=>reachTo(b,s,add(bar,X,s*399),X,1,add(b.S(s),rotate([s*343,-210,-440],lean)),23))
 return {b,arms,bar}
}
export const detail={yaw:28,elevation:61,roll:0,groups:['arm','hand','bar'],center:add(pose(0).arms[0].hand,[0,0,-24]),size:246,t:0}
export function scene(t){
 const {b,arms,bar}=pose(t)
 const m=avatar(new Model(),b,arms,t,{head:-.73*b.lean})
 olympicBar(m,bar)
 m.bar=bar
 return m
}

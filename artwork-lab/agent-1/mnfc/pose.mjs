import {X,Y,Z,rad,add,sub,mul,cross,unit,mix} from '../../renderer/geometry.mjs'
import {solveSeated} from '../../character/articulated.mjs'
import {lever} from '../../studies/mnfc/scene.mjs'
export const sides=[-1,1]
export const seat=448,hip=[0,5,seat+103]
function shoulder(s,t){
 const pivot=[s*295,-627,1129],angle=52*rad*t
 const map=([x,y,z])=>add(pivot,[s*x-pivot[0],(y-pivot[1])*Math.cos(angle)-(z-pivot[2])*Math.sin(angle),(z-pivot[2])*Math.cos(angle)+(y-pivot[1])*Math.sin(angle)])
 const inside=map([246,96,1180]),outside=map([442,77,1056])
 const hand=mix(inside,outside,.50)
 return {s,pivot,map,angle,inside,outside,hand,rail:unit(mul(sub(outside,inside),s)),palm:1,pole:[s*450,245,700],wristLimit:22}
}
export function assembly(v,t){
 const high=v==='shoulder',single=v==='one',time=[single?0:t,t]
 const hands=sides.map((s,i)=>high?shoulder(s,time[i]):lever(s,time[i]))
 const feet=sides.map(s=>({sole:[s*214,485,0],toe:unit([s*.14,1,0]),normal:Z}))
 const lean=high?-22:-15
 const up=[0,Math.sin(lean*rad),Math.cos(lean*rad)],front=cross(up,X)
 const reach=time.map(x=>high?8+20*x:5+29*x),drop=time.map(x=>high?12-35*x:16-8*x)
 const opts={hands,hip,lean,feet,reach,drop,t}
 return {hands,pose:solveSeated(opts),lean,up,front,high,single}
}

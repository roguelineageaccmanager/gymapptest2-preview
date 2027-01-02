import {add,rad} from '../../renderer/geometry.mjs'
import {solveSeated} from '../../character/articulated.mjs'
export const sides=[-1,1]
export const fore=a=>[0,Math.cos(a),Math.sin(a)]
export const up=a=>[0,-Math.sin(a),Math.cos(a)]
const rotate=(p,a)=>(y,z)=>add(add(p,fore(a),y),up(a),z)

function motionArm(s,xr,d){
  const bearing=xr?[s*342,126,216]:[s*345,1018,507]
  const angle=(xr?.172:.236)*d,P=rotate(bearing,angle)
  const hand=xr?P(192,892):P(-608,507)
  const rail=up(angle-(xr?.28:.34))
  return {bearing,P,hand,rail}
}

export function motion(name,t){
  const xr=name==='xride',hip=[0,0,xr?747:651],lean=xr?-14:-9
  const parts=sides.map(s=>{
    const a=Math.PI*t+rad*66+(s<0?Math.PI:0)
    const d=xr?Math.sin(a):s*Math.cos(t*Math.PI)
    const u=xr?Math.cos(a):0
    const center=xr?[s*128,730+154*d+21*u,531-66*d+49*u]
      :[s*121,760+96*d,354-42*d]
    const b=(xr?39+12*d:45)*rad
    const toe=fore(b),normal=up(b)
    return {s,d,center,normal,toe,...motionArm(s,xr,d)}
  })
  const feet=parts.map(g=>({sole:add(g.center,g.toe,-68),normal:g.normal,toe:g.toe}))
  const hands=parts.map(g=>({hand:g.hand,palm:-g.s,rail:g.rail,pole:add(hip,[g.s*436,-226,49]),wristLimit:21}))
  const p=solveSeated({hip,lean,reach:xr?24:16,drop:16,hands,feet,t})
  p.ties=[]
  return {xr,parts,p}
}

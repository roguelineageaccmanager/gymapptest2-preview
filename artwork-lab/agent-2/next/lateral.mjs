// Standing two-arm raise. World +Y is the direction the athlete faces.
import {Model,add,mul,unit} from '../../renderer/geometry.mjs'
import {stance,avatar,swing,both,arc,cos,sin,blend} from '../../library/athlete.mjs'
import {dumbbell} from './weights.mjs'
export const references=['https://www.strengthlog.com/dumbbell-lateral-raise/']
export const assumptions=['A slight forward sweep keeps the elbow soft as both upper arms rise to shoulder height. The torso stays upright and both palms start facing in. No bodyweight shift or shrug is implied.']
export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export function pose(t){
  const b=stance({x:148,turn:9,drop:-8*t})
  const arms=both.map(s=>{
    const az=88, a=blend(13,90,t)
    const U=arc(a,s*az)
    const tangent=[-s*cos(az),sin(az),0]
    const F=unit(add(mul(arc(a-4,s*az),cos(10)),tangent,sin(10)))
    return swing(b,s,U,F,tangent,-s,-s*11*t)
  })
  return {b,arms}
}
export function scene(t){
  const {b,arms}=pose(t),m=new Model()
  avatar(m,b,arms,t)
  for(const a of arms)dumbbell(m,a,'light')
  return m
}
const hand=pose(1).arms[1]
export const detail={yaw:28,elevation:61,roll:0,center:add(hand.hand,hand.direction,-22),size:348,groups:['arm','hand','bar'],t:1}

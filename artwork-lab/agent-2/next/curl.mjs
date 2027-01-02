// Underhand throughout. The rotating version has its own exercise ID.
import {Model,add,mul,Y} from '../../renderer/geometry.mjs'
import {stance,avatar,swing,both,arc,cos,sin,blend} from '../../library/athlete.mjs'
import {dumbbell} from './weights.mjs'
export const references=['https://www.strengthlog.com/dumbbell-curl/']
export const assumptions=['The guide for Dumbbell Curl omits explicit instructions. Its shared Dumbbell Bicep Curl source shows a continuous underhand grip. Keep Supinating Dumbbell Curl distinct. Both forearms move in synchrony.']
export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export function pose(t){
  const b=stance({x:143,turn:8})
  const arms=both.map(s=>{
    const angle=blend(15,137,t)
    const lean=13.8, U=arc(lean,s*90)
    const F=add(mul(U,cos(angle)),Y,sin(angle))
    const hinge=[cos(lean),0,s*sin(lean)]
    return swing(b,s,U,F,hinge,-1)
  })
  return {b,arms}
}
export function scene(t){
  const {b,arms}=pose(t),m=new Model()
  avatar(m,b,arms,t)
  for(const a of arms)dumbbell(m,a,'regular')
  return m
}
const hand=pose(1).arms[0]
export const detail={yaw:28,elevation:61,roll:0,center:add(hand.hand,hand.direction,-14),size:388,groups:['arm','hand','bar'],t:1}

// Constant neutral grip, thumb leads.
import {Model,add,mul,Y} from '../../renderer/geometry.mjs'
import {stance,avatar,swing,both,arc,cos,sin,eye,blend} from '../../library/athlete.mjs'
import {dumbbell} from './weights.mjs'
export const references=['https://www.strengthlog.com/hammer-curl/']
export const assumptions=['Neutral palms remain opposed and the elbows stay in place. Both forearms move in synchrony.']
export const full={yaw:65,elevation:32,roll:0,pad:1.068}
export function pose(t){
  const b=stance({x:143,turn:8})
  const arms=both.map(s=>{
    const angle=blend(12,128,t)
    const lean=11, U=arc(lean,s*90)
    const F=add(mul(U,cos(angle)),Y,sin(angle))
    const hinge=[cos(lean),0,s*sin(lean)]
    const rail=eye(hinge,F,-s*90)
    return swing(b,s,U,F,rail,-1)
  })
  return {b,arms}
}
export function scene(t){
  const {b,arms}=pose(t),m=new Model()
  avatar(m,b,arms,t)
  for(const a of arms)dumbbell(m,a,'regular')
  return m
}
const hand=pose(0).arms[1]
export const detail={yaw:28,elevation:61,roll:0,center:add(hand.hand,hand.direction,-14),size:340,groups:['arm','hand','bar'],t:0}

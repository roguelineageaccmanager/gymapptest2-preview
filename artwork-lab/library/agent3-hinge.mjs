// The assigned pair uses a straight barbell. The guide supplies no written steps.
import assert from 'node:assert/strict'
import {Model,add,X} from '../renderer/geometry.mjs'
import {both,arc,sin,dist,reachTo,blend} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {bar,checkIron} from './iron.mjs'
import {batch,finish,torso,close,footIK,xyz,wrap} from './agent3-contact.mjs'

export const entries=batch([
 ['single leg romanian deadlift','hinge',-124,13,'Keep one foot planted and both hands on the bar. Hinge at the hip as the free leg extends behind you.']
])

export function scene(e,t){
 const m=new Model()
 const hip=[0,blend(-23,-236,t),940-76*t*t]
 const b=torso(hip,blend(2,86,t))
 // The front foot stays under the loaded side. Let the other heel travel
 // backwards, then straighten the trailing leg as it approaches level.
 const planted=footIK(b,-1,[-32,0,0],0,[-61,440,540],-3)
 const free=freeLeg(add(hip,X,94),1,arc(blend(-17,-86,t)),arc(blend(-33,-94,t)),blend(-14,-91,t))
 b.legs=[planted,free]
 const shoulder=b.S(1)
 const grip=252
 const barY=155+8*sin(180*t)
 const barZ=shoulder[2]-Math.sqrt(654**2-(grip-197)**2-(barY-shoulder[1])**2)
 const axis=[0,barY,barZ]
 const arms=both.map(s=>reachTo(b,s,add(axis,X,s*grip),X,1,add(b.S(s),[s*155,-390,-95])))
 wrap(m,b,arms,t,-9*t)
 const centre=bar(m,arms,{half:1085,radius:158})
 close(dist(centre,axis))
 checkIron(m)
 const clearance=Math.min(...xyz(m,['shorts','leg','shin']).map(([,y,z])=>Math.hypot(barY-y,barZ-z)))-15
 const shoe=xyz(m,['shin']).filter(p=>p[0]>48)
 const soleGap=Math.min(...shoe.map(p=>p[2]))
 close(planted.sole[2])
 assert.ok(soleGap>5,'free shoe height '+soleGap)
 assert.ok(clearance>5,'bar to leg '+clearance)
 assert.ok(barZ>180)
 return finish(m,{stanceFoot:planted.sole,freeFootClearance:soleGap,barCentre:centre,barClearance:clearance,gripSpacing:2*grip})
}

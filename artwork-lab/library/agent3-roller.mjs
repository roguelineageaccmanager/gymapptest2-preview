import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {batch,finish,torso,close,footIK,xyz,frame,wrap,flat,webbing} from './agent3-contact.mjs'

export const entries=batch([
 ['ab wheel rollout','roller',111,15,'Knees stay on the mat. Both hands hold the axle as the wheel rolls forward and the hips extend.']
])
export function scene(e,t){
 const m=new Model(),angle=76*t,lean=65+12*t
 const b=torso(add([0,0,60],rotate(Z,angle),434),lean)
 b.legs=both.map(s=>freeLeg(add(b.hip,X,s*94),s,forward(-90-angle),forward(180),-150.865))
 const R=112,g=133,S=b.S(1)
 const y=S[1]+Math.sqrt(652**2-(S[2]-R)**2-(197-g)**2)
 const hub=[0,y,R]
 const arms=both.map(s=>reachTo(b,s,add(hub,X,g*s),X,1,add(b.S(s),[s*155,-390,-470])))
 wrap(m,b,arms,t,-10)
 m.group='support'
 m.rod(add(hub,X,-207),add(hub,X,207),15,140)
 m.rod(add(hub,X,-42),add(hub,X,42),R,76)
 for(const s of both){
   const at=x=>add(hub,X,x*s)
   m.rod(at(39),at(46),91,162)
   m.rod(at(46),at(48),69,103)
   m.rod(at(48),at(62),32,174)
   m.rod(at(67),at(201),16.5,73)
   m.rod(at(201),at(209),21,91)
   const i=(1+s)/2
   close(dist(b.legs[i].knee,[s*94,0,60]))
   close(dist(arms[i].hand,at(g)))
 }
 close(Math.min(...xyz(m,['support']).map(p=>p[2])),0,.01)
 m.group='base'
 m.block([0,540,-6],[723,2420,12],210,5,.25)
 const kneeGap=Math.min(...xyz(m,['leg','shin']).filter(p=>Math.abs(p[1])<70).map(p=>p[2]))
 assert.ok(Math.abs(kneeGap)<4,'knee '+kneeGap)
 return finish(m,{hub,radius:R,wheelGround:[0,y,0],kneeGap})
}

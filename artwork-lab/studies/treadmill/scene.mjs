import { Model } from '../../renderer/geometry.mjs'
import bindings from './bindings.json' with {type:'json'}
import {setup, station} from './belt.mjs'
import {pose} from './stride.mjs'
import {runner} from './runner.mjs'

export const variants=bindings.map(v=>v.variant)
export const hasDetail=false
export const views={full:{yaw:74,elevation:12,roll:3.4118,pad:1.074}}
export function scene(variant,t){
  if(!variants.includes(variant))throw Error('Unknown treadmill variant')
  const b=setup(variant), p=pose(b,t), m=new Model()
  station(m,b)
  runner(m,p)
  m.audit={machine:b.code,profile:b.curved?'curved':Math.round(1000*b.grade)/10+'%',contact:b.push?'both push bars':b.harness?'waist belt and two anchors':'free arm swing'}
  return m
}
import { verify } from './validate.mjs'
export function validate(){return verify(variants,scene)}

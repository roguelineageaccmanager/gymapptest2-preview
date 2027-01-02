import assert from 'node:assert/strict'
import {seated,prone} from './curls.mjs'
import {calves} from './calves.mjs'
import {stack} from './stack.mjs'
import {sleds} from './sleds.mjs'
import {moveMeshes,checkBody} from '../../library/athlete.mjs'
const records=[
 ['selectorized squat',stack,'selector',true],
 ['lying machine squat',sleds,'horizontal',true],
 ['v squat machine',sleds,'v',true],
 ...[['plate loaded lying leg curl',prone,true],['plate loaded seated leg curl',seated,true],['plate loaded standing calf raise',calves,false]]
   .flatMap(([name,station,open])=>[[name,station,'bilateral',open],['single leg '+name,station,'single',open]])
]
const get=new Map(records.map(row=>[row[0].replaceAll(' ','-'),row]))
export const variants=Array.from(get.keys())
export const idByVariant=Object.fromEntries([...get].map(([key,row])=>[key,row[0]]))
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','arm','hand','bar','grip','roller','shin','leg','shorts']}}
export const detailTime=()=>.68
const turn=([x,y,z])=>[-x,-y,z]
const placed=(part,keys)=>({...part,...Object.fromEntries(keys.map(k=>[k,turn(part[k])]))})
export function scene(v,t){
 const [id,station,variant,open]=get.get(v)
 const m=station.scene(variant,t)
 if(open){
  moveMeshes(m,turn)
  const p=m.pose
  p.hip=turn(p.hip)
  p.arms=p.arms.map(a=>placed(a,['S','elbow','wrist','hand','direction','rail']))
  p.legs=p.legs.map(l=>placed(l,['hip','knee','ankle','heel','sole','tip','normal','toe']))
 }
 for(const mesh of m.meshes)if(mesh.tag==='grip')mesh.group='grip'
 m.audit={exercise_id:id,stationSpace:true,turnDeg:open?180:0,...m.audit}
 return m
}
export function validate(){
 const checks={stack:stack.validate(),sleds:sleds.validate(),seated:seated.validate(),prone:prone.validate(),calves:calves.validate()}
 for(const key of variants){
  const [,station]=get.get(key)
  let prev
  for(let i=0;i<=8;i++){
   const m=scene(key,i/8),a=m.audit
   checkBody(m)
   const h=a.plateCenter?.[2]??a.plateCenters?.[0][2]??a.loadRise
   if(i)assert((station===sleds?-1:1)*(h-prev)>0,'Reversed load '+key)
   prev=h
  }
 }
 return checks
}

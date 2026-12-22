import {Model,add,sub,X,Y,Z,rad,unit} from '../../renderer/geometry.mjs'
import {leg} from '../../character/figure.mjs'
import {solveArm} from '../../character/articulated.mjs'

export const sides=[-1,1]
export const bearing=[0,651,826],length=673
export const barCenter=s=>[s*302,68,2272]
export function rail(type,s){
  if(type==='neutral')return {s,hand:[s*172,151,2411],rail:Y,palm:s,span:74}
  if(type==='overhand'){
    const rail=unit([1,0,-.224*s])
    return {s,hand:add(barCenter(s),rail,145*s),rail,palm:1,span:101}
  }
  return {s,hand:[s*321,-118,1375],rail:Y,palm:-s,span:128}
}

function stance(s,advance=0){
  const knee=[s*121,53,0],hip=add(knee,[-27*s,advance-53,Math.sqrt(434**2-27**2-(advance-53)**2)])
  const ankle=add(knee,[s*12,-Math.sqrt(435**2-12**2-37**2),37])
  const a=63*rad,toe=[0,-Math.cos(a),-Math.sin(a)],normal=[0,Math.sin(a),-Math.cos(a)]
  const sole=add(ankle,normal,-76)
  return {s,hip,knee,ankle,sole,toe,normal,heel:add(sole,toe,-69),tip:add(sole,toe,205)}
}
const m=new Model()
leg(m,stance(1))
const kneeHeight=-Math.min(...m.meshes.filter(o=>o.group==='leg'||o.group==='shin').flatMap(o=>o.verts.filter(v=>v[1]>-162).map(v=>v[2])))

function kneel(origin,advance){
  return sides.map(s=>{
    const g=stance(s,advance)
    const v={...g}
    for(const key of ['hip','knee','ankle','sole','heel','tip'])v[key]=add(g[key],origin)
    return v
  })
}
export function motion(name,t){
  const neutral=name==='neutral',pull=neutral||name==='overhand',triceps=name==='triceps'
  const contacts=sides.map(s=>rail(name,s))
  const lean=pull?-3-9*t:triceps?1+5*t:8+10*t
  const reach=pull?23-33*t:triceps?9:26
  const drop=pull?-10+32*t:triceps?12:19
  const level=pull?(neutral?738:598)+(neutral?547:529)*t:(triceps?975:962)-(triceps?263:248)*t
  const axleZ=level-137
  const axle=[0,bearing[1]-Math.sqrt(length**2-(axleZ-bearing[2])**2),axleZ]
  const pad=add(axle,Z,137)
  const origin=add(pad,Z,kneeHeight)
  const legs=kneel(origin,pull?0:(triceps?96:-82)*t),hip=add(legs[0].hip,X,94)
  const shoulders=add(hip,[0,548*Math.sin(lean*rad)+reach,548*Math.cos(lean*rad)-drop])
  const arms=contacts.map(c=>{
    const {s}=c,S=add(shoulders,X,s*197)
    const pole=add(hip,pull?[s*(neutral?237:636),neutral?220:-359,270]:[s*(triceps?342:615),-381,233])
    return solveArm(S,s,{...c,pole,wristLimit:22})
  })
  return {name,pull,pad,axle,contacts,p:{hip,lean,reach,drop,t,legs,arms,ties:[]},lever:sub(axle,bearing)}
}

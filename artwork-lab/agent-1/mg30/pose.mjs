import {X,Y,Z,rad,add,sub,dot,mul,cross,unit,mix,len,ortho} from '../../renderer/geometry.mjs'
import {solveSeated,solveArm} from '../../character/articulated.mjs'
import assert from 'node:assert/strict'
const tilt=a=>[0,Math.cos(a*rad),Math.sin(a*rad)]
const sides=[-1,1]
export const seatZ=625, lean=14, hip=[0,24,seatZ+103]
export const back=[0,300,1144],padN=tilt(-lean),padU=tilt(90-lean)
export const support=[[0,522,812],[0,606,1002]],brace={hand:mix(...support,.51),rail:unit(sub(support[1],support[0])),palm:1,pole:[-386,106,800]}
export const footDeck=[0,580,266],deckU=tilt(18.5),deckN=tilt(108.5)
const grips={neutral:[[113,880,1085],[45,1016,1231]],overhand:[[154,977,1137],[376,990,1151]]}
function lever(s,a,key) {
 const axis=unit([1,.194*s,0]),pivot=[s*328,634,550]
 const rotate=p=>add(add(mul(p,Math.cos(a)),cross(axis,p),Math.sin(a)),axis,dot(p,axis)*(1-Math.cos(a)))
 const point=(x,y,z)=>add(pivot,rotate(sub([s*x,y,z],pivot)))
 const bar=Object.fromEntries(Object.entries(grips).map(([v,p])=>[v,p.map(pt=>point(...pt))]))
 const rail=unit(sub(bar[key][1],bar[key][0])),hand=mix(...bar[key],key==='neutral'?.34:.58)
 const contact={hand,rail,palm:key==='neutral'?-s:1,wristLimit:key==='neutral'?38:17,pole:key==='neutral'?[s*590,-115,875]:[s*578,-130,1050]}
 const load=point(323,1003,285),horn=rotate(unit([s,.24,.08]))
 return {point,pivot,axis,a,rotate,s,contact,bar,load,horn}
}
export function assembly(key,t){
 const a=key==='neutral'?11.3+41*t:16+38*t
 const arms=[lever(-1,0,key),lever(1,a*rad,key)]
 const feet=sides.map(s=>({sole:add(add(footDeck,X,s*157),deckU,-39),normal:deckN,toe:deckU,kneePole:[s*199,476,840]}))
 const pose=solveSeated({hip,lean,reach:[25,20-46*t],drop:[10,13],hands:[brace,arms[1].contact],feet,t})
 if(key==='neutral')pose.arms[1]=diagonalGrip(pose.arms[1],arms[1].contact)
 return {arms,pose}
}
function diagonalGrip(arm,contact){
  const rail=contact.rail
  const phi=Math.sign(dot(sub(arm.hand,arm.elbow),rail))*Math.max(0,Math.min(18,arm.bend-13))*rad
  if(!phi)return arm
  let solution=arm
  for(let i=0;i<5;i++){
    const radial=ortho(sub(arm.hand,solution.elbow),rail)
    const virtual=add(mul(rail,Math.cos(phi)),radial,-Math.sin(phi))
    solution=solveArm(arm.S,arm.s,{...contact,rail:virtual,wristLimit:19})
  }
  return {...solution,trueRail:rail,palmSkew:phi/rad}
}
export function fitWrap(m,pose){
  for(const arm of pose.arms){
    if (!arm.trueRail)continue
    const {rail,direction,hand,trueRail}=arm
    const dir=ortho(direction,trueRail)
    const corrections=(p)=>{
      const v=sub(p,hand)
      const u=dot(v,rail),w=dot(v,direction)
      const amount=Math.max(0,Math.min(1,(w+64)/44))
      return add(add(p,sub(trueRail,rail),u*amount),sub(dir,direction),w*amount)
    }
    // The central brace crosses x=0. Only transform the working hand.
    for (const key of ['meshes','lines']) {
      const handParts=m[key].filter(o=>o.group==='hand')
      assert.equal(handParts.length%2,0)
      const pts=key==='meshes'?'verts':'path'
      for (const o of handParts.slice(handParts.length/2))o[pts]=o[pts].map(corrections)
    }
    arm.rail=trueRail
  }
}



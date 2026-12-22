import {add,sub,len,rad,X,Z} from '../../renderer/geometry.mjs'
import {solveSeated} from '../../character/articulated.mjs'
export const sides=[-1,1]
export const fore=a=>[0,Math.cos(a),Math.sin(a)]
export const up=a=>[0,-Math.sin(a),Math.cos(a)]
export const rotate=(p,a)=>(y,z)=>add(add(p,fore(a),y),up(a),z)
export const ladder=fore(40*rad)
export const rung=i=>add([0,-246,184],ladder,i*266)
export const track=z=>[0,218+.268*(z-330),z]
export const arcPivot=[0,-161,1081]
const specs={
 arc:[1082,-74,9],lateralx:[1058,-37,11],jlx:[1198,-77,61],tsa:[1046,-129,14],rope:[920,-28,7]
}
function link(name,s,d,t){
  const grip=(hand,rail)=>({hand,rail,palm:rail===X?1:-s})
  switch(name){
    case 'arc':{
      const pivot=add(arcPivot,X,s*269),A=rotate(pivot,.27+.352*d)
      const eye=A(0,-919),center=add(eye,[-s*142,0,45])
      const bearing=[s*294,602,914],P=rotate(bearing,-.296*d)
      const drive=[s*294,903,563],pin=add(eye,X,s*25)
      const delta=sub(drive,pin),D=len(delta)
      const theta=Math.atan2(delta[2],delta[1])-Math.acos((D*D+850**2-381**2)/(2*D*850))
      const joint=add(pin,fore(theta),850)
      return {pivot,eye,drive,pin,joint,center,bearing,P,...grip(P(-165,495),up(-.296*d-.13)),pitch:(10*d-9)*rad}
    }
    case 'lateralx':{
      const center=[s*(235+109*d),51+50*d,283-87*d]
      const bearing=[s*324,586,674],P=rotate(bearing,.198*d)
      return {center,bearing,P,...grip(P(-149,716),up(.198*d-.25)),pitch:(-17+6*d)*rad}
    }
    case 'tsa':{
      const slide=track(349+148*d),bar=track(1717-148*d)
      return {slide,bar,center:add(slide,[s*192,-108,0]),...grip(add(bar,[s*220,-95,0]),X),pitch:0}
    }
    case 'jlx':{
      const lift=Math.sin(t*Math.PI)
      const r=add(rung(1.5+.5*d),Z,s<0?89*lift:0),h=add(rung(5.5-.5*d),Z,s>0?96*lift:0)
      const pitch=(-20-5*d)*rad
      const center=add(add(add(r,X,s*112),up(pitch),25.4),fore(pitch),-52)
      return {r,h,center,...grip(add(h,X,s*156),X),pitch}
    }
    case 'rope':{
      const travel=s>0?Math.sin(t*Math.PI):0
      const center=[s*152,64+s*73,0]
      return {center,...grip([s*171*travel,449-55*travel,1456-263*d],Z),pitch:0,travel}
    }
    default:throw Error('invalid station')
  }
}
export function motion(name,t){
  const [height,y,lean]=specs[name],f=Math.cos(t*Math.PI)
  const hip=[name==='lateralx'?f*64:0,y,height]
  const parts=sides.map(s=>({s,...link(name,s,s*f,t)}))
  const hands=parts.map(({s,rail,hand,palm})=>({hand,palm,rail,pole:add(hip,[s*(name==='rope'?480:342),-151,39]),wristLimit:22}))
  const feet=parts.map(({center,pitch,s})=>{
    const toe=fore(pitch),normal=up(pitch)
    return {sole:add(center,toe,-68),normal,toe,kneePole:add(hip,[s*(name==='lateralx'?237:121),430,525])}
  })
  const p=solveSeated({hip,lean,reach:21,drop:15,hands,feet,t})
  p.ties=[]
  return {parts,p,name}
}

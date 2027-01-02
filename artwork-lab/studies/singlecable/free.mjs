import { X,Y,Model,add,sub,len,dot,unit,ortho,rad,spline } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'

const angle=(a,b)=>Math.acos(dot(unit(a),unit(b)))/rad

export function idle(S) {
  const wrist=[-216,8,925]
  const D=sub(wrist,S),reach=len(D),axis=unit(D)
  const d=(upper**2-fore**2+reach**2)/(2*reach)
  const elbow=add(add(S,axis,d),ortho(sub([-283,-149,1145],S),axis),Math.sqrt(upper**2-d**2))
  const direction=unit([0,.31,-1]),hand=add(wrist,direction,handLength)
  return {s:-1,S,wrist,elbow,hand,direction,rail:Y,palm:1,rest:true,
    flex:angle(sub(elbow,S),sub(wrist,elbow)),bend:angle(sub(wrist,elbow),direction)}
}
export function drawIdle(m,a) {
  const layer=new Model()
  arm(layer,a)
  m.meshes.push(...layer.meshes.filter(o=>o.group!=='hand'))
  m.lines.push(...layer.lines.filter(o=>o.group!=='hand'))
  m.group='hand'
  m.skin(spline([[-217,4,937,24,17],[-216,8,925,27,22],[-216,16,899,34,21],
    [-218,24,878,40,18],[-218,30,850,42,16],[-219,31,837,36,13]]),Y,X,255,.82,32)
  for(const [j,end] of [771,757,754,763].entries()) {
    const y=20.8*(j-1.5)+31
    const finger=[[-218,844,10.8],[-218,821,10.4],[-215,798,10],[-209,end+15,9],
      [-205,end+5,8],[-201,end,6],[-199,end-1,2]]
    m.tube(spline(finger.map(([x,z,r])=>[x,y+(844-z)*.095,z,r])),10,255,Y,.88,16,'finger')
    if(j<3)m.line([[-228,y+10,846],[-226,y+12,817],[-222,y+15,786],[-213,y+17,end+10]],3,27,4)
  }
  m.tube(spline([[-211,37,899,14],[-207,59,878,14],[-204,75,857,12],[-201,85,837,11],[-198,87,824,8],[-197,86,821,3]]),
    12,255,X,.96,20,'finger')
  m.line([[-224,34,891],[-221,55,876],[-219,66,853],[-210,76,834]],4,22,6)
}

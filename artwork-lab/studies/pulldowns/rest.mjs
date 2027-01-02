import { X, Z, Model, unit, ortho, len, sub, add, spline, dot, rad } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { upper, fore, handLength } from '../../poses/pulldown.mjs'
import { padHeight } from '../../machines/mnlc.mjs'

const angle=(a,b)=>Math.acos(dot(unit(a),unit(b)))/rad

// The free right hand lies over the top of the right thigh roller. The
// shoulder, elbow and wrist remain stationary as the opposite arm draws.
export function restPose() {
  const S=[197,-224,1107], wrist=[204,95,padHeight+84]
  const D=sub(wrist,S), reach=len(D), axis=unit(D)
  const d=(upper**2-fore**2+reach**2)/(2*reach)
  const elbow=add(add(S,axis,d),ortho(sub([291,-189,811],S),axis),Math.sqrt(upper**2-d**2))
  const direction=unit([-.38,.93,0]),hand=add(wrist,direction,handLength)
  return {s:1,S,wrist,elbow,hand,direction,rail:unit([.93,.38,0]),palm:1,rest:true,
    flex:angle(sub(elbow,S),sub(wrist,elbow)),bend:angle(sub(wrist,elbow),direction)}
}

export function drawRest(m,a) {
  // Retain the approved limb contours up to the wrist. The resting palm and
  // five relaxed digits drape over the cylinder instead of wrapping a grip.
  const layer=new Model()
  arm(layer,a)
  m.meshes.push(...layer.meshes.filter(o=>o.group!=='hand'))
  m.lines.push(...layer.lines.filter(o=>o.group!=='hand'))
  m.group='hand'
  const palm=[[207,85,84,21,16],[204,95,84,27,22],[196,119,84,33,22],
    [185,145,85,40,20],[176,166,82,43,17],[169,182,79,41,15],[166,190,75,37,12]]
  m.skin(spline(palm.map(([x,y,z,w,d])=>[x,y,padHeight+z,w,d])),X,Z,255,.82,32)
  function digit(x,theta,r=75) {
    return [x,167+r*Math.sin(theta*rad),padHeight+r*Math.cos(theta*rad)]
  }
  for(const [j,end] of [74,83,78,64].entries()) {
    const x=139+21*j
    const finger=[[11,0,10.6],[26,-4,10.4],[end*.62,-10,10],[end*.84,-13,9],
      [end-3,-14,8.5],[end,-14,5],[end+1,-14,2]]
    m.tube(spline(finger.map(([theta,off,r])=>[...digit(x+off,theta,65+r),r])),10,255,X,.88,16,'finger')
    if(j<3)m.line([digit(x+10,9,92),digit(x+6,25,85),digit(x,43,84),digit(x-3,58,82)],3.3,25,6)
  }
  const thumb=[[177,126,82,14],[157,135,81,15],[135,147,79,13],[117,162,77,11],[108,176,75,10],[105,179,75,4]]
  m.tube(spline(thumb.map(([x,y,z,r])=>[x,y,padHeight+z,r])),11,255,Z,.96,20,'finger')
  m.line([[174,127,754],[157,148,750],[146,166,749],[132,180,748]],4,22,6)
  m.line([[192,104,761],[190,127,767],[181,156,765]],3.6,32,5)
}

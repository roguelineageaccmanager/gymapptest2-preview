import { Model,X,Z,add,sub,len,dot,unit,ortho,rad,spline } from '../../renderer/geometry.mjs'
import { arm } from '../../character/figure.mjs'
import { upper,fore,handLength } from '../../poses/pulldown.mjs'

const angle=(a,b)=>Math.acos(dot(unit(a),unit(b)))/rad

export function restPose(S) {
  const wrist=[184,139,661]
  const D=sub(wrist,S),reach=len(D),axis=unit(D)
  const d=(upper**2-fore**2+reach**2)/(2*reach)
  const elbow=add(add(S,axis,d),ortho(sub([291,-169,811],S),axis),Math.sqrt(upper**2-d**2))
  const direction=unit([-.34,.9,-.38]),hand=add(wrist,direction,handLength)
  return {s:1,S,wrist,elbow,hand,direction,rail:ortho(X,direction),palm:1,rest:true,
    flex:angle(sub(elbow,S),sub(wrist,elbow)),bend:angle(sub(wrist,elbow),direction)}
}

// Read the *drawn* right thigh surface. The resting fingers follow that
// surface without reaching for the moving cable or a fictitious brace.
function surface(m) {
  const thigh=m.meshes.filter(o=>o.group==='leg'&&o.verts.every(([x])=>x>0))[0]
  return (x,y)=>{
    let top=-Infinity
    for(let i=0;i<thigh.faces.length;i+=3) {
      const [a,b,c]=thigh.faces.slice(i,i+3).map(j=>thigh.verts[j])
      const X=b[0]-a[0],Y=b[1]-a[1],U=c[0]-a[0],V=c[1]-a[1],det=X*V-Y*U
      if(Math.abs(det)<.00001)continue
      const f=((x-a[0])*V-(y-a[1])*U)/det,h=(X*(y-a[1])-Y*(x-a[0]))/det
      if(f>=0&&h>=0&&f+h<=1)top=Math.max(top,a[2]+f*(b[2]-a[2])+h*(c[2]-a[2]))
    }
    if(!Number.isFinite(top))throw Error('Resting finger outside thigh')
    return top
  }
}
export function drawRest(m,a) {
  const layer=new Model()
  arm(layer,a)
  m.meshes.push(...layer.meshes.filter(o=>o.group!=='hand'))
  m.lines.push(...layer.lines.filter(o=>o.group!=='hand'))
  const top=surface(m)
  m.group='hand'
  const palm=[[187,130,665,22,18],[184,139,661,27,22],[173,161,650,34,21],[161,187,638,40,19],
    [151,211,630,43,16],[149,220,626,41,13],[148,227,625,31,9]]
  m.skin(spline(palm),X,Z,255,.82,32)
  for(const [j,end] of [300,308,302,289].entries()) {
    const x=117+j*21
    const finger=[[208,5,11,626],[230,0,10.6],[254,-4,10],[end-13,-8,9],[end-5,-9,8],[end,-10,5],[end+1,-10,2]]
    const path=finger.map(([y,k,r,h])=>[x+k,y,h??top(x+k,y)+Math.max(r,8),r])
    m.tube(spline(path),11,255,X,.88,16,'finger')
    if(j<3)m.line(path.slice(0,5).map(([x,y,z])=>[x+10,y,z+8]),3,27,4)
  }
  m.tube(spline([[156,161,648,14],[136,174,639,14],[112,191,629,12],[98,211,620,12],[92,223,614,9],[91,228,611,3]]),
    12,255,Z,.96,20,'finger')
  m.line([[133,188,650],[118,202,638],[109,213,628],[104,226,619]],4,22,6)
  m.line([[194,152,677],[180,177,661],[170,205,648]],3,31,6)
}

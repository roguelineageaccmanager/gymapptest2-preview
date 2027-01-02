// Shared Gym Tracker seated rig. All coordinates are millimetres. Positive lean is forward.
import { Model, X, Y, Z, add, sub, dot, len, unit, ortho, cross, rad, mul } from '../renderer/geometry.mjs'
import { arm, leg, torso, pelvis } from './figure.mjs'
import { upper, fore, handLength } from '../poses/pulldown.mjs'

const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const angle = (a, b) => Math.acos(clamp(dot(unit(a), unit(b)), -1, 1)) / rad
const side = (v, i) => Array.isArray(v) ? v[i] : v
const reject = (v, n) => add(v,n,-dot(v,n))

// The joint lies on a circle at the intersection of two spheres. The pole
// chooses a point on the circle, without ever changing either bone length.
function circle(a,b,u,v,kind) {
  const d=len(sub(b,a)), axis=unit(sub(b,a))
  if (d > u+v+1e-6 || d <= Math.abs(u-v))
    throw new Error(kind+' unreachable. Distance '+d.toFixed(2)+' mm, range '+Math.abs(u-v).toFixed(2)+' to '+(u+v).toFixed(2))
  const along = (u*u-v*v+d*d)/(2*d)
  return {axis,center:add(a,axis,along),radius:Math.sqrt(Math.max(0,u*u-along*along))}
}
function poleDirection(p,base,axis) {
  const v=reject(sub(p,base),axis)
  return len(v)>1e-6 ? unit(v) : ortho(Math.abs(axis[0])<0.92?X:Y,axis)
}

// Solve the hand on the rail centreline. The compression of the elbow-to-grip
// triangle depends on the component parallel to the rail. Limit that component
// by swivelling the elbow about the shoulder-to-hand axis ahead of wrist bend.
export function solveArm(S,s,contact) {
  const {hand,pole=add(S,[s*165,-330,-510]),palm=1}=contact
  const rail=unit(contact.rail)
  if (Math.abs(palm)!==1 || len(rail)<0.99) throw Error('Invalid rail frame')
  let distal=fore+handLength, elbow
  for (let i=0;i<36;i++) {
    const {axis,center,radius}=circle(S,hand,upper,distal,'Arm')
    let d=poleDirection(pole,S,axis)
    const plane=reject(rail,axis), span=radius*len(plane)
    if(span>1e-6) {
      const along=unit(plane), across=unit(cross(axis,along))
      const target=dot(sub(hand,center),rail)
      const want=dot(d,along)
      const limit=fore*Math.sin((contact.wristLimit??17)*rad)
      const nearest=clamp(want,(target-limit)/span,(target+limit)/span)
      // Stay on the same anatomical side of the circle near the straight-arm limit.
      const k=clamp(nearest,-1,1)
      d=add(mul(along,k),across,(dot(d,across)<0?-1:1)*Math.sqrt(Math.max(0,1-k*k)))
    }
    elbow=add(center,d,radius)
    const lateral=dot(sub(hand,elbow),rail)
    if(Math.abs(lateral)>=fore)throw Error('Grip axis incompatible with elbow')
    const next=Math.hypot(lateral, Math.sqrt(fore*fore-lateral*lateral)+handLength)
    if(Math.abs(next-distal)<1e-8)break
    distal=next
  }
  const direction=ortho(sub(hand,elbow),rail), wrist=add(hand,direction,-handLength)
  if(Math.abs(len(sub(wrist,elbow))-fore)>0.001)throw Error('Infeasible wrist at '+hand.join(','))
  return {S,s,elbow,wrist,hand,rail,palm,direction,flex:angle(sub(elbow,S),sub(wrist,elbow)),
    bend:angle(sub(wrist,elbow),direction)}
}
export function solveLeg(hip,s,foot) {
  const normal=unit(foot.normal||Z),toe=ortho(foot.toe||Y,normal),sole=foot.sole
  if(len(toe)<0.999||len(normal)<0.999) throw Error('Invalid shoe frame')
  const ankle=add(sole,normal,76)
  const {axis,center,radius}=circle(hip,ankle,434,435,'Leg')
  const pole=foot.kneePole||add(hip,[s*65,400,560])
  const knee=add(center,poleDirection(pole,hip,axis),radius)
  return {s,hip,knee,ankle,sole,normal,toe,heel:add(sole,toe,-69),tip:add(sole,toe,205),
    flex:angle(sub(knee,hip),sub(ankle,knee))}
}
export function solveSeated({hip,lean=0,reach=0,hands,feet,t=0,drop=0}) {
  const a=lean*rad,up=[0,Math.sin(a),Math.cos(a)]
  const arms=hands.map((h,i)=>{
    const s=i*2-1
    const S=add(add(hip,up,548),[s*197,side(reach,i),-side(drop,i)])
    return solveArm(S,s,h)
  })
  const legs=feet.map((f,i)=>solveLeg(add(hip,X,(2*i-1)*94),2*i-1,f))
  return {arms,legs,hip,lean,reach,drop,t}
}
function transform(m,layer,toWorld) {
  for(const obj of layer.meshes) m.meshes.push({...obj,verts:obj.verts.map(toWorld)})
  for(const line of layer.lines) m.lines.push({...line,path:line.path.map(toWorld)})
}
function basePose() {
  const body=new Model(),shorts=new Model()
  torso(body,1)
  pelvis(shorts)
  return {body,shorts}
}
const base=basePose()
export function drawSeated(m,p) {
  const {hip,lean,reach,drop}=p
  // The original drawing's spine inclines 9.3 degrees back. Remove that
  // reference lean first. The shoulder girdle can protract independently.
  const a=(lean+9.3)*rad, ca=Math.cos(a),sa=Math.sin(a)
  transform(m,base.body,([x,y,z])=>{
    y+=131
    z-=546
    const blend=clamp((z-325)/170,0,1)*clamp((670-z)/90,0,1)*clamp((Math.abs(x)-58)/125,0,1)
    const i=x>0?1:0
    return add(hip,[x,ca*y+sa*z+blend*side(reach,i),ca*z-sa*y-blend*side(drop,i)])
  })
  // Rotate the waistband with the lumbar spine, keeping the seat contact fixed.
  transform(m,base.shorts,([x,y,z])=>{
    const f=clamp((z-534)/103,0,1),b=lean*rad*f
    return add(hip,[x,(y+131)*Math.cos(b)+(z-546)*Math.sin(b),(z-546)*Math.cos(b)-(y+131)*Math.sin(b)])
  })
  for(const l of p.legs)leg(m,l)
  for(const a of p.arms)arm(m,a)
  m.pose=p
  return p
}
export function seated(m,options) {
  return drawSeated(m,solveSeated(options))
}

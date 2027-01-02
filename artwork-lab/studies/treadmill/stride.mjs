import { add, sub, X, unit, dot, rad } from '../../renderer/geometry.mjs'
import { solveLeg, solveArm } from '../../character/articulated.mjs'
import { upper, fore, handLength } from '../../poses/pulldown.mjs'

const sides = [-1,1]
const lerp = (a,b,t)=>a+(b-a)*t
const clamp = (x,l,h)=>Math.max(l,Math.min(h,x))
const angle = (v,w)=>Math.acos(clamp(dot(unit(v),unit(w)),-1,1))/rad
// Periodic, slope-limited Hermite interpolation for clearance and ankle trajectory.
function track(keys,t) {
  const count=keys.length-1
  const i=Math.max(0,keys.findLastIndex(([u])=>u<=t)-Number(t===1))
  const dt=keys[i+1][0]-keys[i][0], v=(t-keys[i][0])/dt
  return keys[0].slice(1).map((_,k)=>{
    const y=n=>keys[(n+count)%count][k+1]
    const x=n=>Math.floor(n/count)+keys[(n+count)%count][0]
    const slope=n=>(y(n+1)-y(n))/(x(n+1)-x(n))
    const derivative=n=>{
      const a=slope(n-1),b=slope(n)
      return a*b<=0 ? 0 : 2*a*b/(a+b)
    }
    return lerp(y(i),y(i+1),v*v*(3-2*v))+dt*v*(1-v)*((1-v)*derivative(i)-v*derivative(i+1))
  })
}
function plan(b,t) {
  const {variant:v, push, curved, downhill, uphill, manual, harness}=b
  const walk=v.endsWith('walk')
  const speed=v.endsWith('jog')?0:v.endsWith('sprint')?1:v==='intervals'?.055+.88*t:harness?.82:.55
  const slope=uphill||manual
  const lean=push?38:walk?(slope?8:downhill?1:3):(slope?10:downhill?3:6)+speed*(harness?15:9)
  const center=push?(curved?-130:-161):harness?21:curved?(walk?-144:-72+speed*46):uphill?-191:manual?-101:downhill?-105:-103
  const amplitude=walk?28:push?21:63+speed*20
  const low=walk?902:push?(curved?804:790):852+8*speed
  const bounce=push?Math.sin(Math.PI*t)**2:walk?Math.sin(Math.PI*t)**2:Math.sin(Math.PI*(t+.36))**2
  const z = b.surface(center)+low+amplitude*bounce
  const hip = [0,center,z]
  const step = walk?(downhill?231:slope?239:273):0
  // Phase, ankle offset from the pelvis, airborne sole clearance, local shoe pitch.
  // The supporting foot travels back. Its partner recovers with a folded knee.
  const path = push ? [
    [0,-5,51,-28],[.09,-68,0,-18],[.28,-319,0,-23],[.5,-590,0,-58],
    [.61,-549,91,-68],[.74,-397,184,-64],[.9,-80,117,-43],[1,-5,51,-28]
  ] : walk ? [
    [0,step,0,12],[.1,step*.63,0,0],[.26,-step*.03,0,0],[.35,-step*.35,0,slope?-15:-4],[.5,-step,0,slope?-28:-20],
    [.58,-step*1.36,0,-34],[.71,-step*1.03,59,-24],[.82,-14,51,-6],
    [.94,step*.86,27,11],[1,step,0,12]
  ] : [
    [0,147+103*speed,71+203*speed,-7-10*speed],[.065,177+82*speed,47+119*speed,0],
    [.17,158,0,6-9*speed],[.26,16,0,0],[.38,-179,0,-7-6*speed],
    [.50,-365-93*speed+(slope?68:0),0,-35-17*speed],[.61,-429-75*speed+(slope?31:0) + (manual?46:0),115+160*speed,-56-9*speed],
    [.72,-364-21*speed,141+185*speed,-48-10*speed],[.86,-36+62*speed,108+173*speed,-26-17*speed],
    [1,147+103*speed,71+203*speed,-7-10*speed]
  ]
  return {hip, lean, speed, walk, path}
}

// The upper side of every tread is linear or convex. The shoe is a rigid
// 274 mm sole. Its extreme points bound the minimum gap of the entire sole.
function shoe(b,h,s,phase,path){
  const [offset,clearance,pitch]=track(path,phase)
  const ankleY=h[1]+offset
  let theta=Math.atan(b.slope(ankleY+68))+pitch*rad
  const kneePole=add(h,[s*(b.push?2:-4),500,35])
  let initial
  // Recover the heel without over-flexing the ankle, especially on the
  // uphill deck. Stance rotates on the forefoot, flight around the ankle.
  const limit=(b.push?67:69)+Math.min(1,clearance/65)*11
  for(let i=0;i<90;i++){
    const toe=[0,Math.cos(theta),Math.sin(theta)], normal=[0,-toe[2],toe[1]]
    const y=ankleY-normal[1]*76
    const base=Math.max(...[-69,205].map(d=>b.surface(y+toe[1]*d)-toe[2]*d))
    initial??=base+clearance+normal[2]*76
    const z=base+clamp(initial-normal[2]*76-base,.4*clearance,clearance)
    const sole=[s*(b.push?87:74),y,z]
    const leg=solveLeg(h,s,{normal,toe,sole,kneePole})
    const ankleAngle=angle(sub(leg.knee,leg.ankle),toe)
    if(ankleAngle>=limit-.001)return {...leg,clearance:z-base,phase,ankleAngle}
    theta-=(limit-ankleAngle)*rad*.90
  }
  throw Error('ankle pitch did not converge')
}

function swing(S,s,k,speed,walk,belt){
  const {harness,manual}=belt
  const a=walk?18:manual?25:19+34*speed
  const b=walk?-21:harness?-73:-40-31*speed
  const flexion=walk?lerp(19,31,k):lerp(harness?104:70,harness||manual?104:86,k)+14*Math.sin(k*Math.PI)
  const shoulder=lerp(b,a,k)
  const forward=(theta,x)=>unit([s*x,Math.sin(theta*rad),-Math.cos(theta*rad)])
  const upperAxis=forward(shoulder,.14)
  const foreAxis=forward(shoulder+flexion,walk?-.02:lerp(.03,-.21,k))
  const elbow=add(S,upperAxis,upper)
  const wrist=add(elbow,foreAxis,fore)
  const hand=add(wrist,foreAxis,handLength)
  return {s,S,elbow,wrist,hand,flex:angle(upperAxis,foreAxis),bend:0,direction:foreAxis,free:true}
}

export function pose(b,t) {
  const {hip,lean,speed,walk,path}=plan(b,t)
  const wave=Math.cos(t*Math.PI)
  const reach=sides.map(s=>b.push?24:-s*wave*(walk?22:34))
  const drop=b.push?12:19
  const shoulder=add(hip,[0,Math.sin(lean*rad),Math.cos(lean*rad)],548)
  const arms=sides.map((s,i)=>{
    const S=add(shoulder,[s*197,reach[i],-drop])
    if(!b.push)return swing(S,s,(1-s*wave)/2,speed,walk,b)
    const {hand,rail}=b.rails[i]
    return solveArm(S,s,{hand,rail,palm:-s,pole:add(S,[s*180,197,-272]),wristLimit:19})
  })
  const legs=sides.map(s=>shoe(b,add(hip,X,s*94),s,t/2+(s<0?.5:0),path))
  const belt=add(hip,[0,Math.sin(lean*rad),Math.cos(lean*rad)],139)
  const ties=b.harness?sides.map((s,i)=>[add(belt,[s*111,-82,38]),b.hooks[i]]):[]
  return {hip,t,lean,arms,legs,reach,drop,belt,ties}
}

import {X,rad,add,sub,dot,len,unit} from '../../renderer/geometry.mjs'
import {solveSeated} from '../../character/articulated.mjs'
export const sides=[-1,1]
export const crank=[0,-789,398],ramp=[0,-159,162],slope=unit([0,1,.29])
const height=[0,-slope[2],slope[1]]
const fore=a=>[0,Math.cos(a),Math.sin(a)]
const up=a=>[0,-Math.sin(a),Math.cos(a)]
const rotate=(p,a)=>(y,z)=>add(add(p,fore(a),y),up(a),z)

function fixed(s,phase){
  const A=add(crank,[s*133,256*Math.sin(phase),256*Math.cos(phase)])
  const projection=dot(sub(A,ramp),slope)
  const offset=dot(sub(A,ramp),height)
  const along=projection+Math.sqrt(1114**2-offset**2)
  const roller=add(add(ramp,X,s*133),slope,along)
  const toe=unit(sub(roller,A))
  const normal=[0,-toe[2],toe[1]]
  const plate=add(add(roller,toe,-162),normal,79)
  const pivot=[s*299,682,1054],joint=[s*299,roller[1],roller[2]]
  const v=sub(joint,pivot),d=len(v)
  const phi=Math.atan2(v[1],-v[2])+Math.acos((d*d+853**2-465**2)/(2*d*853))
  const P=rotate(pivot,phi)
  const eye=P(0,-853)
  const hand=P(-215,398)
  const rail=unit(sub(P(-175,498),P(-255,298)))
  return {pivot,hand,rail,plate,toe,normal,roller,A,eye,joint,P}
}
function variable(s,phase,t){
  // Drive the lower arm through a progressively longer stroke. Rotation
  // of the rearward pedal spar independently sets the vertical excursion.
  const phi=(.16+.183*t)*Math.sin(phase)
  const pivot=[s*247,757,1042],P=rotate(pivot,phi)
  const eye=P(0,-805),joint=[s*125,eye[1],eye[2]]
  const beta=(-5.4+5.9*Math.cos(phase)-3.1*Math.sin(phase))*rad
  const footPitch=beta-(9-9*Math.sin(phase))*rad
  const toe=fore(footPitch),normal=up(footPitch)
  const end=add(joint,fore(beta),-699)
  const plate=add(add(end,toe,-92),normal,50)
  const outlet=[s*239,-16,1045],anchor=[s*239,end[1],end[2]]
  const hand=P(-374,398)
  const rail=unit(sub(P(-341.5,498),P(-406.5,298)))
  return {pivot,hand,rail,plate,toe,normal,eye,joint,end,P,outlet,anchor}
}

export function motion(variant,t){
  const syn=variant==='synchro'
  const k=sides.map(s=>{
    const a=rad*(syn?62:68)+t*Math.PI+(s<0?Math.PI:0)
    return syn?fixed(s,a):variable(s,a,t)
  })
  const hip=syn?[0,-34,1210]:[0,-242,1192],lean=syn?9:18
  const feet=k.map(({plate,toe,normal})=>({sole:add(plate,toe,-68),toe,normal}))
  const hands=k.map(({rail,hand},i)=>({rail,hand,palm:-sides[i],pole:add(hip,[sides[i]*323,-112,50]),wristLimit:syn?23:20}))
  const p=solveSeated({hip,lean,reach:syn?15:23,drop:16,hands,feet,t})
  p.ties=[]
  return {syn,k,p}
}

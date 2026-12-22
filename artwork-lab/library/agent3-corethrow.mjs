import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {reach,open} from './agent3-flexarms.mjs'
import {footBar} from './agent3-coreabs.mjs'
import {dumbbell} from './iron.mjs'
export const entries=[
 ['supine chest throw','chest',109,15,'Plant both feet. From the chest, accelerate the ball vertically and show the flight after release.'],
 ['supine one arm overhead throw','one',69,20,'Right hand carries the ball from overhead, with the opposite arm extended alongside the body. Release while sitting up.'],
 ['supine two arm overhead throw','two',-112,19,'Both hands on the ball overhead, then release forward while sitting up. Feet stay flat.'],
 ['torso rotation','rotate',156,13,'Hold the stability ball between both hands. Feet fixed as the shoulders turn to either side.'],
 ['otis up','otis',115,15,'Both hands around one short dumbbell. Raise it overhead from the chest. Feet secured under the fixed roller.']
].map(entry)
function turn(m,t){
 const b=stance({x:177}),yaw=48-96*t,r=237,c=add(b.hip,[0,540,506])
 const arms=both.map(s=>reach(b,s,add(c,X,s*(r+19)),add(b.S(s),[s*247,141,-311]),Z,-s))
 for(const a of arms)a.curl=true
 avatar(m,b,arms,t)
 open(m,arms)
 ballModel(m,c,r)
 const rotateP=p=>add(b.hip,eye(sub(p,b.hip),Z,yaw*smooth((p[2]-b.hip[2])/312)))
 moveMeshes(m,rotateP,['body','arm','hand','support'])
 for(const a of arms)near(dist(rotateP(a.hand),rotateP(c)),r+19)
 for(const l of b.legs)near(l.sole[2])
 m.audit={center:rotateP(c),hands:arms.map(a=>rotateP(a.hand)),feet:b.legs.map(l=>l.sole)}
 return m
}
export function scene({kind:k},t){
 const m=new Model(),hip=[0,0,117],legs=planted(hip,475)
 if(k==='rotate')return turn(m,t)
 const chest=k==='chest',one=k==='one',otis=k==='otis'
 const u=otis?t:Math.min(t/.76,1),flight=Math.max(0,(t-.76)/.24),angle=chest?0:otis?90*t:49*u
 const r=one?76:99
 let center
 const arms=(b,s,dip,from)=>{
  if(one&&s===-1)return swing(b,s,[s*.25,.23,-1],[s*.14,.38,-1],X,1)
  if(otis){
    center=add(b.hip,[0,289-250*u,476+701*u])
    return reachTo(b,s,add(center,X,s*31),X,1,add(b.S(s),[s*393,148,-285]),22)
  }
  if(chest){
    center=add(b.hip,[0,254+421*u,491+49*u])
    return reach(b,s,add(center,[s*94,-61,0]),add(b.S(s),[s*405,45,-246]),Z,-s)
  }
  const p=blend(177,29,u)+angle
  center=add(b.hip,[one?202:0,614*sin(p),548-614*cos(p)])
  const h=one?add(center,X,-96):add(center,X,s*(r+17))
  return reach(b,s,h,add(b.S(s),[s*286,-138,-178]),Y,one?1:-s)
 }
 const {map,orient}=torso(m,hip,legs,t,{angle,arms,neck:4*t})
 const held=map(center)
 if(otis){
    dumbbell(m,{hand:held,rail:orient(X),s:1})
    footBar(m,475)
    for(const a of m.pose.arms)near(dist(a.hand,held),31)
 }else{
    for(const a of m.pose.arms)if(!one||a.s===1)near(dist(a.hand,held),chest?Math.hypot(94,61):one?96:r+17)
    const thrown=add(held,[0,chest?0:384*flight,(chest?515:188)*flight-85*flight**2])
    if(flight>0)open(m,m.pose.arms)
    ballModel(m,thrown,r)
    m.audit.center=thrown
    m.audit.released=flight>0
    assert.ok(thrown[2]>r)
 }
 m.audit.low=elevate(m)
 floor(m,chest||otis?-954:-1399,795)
 return m
}

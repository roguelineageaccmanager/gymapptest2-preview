// The crossing uses one unbroken handle. Hands occupy separate points on its
// crown at transfer. The alternating figure-eight approaches from in front,
// the W pass leaves behind the other knee, and the lunge travels below the
// lead thigh. Source steps are keyed by each ID in the local exercise guide.
import {Model,add,X,Y,Z,mix,unit} from '../renderer/geometry.mjs'
import {stance,reachTo,both,sin,cos,blend,eye} from './athlete.mjs'
import {registry,bell,finish,splitFoot,clamp,turn} from './agent2-kbrig.mjs'
export const entries=registry([
 ['kettlebell figure 8',{},152,16],
 ['kettlebell pass between the legs',{exit:true},-39,13],
 ['lunge pass through',{lunge:true},135,17]
])
function between(m,c,t){
 const k=c.exit?1-t:t
 const b=turn(stance({hip:[0,-306,651],lean:69,x:350,turn:25,reach:s=>s<0?-47:18,
   foot:s=>({sole:[s*350,0,0],toe:[s*.43,.91,0],kneePole:[s*372,610,472]})}),0,5+18*k)
 const side=c.exit?-1:1
 const A=Y
 const H=[side*496*(1-k)-133*k,-115+(c.exit?-37:184)*(1-k)+(c.exit?-148:381)*sin(180*k),384+139*(1-k)]
 const arms=both.map(s=>{
   const contact=add(H,A,s*53)
   const target=s===side?contact:mix([s*460,c.exit?297:-115,c.exit?362:445],add([-133,-115,384],A,s*53),k)
   if(s!==side)target[1]+=s*(c.exit?356:148)*sin(180*k)
   const pole=add(b.S(s),[s*(s>0?491:619),s>0?307:-429,-280])
   return reachTo(b,s,target,A,-s,pole,29)
 })
 bell(m,H,A,[0,0,-1])
 return finish(m,b,arms,t,k===1?both:[side])
}
function lunge(m,t){
 const b=stance({hip:[0,0,932-466*t],lean:36*t+5*t**5,reach:s=>s>0?29*t:0,
   foot:s=>s<0?splitFoot(-144,367*t,0,[-206,539,585],62*sin(180*t)):
      splitFoot(138,-654*t,66*t,[164,350,18])})
 const S=b.S(1)
 const A=[sin(90*t+17*t**5),cos(90*t+17*t**5),0]
 const H=[blend(333,-151,t),S[1]+123-293*t+254*sin(180*t)*(1-t),S[2]-606+66*t+62*sin(180*t)]
 const arms=both.map(s=>{
   const contact=add(H,A,s*53)
   const h=s>0?contact:mix(add(b.S(-1),[-154+149*t,49-175*t,-604+64*t]),contact,t**10)
   if(s<0){
     h[0]-=124*sin(180*t)
     h[2]+=82*sin(180*t)
   }
   return reachTo(b,s,h,A,1,add(b.S(s),s>0?[443,128,-353]:[-539,84,-293]),29)
 })
 bell(m,H,A,[0,0,-1])
 return finish(m,b,arms,t,t===1?both:[1])
}
export function scene({cfg:c},t){
 const m=new Model()
 return c.lunge?lunge(m,t):between(m,c,t)
}
